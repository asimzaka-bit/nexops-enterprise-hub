import { GoogleGenAI, Type } from '@google/genai';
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

  // Server-side persisted Maintenance Mode state (file -> in-memory fallback -> env -> default)
  // Semantics: enabled=true ("Active") allows all approved users; enabled=false ("Inactive") blocks non-administrators with ONLY "Please try again later."
  const MAINTENANCE_MESSAGE = 'Please try again later.';
  const maintenanceStateFile = path.resolve(__dirname, '.nexops-maintenance.json');

  interface MaintenanceState {
    enabled: boolean;
    updatedAt: string | null;
    updatedBy: string | null;
    source: 'env' | 'state' | 'memory' | 'default';
    persisted: 'file' | 'memory' | 'env' | 'default';
  }

  let inMemoryMaintenanceState: MaintenanceState | null = null;

  const setMaintenanceNoStoreHeaders = (res: express.Response): void => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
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

  const readMaintenanceState = (): MaintenanceState => {
    try {
      if (fs.existsSync(maintenanceStateFile)) {
        const parsed = JSON.parse(
          fs.readFileSync(maintenanceStateFile, 'utf8'),
        ) as Partial<MaintenanceState>;
        if (typeof parsed.enabled === 'boolean') {
          const loaded: MaintenanceState = {
            enabled: parsed.enabled,
            updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
            updatedBy: typeof parsed.updatedBy === 'string' ? parsed.updatedBy : null,
            source: 'state',
            persisted: 'file',
          };
          inMemoryMaintenanceState = loaded;
          return loaded;
        }
      }
    } catch (err) {
      console.error('[Maintenance Mode] Failed to read state file; falling back to memory/env/default:', err);
    }
    if (inMemoryMaintenanceState) {
      return inMemoryMaintenanceState;
    }
    const envFlag = (process.env.MAINTENANCE_MODE ?? '').trim().toLowerCase();
    if (envFlag === 'false' || envFlag === '0') {
      return {
        enabled: false,
        updatedAt: null,
        updatedBy: 'env',
        source: 'env',
        persisted: 'env',
      };
    }
    if (envFlag === 'true' || envFlag === '1') {
      return {
        enabled: true,
        updatedAt: null,
        updatedBy: 'env',
        source: 'env',
        persisted: 'env',
      };
    }
    return {
      enabled: true,
      updatedAt: null,
      updatedBy: null,
      source: 'default',
      persisted: 'default',
    };
  };

  const writeMaintenanceState = (
    enabled: boolean,
    updatedBy: string | null,
    explicitUpdatedAt?: string,
  ): MaintenanceState => {
    const parsedTs =
      explicitUpdatedAt && Number.isFinite(Date.parse(explicitUpdatedAt))
        ? new Date(Date.parse(explicitUpdatedAt)).toISOString()
        : new Date().toISOString();
    let persisted: 'file' | 'memory' = 'file';
    try {
      const payload = {
        enabled,
        updatedAt: parsedTs,
        updatedBy,
        source: 'state' as const,
      };
      fs.writeFileSync(maintenanceStateFile, JSON.stringify(payload, null, 2), 'utf8');
    } catch (err) {
      persisted = 'memory';
      console.warn(
        '[Maintenance Mode] State file is read-only or unavailable; retained in server memory.',
        err instanceof Error ? err.message : err,
      );
    }
    const next: MaintenanceState = {
      enabled,
      updatedAt: parsedTs,
      updatedBy,
      source: persisted === 'file' ? 'state' : 'memory',
      persisted,
    };
    inMemoryMaintenanceState = next;
    return next;
  };

  const LEGACY_NON_ADMIN_EMAILS = new Set([
    'ghangster777@gmail.com',
    'asim.zaka@mmpakistan.com',
  ]);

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

  app.get('/api/maintenance/status', (_req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const state = readMaintenanceState();
    const blocked = !state.enabled;
    res.json({
      enabled: state.enabled,
      blocked,
      message: blocked ? MAINTENANCE_MESSAGE : null,
      updatedAt: state.updatedAt,
      updatedBy: state.updatedBy,
      source: state.source,
      persisted: state.persisted,
    });
  });

  app.get('/api/maintenance/access', (req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const email = typeof req.query?.email === 'string' ? req.query.email : '';
    const role = typeof req.query?.role === 'string' ? req.query.role : '';
    res.json({
      allowed: isMaintenanceAdmin(email, role),
    });
  });

  app.post('/api/maintenance/check-login', (req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const state = readMaintenanceState();
    const blocked = !state.enabled;
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    if (blocked && !isMaintenanceAdmin(email, role)) {
      res.status(403).json({
        allowed: false,
        enabled: false,
        blocked: true,
        maintenanceMode: true,
        error: MAINTENANCE_MESSAGE,
      });
      return;
    }
    res.json({
      allowed: true,
      enabled: state.enabled,
      blocked,
      maintenanceMode: blocked,
    });
  });

  app.post('/api/maintenance/toggle', (req, res) => {
    setMaintenanceNoStoreHeaders(res);
    const enabled = req.body?.enabled;
    const actorEmail = typeof req.body?.actorEmail === 'string' ? req.body.actorEmail.trim() : '';
    const actorRole = typeof req.body?.actorRole === 'string' ? req.body.actorRole.trim() : '';
    const explicitUpdatedAt =
      typeof req.body?.updatedAt === 'string' ? req.body.updatedAt.trim() : undefined;
    if (typeof enabled !== 'boolean') {
      console.warn('[Maintenance Mode] Rejected toggle request with invalid payload:', req.body);
      res.status(400).json({ error: 'Invalid Maintenance Mode configuration payload.' });
      return;
    }
    if (!isMaintenanceAdmin(actorEmail, actorRole)) {
      console.warn('[Maintenance Mode] Unauthorized toggle attempt denied:', {
        actorEmail: actorEmail || '(empty)',
        actorRole: actorRole || '(empty)',
      });
      res.status(403).json({ error: 'Administrator authorization is required to update Maintenance Mode.' });
      return;
    }
    const next = writeMaintenanceState(enabled, actorEmail || 'Administrator', explicitUpdatedAt);
    const blocked = !next.enabled;
    console.info('[Maintenance Mode] Updated successfully:', {
      enabled: next.enabled,
      blocked,
      updatedBy: next.updatedBy,
      persisted: next.persisted,
    });
    res.json({
      enabled: next.enabled,
      blocked,
      message: blocked ? MAINTENANCE_MESSAGE : null,
      updatedAt: next.updatedAt,
      updatedBy: next.updatedBy,
      source: next.source,
      persisted: next.persisted,
    });
  });

  app.post('/api/ai/review-brief', async (req, res) => {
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
