import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface ApiRequest {
  method?: string;
  url?: string;
  path?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, unknown>;
  body?: unknown;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface ApiResponse {
  statusCode?: number;
  setHeader: (name: string, value: string | string[]) => unknown;
  end: (chunk?: string) => unknown;
  status?: (code: number) => ApiResponse;
  json?: (payload: unknown) => unknown;
}

export interface MaintenanceRecord {
  maintenance_mode: boolean;
  updated_at: string | null;
  updated_by: string | null;
  persisted: true;
  store: 'file' | 'database' | 'kv';
}

export interface VerifiedCaller {
  email: string;
  role?: string;
  provider: 'firebase' | 'supabase' | 'session';
  isAdmin: boolean;
}

// Single server-backed source of truth for Maintenance Mode (non-inverted semantics):
//   maintenance_mode = true  ("Active" / Locked)   -> ONLY verified Admin / Super Admin accounts allowed; non-admins receive ONLY "Please try again later."
//   maintenance_mode = false ("Inactive" / Unlocked) -> approved standard and admin users may sign in freely
export const MAINTENANCE_MESSAGE = 'Please try again later.';

const MAINTENANCE_KV_KEY = 'nexops:maintenance_mode';
const MAINTENANCE_DB_STATE_KEY = 'nexops_maintenance_mode';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 64 * 1024;
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const LEGACY_NON_ADMIN_EMAILS = new Set([
  'ghangster777@gmail.com',
  'asim.zaka@mmpakistan.com',
]);

const getMaintenanceStateFilePath = (): string =>
  path.resolve(process.cwd(), '.nexops-maintenance.json');

export const setMaintenanceNoStoreHeaders = (res: ApiResponse): void => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
};

export const sendJson = (res: ApiResponse, statusCode: number, payload: unknown): void => {
  setMaintenanceNoStoreHeaders(res);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    const target = res.status(statusCode);
    if (typeof target.json === 'function') {
      target.json(payload);
      return;
    }
  }
  res.statusCode = statusCode;
  res.end(JSON.stringify(payload));
};

const getHeaderValue = (req: ApiRequest, headerName: string): string | null => {
  const lower = headerName.toLowerCase();
  const raw = req.headers[lower] ?? req.headers[headerName];
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0];
  return null;
};

const getQueryParam = (req: ApiRequest, name: string): string => {
  const fromQuery = req.query?.[name];
  if (typeof fromQuery === 'string') return fromQuery;
  if (Array.isArray(fromQuery) && typeof fromQuery[0] === 'string') return fromQuery[0];
  if (typeof req.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(name) ?? '';
    } catch {
      return '';
    }
  }
  return '';
};

