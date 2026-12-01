import { solidStart } from '@solidjs/start/config';
import tailwindcss from '@tailwindcss/vite';
import { nitro } from 'nitro/vite';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

const API_TARGET = process.env.API_INTERNAL_URL || 'http://127.0.0.1:3001';

export default defineConfig(() => {
  return {
    plugins: [
      solidStart({
        ssr: false,
        middleware: 'src/middleware/api.ts',
      }),
      nitro({
        serverDir: false,
        preset: process.env.VERCEL ? 'vercel' : undefined,
      }),
      tailwindcss(),
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '~': path.resolve(import.meta.dirname, 'src'),
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api': { target: API_TARGET, changeOrigin: true },
        '/auth': { target: API_TARGET, changeOrigin: true },
        '/routes/': { target: API_TARGET, changeOrigin: true },
        '/admin': { target: API_TARGET, changeOrigin: true },
        '/demo': { target: API_TARGET, changeOrigin: true },
        '/health': { target: API_TARGET, changeOrigin: true },
        '/metrics': { target: API_TARGET, changeOrigin: true },
        '/providers': { target: API_TARGET, changeOrigin: true },
        '/ws': { target: API_TARGET, ws: true, changeOrigin: true },
      },
    },
  };
});
