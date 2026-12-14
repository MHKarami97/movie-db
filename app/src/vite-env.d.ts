/// <reference types="vite/client" />

/** Readable app version injected at build time (e.g. "1.0.3"). */
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_BASE?: string;
  readonly VITE_WORKER_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<{}, {}, any>;
  export default component;
}
