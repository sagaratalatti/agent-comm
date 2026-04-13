import { buildApp } from './app.js';
import { env } from './config/env.js';
import { createWebSocketGateway } from './ws/gateway.js';
import http from 'http';
import { startAutoReleaseWorker } from './workers/autoRelease.js';
import { startReviewWindowWorker } from './workers/reviewWindow.js';
import { startDeadlineChecker } from './workers/deadlineChecker.js';
import { startQueuePruner } from './workers/queuePruner.js';
import { startAIPSyncWorker } from './workers/aipSync.js';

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

  // Start background workers
  startAutoReleaseWorker(app.taskService);
  startReviewWindowWorker(app.reviewService);
  startDeadlineChecker(app.taskService, app.messageService);
  startQueuePruner();
  startAIPSyncWorker(app.reviewService, app.aipClient);
  console.log('Background workers started');
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
