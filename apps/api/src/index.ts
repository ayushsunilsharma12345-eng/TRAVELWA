import { staticPlugin } from '@elysiajs/static';
import fs from 'node:fs';
import path from 'node:path';
import { createApiApp, initApiRuntime } from './app.ts';
import { config } from './config.ts';

await initApiRuntime();

const app = createApiApp();

// In standalone production mode (`npm start`), serve built SolidStart client assets if present
const clientDist = path.resolve(process.cwd(), 'dist/client');
if (fs.existsSync(clientDist)) {
  app.use(
    staticPlugin({
      assets: clientDist,
      prefix: '/',
    }),
  );
}

app.listen({ port: config.port, hostname: '0.0.0.0' });
console.log(`Elysia (Bun) API + WS listening on http://0.0.0.0:${app.server?.port}`);

export type App = typeof app;
