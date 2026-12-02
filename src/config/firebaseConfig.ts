import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

export const NEXOPS_FIREBASE_PROJECT_ID = 'nexops-enterprise-hub';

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

function cleanEnvValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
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
  const projectId =
    cleanEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID) || NEXOPS_FIREBASE_PROJECT_ID;
  const apiKey = cleanEnvValue(import.meta.env.VITE_FIREBASE_API_KEY);
  const authDomain =
    cleanEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
    (projectId ? `${projectId}.firebaseapp.com` : '');
  const storageBucket =
    cleanEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
    (projectId ? `${projectId}.firebasestorage.app` : '');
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
  if (!cfg.appId) missing.push('VITE_FIREBASE_APP_ID');
  return missing;
}

export function isFirebaseConfigured(): boolean {
  return getMissingFirebaseEnvVars().length === 0;
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  if (!cachedApp) {
    const { firestoreDatabaseId: _dbId, ...firebaseOptions } = getFirebaseConfigFromEnv();
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseOptions);
  }
  return cachedApp;
}

export function getFirebaseAuthInstance(): Auth | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedAuth) {
    cachedAuth = getAuth(app);
  }
  return cachedAuth;
}

export function getFirebaseFirestoreInstance(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (!cachedDb) {
    const { firestoreDatabaseId } = getFirebaseConfigFromEnv();
    cachedDb = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
  return cachedDb;
}
