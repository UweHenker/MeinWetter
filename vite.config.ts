import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** MW-14: Version und Commit für die Info-Seite; in GitHub Actions aus `GITHUB_SHA`. */
function commit(): string {
  const env = process.env.VITE_COMMIT ?? process.env.GITHUB_SHA;
  if (env) return env;
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'unbekannt';
  }
}

const version = (
  JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;
const buildCommit = commit();

/** Legt `version.json` neben die App, damit das Deployment geprüft werden kann (TC-14.4). */
function versionsDatei(): Plugin {
  return {
    name: 'meinwetter-version',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version, commit: buildCommit }) + '\n',
      });
    },
  };
}

export default defineConfig({
  define: {
    'import.meta.env.VITE_VERSION': JSON.stringify(version),
    'import.meta.env.VITE_COMMIT': JSON.stringify(buildCommit),
  },
  plugins: [
    react(),
    versionsDatei(),
    // MW-13: installierbare PWA. Der Service Worker hält die App-Shell offline vor;
    // die letzte Vorhersage speichert die App selbst (localStorage), nicht der Service Worker.
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'MeinWetter',
        short_name: 'MeinWetter',
        description: 'Wettervorhersage und Rückblick: Wie gut war die Vorhersage von gestern?',
        lang: 'de',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#1f6fd1',
        background_color: '#f3f6fa',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