const readJsonBody = async (req: ApiRequest): Promise<Record<string, unknown>> => {
  if (req.body && typeof req.body === 'object' && !Array.isArray(req.body) && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    if (!req.body.trim()) return {};
    const parsed = JSON.parse(req.body) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }
  if (Buffer.isBuffer(req.body)) {
    const text = req.body.toString('utf8').trim();
    if (!text) return {};
    const parsed = JSON.parse(text) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  }
  if (typeof req.on !== 'function') {
    return {};
  }
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on?.('data', (chunk: unknown) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk ?? ''));
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        return;
      }
      chunks.push(buf);
    });
    req.on?.('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        resolve(
          parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as Record<string, unknown>)
            : {},
        );
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on?.('error', (err: unknown) => {
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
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

export const isMaintenanceAdmin = (email?: string, role?: string): boolean => {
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
  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    ''
  ).trim();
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
    if (!crypto.verify('RSA-SHA256', signingInput, certPem, signature)) {
      return null;
    }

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

const mintServerSessionToken = (
  email: string,
  role?: string,
): { token: string; expiresAt: string } => {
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

export const extractBearerToken = (req: ApiRequest): string | null => {
  const header = getHeaderValue(req, 'authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const token = match[1].trim();
  return token || null;
};

export const verifyBearerToken = async (token: string): Promise<VerifiedCaller | null> => {
  const sessionCaller = verifyServerSessionToken(token);
  if (sessionCaller) return sessionCaller;
  const firebaseCaller = await verifyFirebaseIdToken(token);
  if (firebaseCaller) return firebaseCaller;
  const supabaseCaller = await verifySupabaseToken(token);
  if (supabaseCaller) return supabaseCaller;
  return null;
};

const verifyAdminRequest = async (
  req: ApiRequest,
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

const getKvConfig = (): { url: string; token: string } | null => {
  const url = (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
};

const getSupabaseConfig = (): {
  url: string;
  readKey: string;
  serviceKey: string | null;
} | null => {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() || null;
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim();
  const readKey = serviceKey || anonKey;
  if (!url || !readKey) return null;
  return { url: url.replace(/\/+$/, ''), readKey, serviceKey };
};

const parseStoredPayload = (
  raw: unknown,
  store: 'file' | 'database' | 'kv',
): MaintenanceRecord => {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as {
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
    mode = !parsed.enabled;
  } else {
    throw new Error('Persisted Maintenance Mode record is missing a valid boolean maintenance_mode field.');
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
    store,
  };
};

export const readMaintenanceRecord = async (): Promise<MaintenanceRecord> => {
  // 1. Vercel KV / Upstash Redis REST
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(MAINTENANCE_KV_KEY)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${kv.token}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`KV read failed (HTTP ${res.status}).`);
    }
    const body = (await res.json()) as { result?: unknown };
    if (body.result) {
      const parsed = typeof body.result === 'string' ? JSON.parse(body.result) : body.result;
      return parseStoredPayload(parsed, 'kv');
    }
  }

  // 2. Supabase nexops_system_state table
  const sb = getSupabaseConfig();
  if (sb) {
    try {
      const res = await fetch(
        `${sb.url}/rest/v1/nexops_system_state?state_key=eq.${encodeURIComponent(MAINTENANCE_DB_STATE_KEY)}&select=payload,updated_at,updated_by&limit=1`,
        {
          method: 'GET',
          headers: {
            apikey: sb.readKey,
            Authorization: `Bearer ${sb.readKey}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        },
      );
      if (res.ok) {
        const rows = (await res.json()) as Array<{
          payload?: unknown;
          updated_at?: unknown;
          updated_by?: unknown;
        }>;
        if (Array.isArray(rows) && rows.length > 0 && rows[0]?.payload) {
          const base = parseStoredPayload(rows[0].payload, 'database');
          return {
            ...base,
            updated_at:
              base.updated_at ?? (typeof rows[0].updated_at === 'string' ? rows[0].updated_at : null),
            updated_by:
              base.updated_by ?? (typeof rows[0].updated_by === 'string' ? rows[0].updated_by : null),
          };
        }
      } else {
        const detail = (await res.text().catch(() => '')).slice(0, 180);
        console.warn('[Maintenance Mode] Supabase nexops_system_state read returned non-OK:', {
          status: res.status,
          detail,
        });
        if (process.env.VERCEL === '1') {
          throw new Error(`Database read failed (HTTP ${res.status}): ${detail}`);
        }
      }
    } catch (err) {
      if (process.env.VERCEL === '1') {
        throw err;
      }
      console.warn('[Maintenance Mode] Supabase read unavailable; checking local persisted file:', err);
    }
  }

  // 3. Atomic file store (local Node / Express / AI Studio container)
  const filePath = getMaintenanceStateFilePath();
  if (fs.existsSync(filePath)) {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    return parseStoredPayload(raw, 'file');
  }

  // 4. Initial seed when no persisted record exists yet
  const envFlag = (process.env.MAINTENANCE_MODE ?? '').trim().toLowerCase();
  const seededMode = envFlag === 'true' || envFlag === '1';
  return {
    maintenance_mode: seededMode,
    updated_at: null,
    updated_by: seededMode ? 'env' : null,
    persisted: true,
    store: kv ? 'kv' : sb ? 'database' : 'file',
  };
};

export const writeMaintenanceRecord = async (
  maintenance_mode: boolean,
  updated_by: string,
): Promise<MaintenanceRecord> => {
  const updated_at = new Date().toISOString();
  const recordPayload = {
    maintenance_mode,
    updated_at,
    updated_by,
  };

  // 1. Vercel KV / Upstash Redis REST
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/set/${encodeURIComponent(MAINTENANCE_KV_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(recordPayload)),
    });
    if (!res.ok) {
      const snippet = (await res.text().catch(() => '')).slice(0, 200);
      throw new Error(`KV persistence failed (HTTP ${res.status}): ${snippet}`);
    }
    return readMaintenanceRecord();
  }

  // 2. Supabase nexops_system_state table (prefers SUPABASE_SERVICE_ROLE_KEY; falls back to configured key only after Admin Bearer auth is verified)
  const sb = getSupabaseConfig();
  if (sb && (sb.serviceKey || process.env.VERCEL === '1')) {
    const writeKey = sb.serviceKey || sb.readKey;
    const dbRes = await fetch(`${sb.url}/rest/v1/nexops_system_state?on_conflict=state_key`, {
      method: 'POST',
      headers: {
        apikey: writeKey,
        Authorization: `Bearer ${writeKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        state_key: MAINTENANCE_DB_STATE_KEY,
        payload: recordPayload,
        updated_at,
        updated_by,
      }),
    });
    if (!dbRes.ok) {
      const snippet = (await dbRes.text().catch(() => '')).slice(0, 200);
      const hint = !sb.serviceKey
        ? ' Configure SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables if RLS restricts writes.'
        : '';
      throw new Error(`Database persistence failed (HTTP ${dbRes.status}): ${snippet}.${hint}`);
    }
    return readMaintenanceRecord();
  }

  // On Vercel serverless, the filesystem is read-only/ephemeral — require real KV or Supabase
  if (process.env.VERCEL === '1') {
    throw new Error(
      'Server-side persistence is not configured on Vercel. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or KV_REST_API_URL and KV_REST_API_TOKEN) in Vercel Environment Variables.',
    );
  }

  // 3. Atomic file store (local Node / Express / AI Studio)
  const filePath = getMaintenanceStateFilePath();
  const baseDir = path.dirname(filePath);
  const tmpName = `.nexops-maintenance.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = path.resolve(baseDir, tmpName);
  if (path.dirname(tmpPath) !== baseDir) {
    throw new Error('Invalid persistence path.');
  }
  let fd: number | null = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeFileSync(fd, `${JSON.stringify(recordPayload, null, 2)}\n`, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = null;
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close error during cleanup
      }
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore unlink error during cleanup
    }
    throw err;
  }

  return readMaintenanceRecord();
};

export const buildMaintenanceResponseBody = (record: MaintenanceRecord) => ({
  maintenance_mode: record.maintenance_mode,
  updated_at: record.updated_at,
  updated_by: record.updated_by,
  persisted: record.persisted,
  store: record.store,
  blocked: record.maintenance_mode,
  message: record.maintenance_mode ? MAINTENANCE_MESSAGE : null,
});

export const handleGetMaintenance = async (_req: ApiRequest, res: ApiResponse): Promise<void> => {
  try {
    const record = await readMaintenanceRecord();
    sendJson(res, 200, buildMaintenanceResponseBody(record));
  } catch (err) {
    console.error('[Maintenance Mode] Failed to read persisted state:', err);
    sendJson(res, 503, {
      error:
        err instanceof Error
          ? err.message
          : 'Maintenance Mode persistence store is unavailable or corrupted.',
    });
  }
};

export const handlePostMaintenance = async (
  req: ApiRequest,
  res: ApiResponse,
  allowLegacyTogglePayload = false,
): Promise<void> => {
  const auth = await verifyAdminRequest(req);
  if (!auth.ok) {
    console.warn('[Maintenance Mode] Rejected unauthorized update attempt:', {
      status: auth.status,
      reason: auth.error,
    });
    sendJson(res, auth.status, { error: auth.error });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    sendJson(res, msg === 'PAYLOAD_TOO_LARGE' ? 413 : 400, {
      error: msg === 'PAYLOAD_TOO_LARGE' ? 'Request payload too large.' : 'Malformed JSON request body.',
    });
    return;
  }

  let nextMode: boolean | null = null;
  if (typeof body.maintenance_mode === 'boolean') {
    nextMode = body.maintenance_mode;
  } else if (allowLegacyTogglePayload && typeof body.enabled === 'boolean') {
    nextMode = !body.enabled;
  }

  if (nextMode === null) {
    sendJson(res, 400, {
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
    sendJson(res, 200, buildMaintenanceResponseBody(saved));
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Maintenance Mode] Failed to persist state:', message);
    sendJson(res, 503, {
      error: `Maintenance Mode persistence failed: ${message}`,
    });
  }
};

export const handleGetMaintenanceAccess = async (
  req: ApiRequest,
  res: ApiResponse,
): Promise<void> => {
  const token = extractBearerToken(req);
  if (token) {
    const caller = await verifyBearerToken(token);
    if (!caller) {
      sendJson(res, 401, { allowed: false, verified: false });
      return;
    }
    sendJson(res, 200, { allowed: caller.isAdmin, verified: true, email: caller.email });
    return;
  }
  const email = getQueryParam(req, 'email');
  const role = getQueryParam(req, 'role');
  sendJson(res, 200, {
    allowed: isMaintenanceAdmin(email, role),
    verified: false,
  });
};

export const handleSessionGuard = async (req: ApiRequest, res: ApiResponse): Promise<void> => {
  let record: MaintenanceRecord;
  try {
    record = await readMaintenanceRecord();
  } catch (err) {
    console.error('[Maintenance Mode] Guard unable to read persisted state:', err);
    sendJson(res, 503, {
      allowed: false,
      error: 'Maintenance Mode persistence store is unavailable.',
    });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { allowed: false, error: 'Malformed JSON request body.' });
    return;
  }

  const token = extractBearerToken(req);
  let callerIsAdmin = false;
  let verified = false;
  if (token) {
    const caller = await verifyBearerToken(token);
    if (!caller) {
      sendJson(res, 401, {
        allowed: false,
        maintenance_mode: record.maintenance_mode,
        error: record.maintenance_mode ? MAINTENANCE_MESSAGE : 'Invalid or expired session token.',
      });
      return;
    }
    callerIsAdmin = caller.isAdmin;
    verified = true;
  } else {
    const email = typeof body.email === 'string' ? body.email : '';
    const role = typeof body.role === 'string' ? body.role : '';
    callerIsAdmin = isMaintenanceAdmin(email, role);
  }

  if (record.maintenance_mode && !callerIsAdmin) {
    sendJson(res, 403, {
      allowed: false,
      maintenance_mode: true,
      blocked: true,
      verified,
      error: MAINTENANCE_MESSAGE,
    });
    return;
  }

  sendJson(res, 200, {
    allowed: true,
    maintenance_mode: record.maintenance_mode,
    blocked: record.maintenance_mode,
    verified,
  });
};

export const handleAuthSession = async (req: ApiRequest, res: ApiResponse): Promise<void> => {
  const bearer = extractBearerToken(req);
  if (bearer) {
    const caller = await verifyBearerToken(bearer);
    if (!caller) {
      sendJson(res, 401, { error: 'Invalid or expired authentication token.' });
      return;
    }
    const minted = mintServerSessionToken(caller.email, caller.role);
    sendJson(res, 200, {
      token: minted.token,
      expiresAt: minted.expiresAt,
      email: caller.email,
      isAdmin: caller.isAdmin,
    });
    return;
  }

  let body: Record<string, unknown> = {};
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Malformed JSON request body.' });
    return;
  }

  const configuredPasscode = process.env.NEXOPS_ADMIN_PASSCODE?.trim();
  const submittedEmail =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const submittedPasscode = typeof body.passcode === 'string' ? body.passcode : '';
  if (
    configuredPasscode &&
    submittedEmail &&
    submittedPasscode &&
    isMaintenanceAdmin(submittedEmail) &&
    timingSafeStringEqual(submittedPasscode, configuredPasscode)
  ) {
    const minted = mintServerSessionToken(submittedEmail, 'Admin');
    sendJson(res, 200, {
      token: minted.token,
      expiresAt: minted.expiresAt,
      email: submittedEmail,
      isAdmin: true,
    });
    return;
  }

  sendJson(res, 401, {
    error: 'Verified authentication token is required to establish a server session.',
  });
};

export const handleOptions = (res: ApiResponse, allowMethods: string): void => {
  setMaintenanceNoStoreHeaders(res);
  res.setHeader('Allow', allowMethods);
  res.statusCode = 204;
  res.end();
};
