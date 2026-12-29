/// <reference types="vite/client" />

interface NexOpsBuildInfo {
  commit: string;
  branch: string;
  builtAt: string;
  env: string;
}

declare const __NEXOPS_BUILD_INFO__: NexOpsBuildInfo;
