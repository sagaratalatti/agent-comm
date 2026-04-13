import { buildApp } from './app.js';
import { env } from './config/env.js';

async function main() {
  const app = await buildApp();

  await app.listen({ port: env.port, host: env.host });
  console.log(`Agent Comm Server running on http://${env.host}:${env.port}`);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
