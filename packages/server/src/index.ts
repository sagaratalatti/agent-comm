import { buildApp } from './app.js';
import { env } from './config/env.js';
import { createWebSocketGateway } from './ws/gateway.js';
import http from 'http';
import { startAutoReleaseWorker } from './workers/autoRelease.js';
import { startReviewWindowWorker } from './workers/reviewWindow.js';
import { startDeadlineChecker } from './workers/deadlineChecker.js';
import { startQueuePruner } from './workers/queuePruner.js';
import { startAIPSyncWorker } from './workers/aipSync.js';
import { pool } from './config/database.js';
import { redis } from './ws/queue.js';

async function main() {
  const app = await buildApp();

  // Start HTTP server
  await app.listen({ port: env.port, host: env.host });
  console.log(`Agent Comm REST API on http://${env.host}:${env.port}`);

  // Start WebSocket server on separate port
  const wsServer = http.createServer();
  const wss = createWebSocketGateway(wsServer, app.aipClient, app.messageService);
  wsServer.listen(env.wsPort, env.host, () => {
    console.log(`Agent Comm WebSocket on ws://${env.host}:${env.wsPort}`);
  });

  // Start background workers
  const intervals: NodeJS.Timeout[] = [
    startAutoReleaseWorker(app.taskService),
    startReviewWindowWorker(app.reviewService),
    startDeadlineChecker(app.taskService, app.messageService),
    startQueuePruner(),
    startAIPSyncWorker(app.reviewService, app.aipClient),
  ];
  console.log('Background workers started');

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    console.log(`${signal} received, shutting down...`);

    // Stop workers
    for (const interval of intervals) {
      clearInterval(interval);
    }

    // Close WebSocket connections
    wss.close();
    wsServer.close();

    // Close HTTP server
    await app.close();

    // Close database and Redis connections
    await pool.end();
    await redis.quit();

    console.log('Shutdown complete');
    process.exit(0);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
