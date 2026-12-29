import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'child_process';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

interface NexOpsBuildInfo {
  commit: string;
  branch: string;
  builtAt: string;
  env: string;
}

function resolveBuildInfo(mode: string): NexOpsBuildInfo {
  let commit = (
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.GITHUB_SHA ||
    ''
  )
    .trim()
    .slice(0, 7);

  let branch = (
    process.env.VERCEL_GIT_COMMIT_REF ||
    process.env.GITHUB_REF_NAME ||
    ''
  ).trim();

  if (!commit) {
    try {
      commit = execSync('git rev-parse --short HEAD', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim()
        .slice(0, 7);
    } catch {
      commit = 'local';
    }
  }

  if (!branch) {
    try {
      branch = execSync('git rev-parse --abbrev-ref HEAD', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
    } catch {
      branch = '';
    }
  }

  const env = (process.env.VERCEL_ENV || (mode === 'production' ? 'production' : 'development')).trim();

  return {
    commit: commit || 'local',
    branch: branch || 'main',
    builtAt: new Date().toISOString(),
    env,
  };
}

function syncFirebaseEnvFromDotEnv(rootDir: string): void {
  const envPath = path.resolve(rootDir, '.env');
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

export default defineConfig(({ mode }) => {
  syncFirebaseEnvFromDotEnv(__dirname);
  const buildInfo = resolveBuildInfo(mode);

  return {
    define: {
      __NEXOPS_BUILD_INFO__: JSON.stringify(buildInfo),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Emit uncached build manifest at /version.json so deployments from GitHub/Vercel
      // can be verified immediately without stale HTML or asset caching.
      {
        name: 'emit-nexops-version-manifest',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.resolve(distDir, 'version.json'),
              JSON.stringify(buildInfo, null, 2),
              'utf8',
            );
          }
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
