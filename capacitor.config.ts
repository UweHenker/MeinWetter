import type { CapacitorConfig } from '@capacitor/cli';

/**
 * MW-15: iPhone-App mit Capacitor. Die App lädt den Vite-Build (`dist/`) lokal im WebView;
 * `src/core` und die Oberfläche werden unverändert wiederverwendet (ADR 002).
 */
const config: CapacitorConfig = {
  appId: 'de.henker.meinwetter',
  appName: 'MeinWetter',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    scheme: 'MeinWetter',
  },
};

export default config;
