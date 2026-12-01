const api = Bun.spawn(['bun', 'run', 'apps/api/src/index.ts'], {
  stdout: 'inherit',
  stderr: 'inherit',
  env: { ...process.env, API_PORT: '3001' },
});

const web = Bun.spawn(['npx', 'vite', 'dev', '--port', '3000', '--host', '0.0.0.0'], {
  stdout: 'inherit',
  stderr: 'inherit',
  env: { ...process.env, API_INTERNAL_URL: 'http://127.0.0.1:3001' },
});

const shutdown = () => {
  api.kill();
  web.kill();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await Promise.race([api.exited, web.exited]);
shutdown();
