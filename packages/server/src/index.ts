import { buildApp } from './app.js';
import { env } from './config/env.js';
import { createWebSocketGateway } from './ws/gateway.js';
import http from 'http';

async function main() {
  const app = await buildApp();

  // Start HTTP server
  await app.listen({ port: env.port, host: env.host });
  console.log(`Agent Comm REST API on http://${env.host}:${env.port}`);

  // Start WebSocket server on separate port
  const wsServer = http.createServer();
  createWebSocketGateway(wsServer, app.aipClient, app.messageService);
  wsServer.listen(env.wsPort, env.host, () => {
    console.log(`Agent Comm WebSocket on ws://${env.host}:${env.wsPort}`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
