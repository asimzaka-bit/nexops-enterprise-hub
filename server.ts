import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  MAINTENANCE_MESSAGE,
  extractBearerToken,
  handleAuthSession,
  handleGetMaintenance,
  handleGetMaintenanceAccess,
  handlePostMaintenance,
  handleSessionGuard,
  readMaintenanceRecord,
  verifyBearerToken,
} from './api/_maintenance.js';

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

  // Shared Maintenance Mode & Auth Session routes (identical implementation to Vercel /api/* functions)
  app.options(/^\/api\/(maintenance|auth)(\/.*)?$/, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
  });
  app.post('/api/auth/session', (req, res) => {
    void handleAuthSession(req, res);
  });
  app.get('/api/maintenance', (req, res) => {
    void handleGetMaintenance(req, res);
  });
  app.get('/api/maintenance/status', (req, res) => {
    void handleGetMaintenance(req, res);
  });
  app.post('/api/maintenance', (req, res) => {
    void handlePostMaintenance(req, res, false);
  });
  app.post('/api/maintenance/toggle', (req, res) => {
    void handlePostMaintenance(req, res, true);
  });
  app.get('/api/maintenance/access', (req, res) => {
    void handleGetMaintenanceAccess(req, res);
  });
  app.post('/api/auth/session-guard', (req, res) => {
    void handleSessionGuard(req, res);
  });
  app.post('/api/maintenance/check-login', (req, res) => {
    void handleSessionGuard(req, res);
  });

  app.post('/api/ai/review-brief', async (req, res) => {
    try {
      const record = await readMaintenanceRecord();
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
