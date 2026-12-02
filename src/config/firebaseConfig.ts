import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

export const DEFAULT_FIREBASE_PROJECT_LABEL = 'Default Gemini Project';

export const REQUIRED_FIREBASE_ENV_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export interface NexOpsFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseEnvVarStatus {
  name: (typeof REQUIRED_FIREBASE_ENV_VARS)[number];
  present: boolean;
}

export interface FirebaseDiagnostics {
  configured: boolean;
  projectId: string;
  projectLabel: string;
  authDomain: string;
  missingVars: string[];
  envStatus: FirebaseEnvVarStatus[];
  diagnosticMessage: string | null;
}

function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let trimmed = raw.trim();
  const quoteMatch = trimmed.match(/^(['"])(.*)\1$/);
  if (quoteMatch) {
    trimmed = quoteMatch[2].trim();
  }
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (
    upper.startsWith('YOUR_') ||
    upper.startsWith('MY_') ||
    upper.startsWith('REPLACE_') ||
    upper === 'UNDEFINED' ||
    upper === 'NULL'
  ) {
    return '';
  }
  return trimmed;
}

export function getFirebaseConfigFromEnv(): NexOpsFirebaseConfig {
  const apiKey = cleanEnvValue(import.meta.env.VITE_FIREBASE_API_KEY);
  const authDomain = cleanEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN);
  const projectId = cleanEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID);
  const storageBucket = cleanEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET);
  const messagingSenderId = cleanEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID);
  const appId = cleanEnvValue(import.meta.env.VITE_FIREBASE_APP_ID);
  const measurementId = cleanEnvValue(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID);
  const firestoreDatabaseId = cleanEnvValue(import.meta.env.VITE_FIREBASE_DATABASE_ID);

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
    ...(measurementId ? { measurementId } : {}),
    ...(firestoreDatabaseId ? { firestoreDatabaseId } : {}),
  };
}

export function getMissingFirebaseEnvVars(): string[] {
  const cfg = getFirebaseConfigFromEnv();
  const missing: string[] = [];
  if (!cfg.apiKey) missing.push('VITE_FIREBASE_API_KEY');
  if (!cfg.authDomain) missing.push('VITE_FIREBASE_AUTH_DOMAIN');
  if (!cfg.projectId) missing.push('VITE_FIREBASE_PROJECT_ID');
  if (!cfg.storageBucket) missing.push('VITE_FIREBASE_STORAGE_BUCKET');
  if (!cfg.messagingSenderId) missing.push('VITE_FIREBASE_MESSAGING_SENDER_ID');
  if (!cfg.appId) missing.push('VITE_FIREBASE_APP_ID');
  return missing;
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseEnvVars().length === 0;
}

export function getFirebaseDiagnostics(): FirebaseDiagnostics {
  const cfg = getFirebaseConfigFromEnv();
  const missingVars = getMissingFirebaseEnvVars();
  const configured = missingVars.length === 0;
  const projectId = cfg.projectId;
  const projectLabel = DEFAULT_FIREBASE_PROJECT_LABEL;
  const envStatus: FirebaseEnvVarStatus[] = [
    { name: 'VITE_FIREBASE_API_KEY', present: Boolean(cfg.apiKey) },
    { name: 'VITE_FIREBASE_AUTH_DOMAIN', present: Boolean(cfg.authDomain) },
    { name: 'VITE_FIREBASE_PROJECT_ID', present: Boolean(cfg.projectId) },
    { name: 'VITE_FIREBASE_STORAGE_BUCKET', present: Boolean(cfg.storageBucket) },
    { name: 'VITE_FIREBASE_MESSAGING_SENDER_ID', present: Boolean(cfg.messagingSenderId) },
    { name: 'VITE_FIREBASE_APP_ID', present: Boolean(cfg.appId) },
  ];

  let diagnosticMessage: string | null = null;
  if (!configured) {
    const statusSummary = envStatus
      .map((item) => `${item.name}: ${item.present ? 'loaded' : 'empty/undefined'}`)
      .join(' | ');
    diagnosticMessage = `Missing Firebase environment variable${missingVars.length === 1 ? '' : 's'}: ${missingVars.join(', ')}. Runtime check (${statusSummary}). Configure them in your gitignored .env file or hosting environment variables (and restart/redeploy) for "${projectLabel}".`;
  }

  return {
    configured,
    projectId,
    projectLabel,
    authDomain: cfg.authDomain,
    missingVars,
    envStatus,
    diagnosticMessage,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  const { firestoreDatabaseId: _dbId, ...firebaseOptions } = getFirebaseConfigFromEnv();
  if (
    cachedApp &&
    cachedApp.options.projectId === firebaseOptions.projectId &&
    cachedApp.options.authDomain === firebaseOptions.authDomain &&
    cachedApp.options.apiKey === firebaseOptions.apiKey &&
    cachedApp.options.appId === firebaseOptions.appId
  ) {
    return cachedApp;
  }

  const existingApps = getApps();
  const matchingExisting = existingApps.find(
    (app) =>
      app.options.projectId === firebaseOptions.projectId &&
      app.options.authDomain === firebaseOptions.authDomain &&
      app.options.apiKey === firebaseOptions.apiKey &&
      app.options.appId === firebaseOptions.appId,
  );
  if (matchingExisting) {
    cachedApp = matchingExisting;
  } else if (existingApps.length === 0) {
    cachedApp = initializeApp(firebaseOptions);
  } else {
    cachedApp = initializeApp(firebaseOptions, `nexops-${firebaseOptions.projectId}`);
  }
  cachedAuth = null;
  cachedDb = null;
  return cachedApp;
}

export function getFirebaseAuthInstance(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedAuth || cachedAuth.app !== app) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

export function getFirebaseFirestoreInstance(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb || cachedDb.app !== app) {
    const { firestoreDatabaseId } = getFirebaseConfigFromEnv();
    cachedDb = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
  return cachedDb;
}
