/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Version aus package.json (MW-14). */
  readonly VITE_VERSION?: string;
  /** Commit-Hash des Builds (MW-14). */
  readonly VITE_COMMIT?: string;
}
