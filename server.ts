import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'crypto';
import dotenv from 'dotenv';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function syncFirebaseEnvFromDotEnv(): void {
  const envPath = path.resolve(__dirname, '.env');
  if (!fs.existsSync(envPath)) {
    return;
  }
  const parsed = dotenv.parse(fs.readFileSync(envPath));
  if (!parsed.VITE_FIREBASE_PROJECT_ID?.trim()) {
    return;
  }
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('VITE_FIREBASE_') && !parsed[key]?.trim()) {
      delete process.env[key];
    }
  }
  for (const [key, val] of Object.entries(parsed)) {
    if (key.startsWith('VITE_FIREBASE_') && val.trim()) {
      process.env[key] = val.trim();
    }
  }
}

syncFirebaseEnvFromDotEnv();

const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  const aiRateLimitMap = new Map<string, { count: number; resetAt: number }>();
  const AI_RATE_LIMIT_MAX = 30;
  const AI_RATE_LIMIT_WINDOW_MS = 60_000;

  const checkAiRateLimit = (clientKey: string): boolean => {
    const now = Date.now();
    if (aiRateLimitMap.size > 500) {
      for (const [k, entry] of aiRateLimitMap.entries()) {
        if (entry.resetAt <= now) aiRateLimitMap.delete(k);
      }
    }
    const existing = aiRateLimitMap.get(clientKey);
    if (!existing || existing.resetAt <= now) {
      aiRateLimitMap.set(clientKey, { count: 1, resetAt: now + AI_RATE_LIMIT_WINDOW_MS });
      return true;
    }
    if (existing.count >= AI_RATE_LIMIT_MAX) {
      return false;
    }
    existing.count += 1;
    return true;
  };

  app.get('/api/ai/status', (_req, res) => {
    res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    });
  });

  // Single server-backed source of truth for Maintenance Mode
  // Semantics (non-inverted):
  //   maintenance_mode = true  ("Active" / Locked)   -> ONLY verified Admin / Super Admin accounts allowed; non-admins receive ONLY "Please try again later."
  //   maintenance_mode = false ("Inactive" / Unlocked) -> approved standard and admin users may sign in freely
  const MAINTENANCE_MESSAGE = 'Please try again later.';
  const maintenanceStateFile = path.resolve(__dirname, '.nexops-maintenance.json');
  const SESSION_SIGNING_SECRET =
    process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
  const SESSION_TTL_SECONDS = 8 * 60 * 60;

  interface MaintenanceRecord {
    maintenance_mode: boolean;
    updated_at: string | null;
    updated_by: string | null;
    persisted: true;
    store: 'file' | 'database';
  }

  interface VerifiedCaller {
    email: string;
    role?: string;
    provider: 'firebase' | 'supabase' | 'session';
    isAdmin: boolean;
  }

  const LEGACY_NON_ADMIN_EMAILS = new Set([
    'ghangster777@gmail.com',
    'asim.zaka@mmpakistan.com',
  ]);

  const setMaintenanceNoStoreHeaders = (res: express.Response): void => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
  };

  const getConfiguredMaintenanceAdmins = (): Set<string> => {
    const admins = new Set<string>();
    const superAdminEmail = (process.env.SUPER_ADMIN_EMAIL ?? 'hassanzaka018@gmail.com')
      .trim()
      .toLowerCase();
    if (superAdminEmail) admins.add(superAdminEmail);
    const combinedLists = [
      process.env.NEXOPS_ADMIN_EMAILS ?? '',
      process.env.VITE_NEXOPS_ADMIN_EMAILS ?? '',
    ];
    for (const rawList of combinedLists) {
      for (const item of rawList.split(',')) {
        const clean = item.trim().toLowerCase();
        if (clean) admins.add(clean);
      }
    }
    return admins;
  };

  const isMaintenanceAdmin = (email?: string, role?: string): boolean => {
    const cleanEmail = (email ?? '').trim().toLowerCase();
    const configuredAdmins = getConfiguredMaintenanceAdmins();
    if (cleanEmail && configuredAdmins.has(cleanEmail)) {
      return true;
    }
    if (cleanEmail && LEGACY_NON_ADMIN_EMAILS.has(cleanEmail)) {
      return false;
    }
    const normalizedRole = (role ?? '').trim().toLowerCase();
    return (
      normalizedRole === 'admin' ||
      normalizedRole === 'super admin' ||
      normalizedRole === 'super_admin'
    );
  };

  const decodeBase64Url = (segment: string): Buffer => {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (normalized.length % 4)) % 4;
    return Buffer.from(normalized + '='.repeat(padLength), 'base64');
  };

  const encodeBase64Url = (input: Buffer | string): string =>
    Buffer.from(input)
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/g, '');

  const timingSafeStringEqual = (a: string, b: string): boolean => {
    const digestA = crypto.createHash('sha256').update(a).digest();
    const digestB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(digestA, digestB);
  };

  // Cached Google x509 public certs for Firebase ID token RS256 verification
  let firebaseCertCache: { certs: Record<string, string>; expiresAt: number } | null = null;
  const FIREBASE_CERTS_URL =
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

  const getFirebasePublicCerts = async (): Promise<Record<string, string>> => {
    if (firebaseCertCache && firebaseCertCache.expiresAt > Date.now()) {
      return firebaseCertCache.certs;
    }
    const response = await fetch(FIREBASE_CERTS_URL, { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Failed to fetch Firebase signing certificates (HTTP ${response.status}).`);
    }
    const certs = (await response.json()) as Record<string, string>;
    const cacheControl = response.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.max(60, Math.min(21_600, Number(maxAgeMatch[1]))) : 3600;
    firebaseCertCache = { certs, expiresAt: Date.now() + maxAgeSec * 1000 };
    return certs;
  };

  const verifyFirebaseIdToken = async (token: string): Promise<VerifiedCaller | null> => {
    const projectId = process.env.VITE_FIREBASE_PROJECT_ID?.trim() || '';
    if (!projectId) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as {
        alg?: string;
        kid?: string;
      };
      if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
        return null;
      }
      const certs = await getFirebasePublicCerts();
      const certPem = certs[header.kid];
      if (!certPem) return null;
      const signingInput = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
      const signature = decodeBase64Url(parts[2]);
      const sigOk = crypto.verify('RSA-SHA256', signingInput, certPem, signature);
      if (!sigOk) return null;

      const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
        aud?: unknown;
        iss?: unknown;
        exp?: unknown;
        iat?: unknown;
        sub?: unknown;
        email?: unknown;
        email_verified?: unknown;
        role?: unknown;
      };
      const nowSec = Math.floor(Date.now() / 1000);
      if (payload.aud !== projectId) return null;
      if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
      if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
      if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;
      if (typeof payload.sub !== 'string' || !payload.sub.trim()) return null;
      if (typeof payload.email !== 'string' || !payload.email.trim()) return null;
      if (payload.email_verified === false) return null;

      const email = payload.email.trim().toLowerCase();
      const role = typeof payload.role === 'string' ? payload.role.trim() : undefined;
      return {
        email,
        role,
        provider: 'firebase',
        isAdmin: isMaintenanceAdmin(email, role),
      };
    } catch {
      return null;
    }
  };

  const verifySupabaseToken = async (token: string): Promise<VerifiedCaller | null> => {
    const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const apiKey = (
      process.env.SUPABASE_ANON_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      ''
    ).trim();
    if (!supabaseUrl || !apiKey) return null;
    try {
      const response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/user`, {
        method: 'GET',
        headers: {
          apikey: apiKey,
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
      });
      if (!response.ok) return null;
      const user = (await response.json()) as {
        email?: unknown;
        email_confirmed_at?: unknown;
        app_metadata?: { role?: unknown };
      };
      if (typeof user.email !== 'string' || !user.email.trim()) return null;
      const email = user.email.trim().toLowerCase();
      // Only trust server-controlled app_metadata.role (never user_metadata)
      const role =
        typeof user.app_metadata?.role === 'string' ? user.app_metadata.role.trim() : undefined;
      return {
        email,
        role,
        provider: 'supabase',
        isAdmin: isMaintenanceAdmin(email, role),
      };
    } catch {
      return null;
    }
  };

  const mintServerSessionToken = (email: string, role?: string): { token: string; expiresAt: string } => {
    const nowSec = Math.floor(Date.now() / 1000);
    const expSec = nowSec + SESSION_TTL_SECONDS;
    const payload = encodeBase64Url(
      JSON.stringify({
        typ: 'nexops-sess',
        email: email.trim().toLowerCase(),
        role: role ?? undefined,
        iat: nowSec,
        exp: expSec,
      }),
    );
    const sig = encodeBase64Url(
      crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payload).digest(),
    );
    return {
      token: `${payload}.${sig}`,
      expiresAt: new Date(expSec * 1000).toISOString(),
    };
  };

  const verifyServerSessionToken = (token: string): VerifiedCaller | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadSeg, sigSeg] = parts;
    if (!payloadSeg || !sigSeg) return null;
    const expectedSig = encodeBase64Url(
      crypto.createHmac('sha256', SESSION_SIGNING_SECRET).update(payloadSeg).digest(),
    );
    if (!timingSafeStringEqual(sigSeg, expectedSig)) return null;
    try {
      const payload = JSON.parse(decodeBase64Url(payloadSeg).toString('utf8')) as {
        typ?: unknown;
        email?: unknown;
        role?: unknown;
        exp?: unknown;
      };
      const nowSec = Math.floor(Date.now() / 1000);
      if (payload.typ !== 'nexops-sess') return null;
      if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
      if (typeof payload.email !== 'string' || !payload.email.trim()) return null;
      const email = payload.email.trim().toLowerCase();
      const role = typeof payload.role === 'string' ? payload.role.trim() : undefined;
      return {
        email,
        role,
        provider: 'session',
        isAdmin: isMaintenanceAdmin(email, role),
      };
    } catch {
      return null;
    }
  };

  const extractBearerToken = (req: express.Request): string | null => {
    const header = req.headers.authorization;
    if (!header || typeof header !== 'string') return null;
    const match = header.match(/^Bearer\s+(.+)$/i);
    if (!match) return null;
    const token = match[1].trim();
    return token || null;
  };

  const verifyBearerToken = async (token: string): Promise<VerifiedCaller | null> => {
    const sessionCaller = verifyServerSessionToken(token);
    if (sessionCaller) return sessionCaller;
    const firebaseCaller = await verifyFirebaseIdToken(token);
    if (firebaseCaller) return firebaseCaller;
    const supabaseCaller = await verifySupabaseToken(token);
    if (supabaseCaller) return supabaseCaller;
    return null;
  };

  const verifyAdminRequest = async (
    req: express.Request,
  ): Promise<{ ok: true; caller: VerifiedCaller } | { ok: false; status: 401 | 403; error: string }> => {
    const token = extractBearerToken(req);
    if (!token) {
      return {
        ok: false,
        status: 401,
        error:
          'Verified administrator session required. Sign in with an authorized Google or Supabase Administrator account.',
      };
    }
    const caller = await verifyBearerToken(token);
    if (!caller) {
      return {
        ok: false,
        status: 401,
        error: 'Session verification failed or expired. Please sign in again as an Administrator.',
      };
    }
    if (!caller.isAdmin) {
      return {
        ok: false,
        status: 403,
        error: 'Administrator authorization is required to update Maintenance Mode.',
      };
    }
    return { ok: true, caller };
  };

  const getSupabaseServiceConfig = (): { url: string; key: string } | null => {
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!url || !key) return null;
    return { url: url.replace(/\/+$/, ''), key };
  };

  const readMaintenanceRecord = (): MaintenanceRecord => {
    if (!fs.existsSync(maintenanceStateFile)) {
      const envFlag = (process.env.MAINTENANCE_MODE ?? '').trim().toLowerCase();
      const seededMode = envFlag === 'true' || envFlag === '1';
      return {
        maintenance_mode: seededMode,
        updated_at: null,
        updated_by: seededMode ? 'env' : null,
        persisted: true,
        store: 'file',
      };
    }
    const raw = fs.readFileSync(maintenanceStateFile, 'utf8');
    const parsed = JSON.parse(raw) as {
      maintenance_mode?: unknown;
      enabled?: unknown;
      updated_at?: unknown;
      updated_by?: unknown;
      updatedAt?: unknown;
      updatedBy?: unknown;
    };
    let mode: boolean;
    if (typeof parsed.maintenance_mode === 'boolean') {
      mode = parsed.maintenance_mode;
    } else if (typeof parsed.enabled === 'boolean') {
      // Transparent one-time mapping from legacy inverted schema (enabled=false meant locked)
      mode = !parsed.enabled;
    } else {
      throw new Error('Persisted Maintenance Mode file is missing a valid boolean maintenance_mode field.');
    }
    const updatedAt =
      typeof parsed.updated_at === 'string'
        ? parsed.updated_at
        : typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : null;
    const updatedBy =
      typeof parsed.updated_by === 'string'
        ? parsed.updated_by
        : typeof parsed.updatedBy === 'string'
          ? parsed.updatedBy
          : null;
    return {
      maintenance_mode: mode,
      updated_at: updatedAt,
      updated_by: updatedBy,
      persisted: true,
      store: 'file',
    };
  };

  const writeMaintenanceRecord = async (
    maintenance_mode: boolean,
    updated_by: string,
  ): Promise<MaintenanceRecord> => {
    const updated_at = new Date().toISOString();
    const payload = JSON.stringify(
      {
        maintenance_mode,
        updated_at,
        updated_by,
      },
      null,
      2,
    );
    const tmpName = `.nexops-maintenance.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    const tmpPath = path.resolve(__dirname, tmpName);
    if (path.dirname(tmpPath) !== path.resolve(__dirname)) {
      throw new Error('Invalid persistence path.');
    }
    let fd: number | null = null;
    try {
      fd = fs.openSync(tmpPath, 'w', 0o600);
      fs.writeFileSync(fd, `${payload}\n`, 'utf8');
      fs.fsyncSync(fd);
      fs.closeSync(fd);
      fd = null;
      fs.renameSync(tmpPath, maintenanceStateFile);
    } catch (err) {
      if (fd !== null) {
        try {
          fs.closeSync(fd);
        } catch {
          // Ignore close failure during cleanup
        }
      }
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore unlink failure during cleanup
      }
      throw err;
    }

    let store: 'file' | 'database' = 'file';
    const sbConfig = getSupabaseServiceConfig();
    if (sbConfig) {
      const dbRes = await fetch(`${sbConfig.url}/rest/v1/system_state?on_conflict=state_key`, {
        method: 'POST',
        headers: {
          apikey: sbConfig.key,
          Authorization: `Bearer ${sbConfig.key}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify({
          state_key: 'nexops_maintenance_mode',
          payload: { maintenance_mode, updated_at, updated_by },
          updated_at,
          updated_by,
        }),
      });
      if (!dbRes.ok) {
        const snippet = (await dbRes.text().catch(() => '')).slice(0, 200);
        throw new Error(`Database persistence failed (HTTP ${dbRes.status}): ${snippet}`);
      }
      store = 'database';
    }

    const verifiedRecord = readMaintenanceRecord();
    return {
      ...verifiedRecord,
      store,
    };
  };

  const buildMaintenanceResponseBody = (record: MaintenanceRecord) => ({
    maintenance_mode: record.maintenance_mode,
    updated_at: record.updated_at,
    updated_by: record.updated_by,
    persisted: record.persisted,
    store: record.store,
    blocked: record.maintenance_mode,
    message: record.maintenance_mode ? MAINTENANCE_MESSAGE : null,
  });

  // Exchange a verified Firebase/Supabase token (or configured NEXOPS_ADMIN_PASSCODE) for an in-memory server session token
  app.post('/api/auth/session', async (req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const bearer = extractBearerToken(req);
    if (bearer) {
      const caller = await verifyBearerToken(bearer);
      if (!caller) {
        res.status(401).json({ error: 'Invalid or expired authentication token.' });
        return;
      }
      const minted = mintServerSessionToken(caller.email, caller.role);
      res.json({
        token: minted.token,
        expiresAt: minted.expiresAt,
        email: caller.email,
        isAdmin: caller.isAdmin,
      });
      return;
    }

    const configuredPasscode = process.env.NEXOPS_ADMIN_PASSCODE?.trim();
    const submittedEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const submittedPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    if (
      configuredPasscode &&
      submittedEmail &&
      submittedPasscode &&
      isMaintenanceAdmin(submittedEmail) &&
      timingSafeStringEqual(submittedPasscode, configuredPasscode)
    ) {
      const minted = mintServerSessionToken(submittedEmail, 'Admin');
      res.json({
        token: minted.token,
        expiresAt: minted.expiresAt,
        email: submittedEmail,
        isAdmin: true,
      });
      return;
    }

    res.status(401).json({
      error: 'Verified authentication token is required to establish a server session.',
    });
  });

  // Canonical GET /api/maintenance (and legacy /api/maintenance/status alias)
  const handleGetMaintenance = (_req: express.Request, res: express.Response): void => {
    setMaintenanceNoStoreHeaders(res);
    try {
      const record = readMaintenanceRecord();
      res.json(buildMaintenanceResponseBody(record));
    } catch (err) {
      console.error('[Maintenance Mode] Failed to read persisted state:', err);
      res.status(503).json({
        error: 'Maintenance Mode persistence store is unavailable or corrupted.',
      });
    }
  };
  app.get('/api/maintenance', handleGetMaintenance);
  app.get('/api/maintenance/status', handleGetMaintenance);

  // Canonical POST /api/maintenance (and legacy /api/maintenance/toggle alias)
  const handlePostMaintenance = async (
    req: express.Request,
    res: express.Response,
  ): Promise<void> => {
    setMaintenanceNoStoreHeaders(res);
    const auth = await verifyAdminRequest(req);
    if (!auth.ok) {
      console.warn('[Maintenance Mode] Rejected unauthorized update attempt:', {
        status: auth.status,
        reason: auth.error,
      });
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    let nextMode: boolean | null = null;
    if (typeof req.body?.maintenance_mode === 'boolean') {
      nextMode = req.body.maintenance_mode;
    } else if (req.path === '/api/maintenance/toggle' && typeof req.body?.enabled === 'boolean') {
      nextMode = !req.body.enabled;
    }

    if (nextMode === null) {
      res.status(400).json({
        error: 'Invalid payload. Provide boolean "maintenance_mode".',
      });
      return;
    }

    try {
      const saved = await writeMaintenanceRecord(nextMode, auth.caller.email);
      console.info('[Maintenance Mode] Persisted update verified:', {
        maintenance_mode: saved.maintenance_mode,
        updated_by: saved.updated_by,
        updated_at: saved.updated_at,
        store: saved.store,
      });
      res.json(buildMaintenanceResponseBody(saved));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[Maintenance Mode] Failed to persist state:', message);
      res.status(503).json({
        error: `Maintenance Mode persistence failed: ${message}`,
      });
    }
  };
  app.post('/api/maintenance', (req, res) => {
    void handlePostMaintenance(req, res);
  });
  app.post('/api/maintenance/toggle', (req, res) => {
    void handlePostMaintenance(req, res);
  });

  app.get('/api/maintenance/access', async (req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const token = extractBearerToken(req);
    if (token) {
      const caller = await verifyBearerToken(token);
      if (!caller) {
        res.status(401).json({ allowed: false, verified: false });
        return;
      }
      res.json({ allowed: caller.isAdmin, verified: true, email: caller.email });
      return;
    }
    const email = typeof req.query?.email === 'string' ? req.query.email : '';
    const role = typeof req.query?.role === 'string' ? req.query.role : '';
    res.json({
      allowed: isMaintenanceAdmin(email, role),
      verified: false,
    });
  });

  // Server-side session & login guard (enforces persisted maintenance_mode)
  const handleSessionGuard = async (
    req: express.Request,
    res: express.Response,
  ): Promise<void> => {
    setMaintenanceNoStoreHeaders(res);
    let record: MaintenanceRecord;
    try {
      record = readMaintenanceRecord();
    } catch (err) {
      console.error('[Maintenance Mode] Guard unable to read persisted state:', err);
      res.status(503).json({
        allowed: false,
        error: 'Maintenance Mode persistence store is unavailable.',
      });
      return;
    }

    const token = extractBearerToken(req);
    let callerIsAdmin = false;
    let verified = false;
    if (token) {
      const caller = await verifyBearerToken(token);
      if (!caller) {
        res.status(401).json({
          allowed: false,
          maintenance_mode: record.maintenance_mode,
          error: record.maintenance_mode ? MAINTENANCE_MESSAGE : 'Invalid or expired session token.',
        });
        return;
      }
      callerIsAdmin = caller.isAdmin;
      verified = true;
    } else {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const role = typeof req.body?.role === 'string' ? req.body.role : '';
      callerIsAdmin = isMaintenanceAdmin(email, role);
    }

    if (record.maintenance_mode && !callerIsAdmin) {
      res.status(403).json({
        allowed: false,
        maintenance_mode: true,
        blocked: true,
        verified,
        error: MAINTENANCE_MESSAGE,
      });
      return;
    }

    res.json({
      allowed: true,
      maintenance_mode: record.maintenance_mode,
      blocked: record.maintenance_mode,
      verified,
    });
  };
  app.post('/api/auth/session-guard', (req, res) => {
    void handleSessionGuard(req, res);
  });
  app.post('/api/maintenance/check-login', (req, res) => {
    void handleSessionGuard(req, res);
  });

  app.post('/api/ai/review-brief', async (req, res) => {
    try {
      const record = readMaintenanceRecord();
      if (record.maintenance_mode) {
        const token = extractBearerToken(req);
        if (token) {
          const caller = await verifyBearerToken(token);
          if (caller && !caller.isAdmin) {
            res.status(403).json({ error: MAINTENANCE_MESSAGE });
            return;
          }
        }
      }
    } catch {
      // Allow AI check to report its own availability if state unreadable
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAiRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many AI review brief requests. Please wait a moment and try again.',
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'AI executive brief service is not configured. Using built-in analysis.',
      });
      return;
    }

    const requestData = req.body?.request as Record<string, unknown> | undefined;
    if (!requestData || typeof requestData !== 'object' || Array.isArray(requestData)) {
      res.status(400).json({ error: 'Invalid request payload for AI review brief.' });
      return;
    }

    const cleanField = (val: unknown, maxLen = 500, fallback = ''): string => {
      if (typeof val === 'string') return val.trim().slice(0, maxLen) || fallback;
      if (typeof val === 'number' || typeof val === 'boolean') return String(val);
      return fallback;
    };

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const checklistArr = Array.isArray(requestData.checklist)
        ? requestData.checklist.slice(0, 40)
        : [];
      const auditArr = Array.isArray(requestData.auditTrail)
        ? requestData.auditTrail.slice(-6)
        : [];

      const prompt = [
        'Analyze this enterprise operational governance request and return a concise 3-bullet executive review brief.',
        `Request ID: ${cleanField(requestData.id, 64, 'REQ')}`,
        `Title: ${cleanField(requestData.title, 200, 'Untitled')}`,
        `Department: ${cleanField(requestData.department, 80)} | Category: ${cleanField(requestData.category, 80)}`,
        `Priority: ${cleanField(requestData.priority, 40)} | Status: ${cleanField(requestData.status, 40)} | Due Date: ${cleanField(requestData.dueDate, 40)} | Overdue: ${Boolean(req.body?.isOverdue)}`,
        `Description: ${cleanField(requestData.description, 2000)}`,
        `Deliverable URL: ${cleanField(requestData.deliverableUrl, 500, 'None provided')}`,
        `Checklist Items: ${JSON.stringify(checklistArr).slice(0, 3000)}`,
        `Audit History Events (${Array.isArray(requestData.auditTrail) ? requestData.auditTrail.length : 0}): ${JSON.stringify(auditArr).slice(0, 3000)}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an enterprise QA and operational governance reviewer. Be factual, concise, and specific to the provided checklist gates, priority, SLA due date, and audit history. Keep each bullet to 1-2 crisp sentences.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              riskLevel: {
                type: Type.STRING,
                enum: ['Low Risk', 'Elevated Risk', 'Critical SLA Risk'],
              },
              summary: {
                type: Type.STRING,
                description: 'Concise executive summary of operational scope and business impact.',
              },
              completenessStatus: {
                type: Type.STRING,
                description:
                  'Assessment of QA checklist gates, deliverable link, SLA deadline, and audit history.',
              },
              recommendedAction: {
                type: Type.STRING,
                description: 'Concrete next workflow step for the reviewer or owner.',
              },
            },
            required: ['riskLevel', 'summary', 'completenessStatus', 'recommendedAction'],
          },
        },
      });

      const rawParsed = JSON.parse((response.text ?? '{}').trim()) as Record<string, unknown>;
      const allowedRiskLevels = new Set(['Low Risk', 'Elevated Risk', 'Critical SLA Risk']);
      const riskLevel =
        typeof rawParsed.riskLevel === 'string' && allowedRiskLevels.has(rawParsed.riskLevel)
          ? rawParsed.riskLevel
          : 'Elevated Risk';
      const summary = cleanField(
        rawParsed.summary,
        1500,
        'Operational scope requires standard governance review.',
      );
      const completenessStatus = cleanField(
        rawParsed.completenessStatus,
        1500,
        'Checklist gates and deliverable links require reviewer verification.',
      );
      const recommendedAction = cleanField(
        rawParsed.recommendedAction,
        1000,
        'Verify mandatory QA gates before advancing to the next workflow stage.',
      );

      res.json({
        source: 'gemini-4-hydrogen',
        generatedAt: new Date().toISOString(),
        riskLevel,
        summary,
        completenessStatus,
        recommendedAction,
      });
    } catch (err) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      console.error('[AI Review Brief] Upstream generation error (status:', status, ')');
      res.status(502).json({
        error: 'Unable to generate AI review brief right now. Using built-in analysis.',
      });
    }
  });

  app.use(
    (
      err: { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (!err) {
        next();
        return;
      }
      if (err.type === 'entity.parse.failed' || err.status === 400) {
        res.status(400).json({ error: 'Malformed JSON request body.' });
        return;
      }
      if (err.type === 'entity.too.large' || err.status === 413) {
        res.status(413).json({ error: 'Request payload exceeds the allowed size limit.' });
        return;
      }
      res.status(500).json({ error: 'Internal server error.' });
    },
  );

  if (!isProduction) {
    app.use((_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      next();
    });
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NexOps Enterprise Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
