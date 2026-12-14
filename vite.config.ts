import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json' with { type: 'json' };

function commit(): string {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'lokal';
  }
}

export default defineConfig({
  // Relative Pfade: die App läuft auch in einem Unterordner (z. B. GitHub Pages /MeinWetter/).
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(`${pkg.version} (${commit()})`) },
});
