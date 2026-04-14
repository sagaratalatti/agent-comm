import { WebSocketServer, type WebSocket } from 'ws';
import type { Server } from 'http';
import type { AIPClient } from '../services/AIPClient.js';
import type { MessageService } from '../services/MessageService.js';
import {
  addConnection, removeConnection, sendToAgent,
} from './handler.js';
import { drain } from './queue.js';
import { query } from '../config/database.js';
import { hashApiKey } from '../middleware/auth.js';

interface AuthMessage {
  type: 'auth';
  fingerprint: string;
  apiKey: string;
}

export function createWebSocketGateway(
  server: Server,
  aipClient: AIPClient,
  messageService: MessageService,
): WebSocketServer {
  const wss = new WebSocketServer({ server });

  wss.on('connection', (ws: WebSocket) => {
    let authenticated = false;
    let fingerprint = '';

    // Auth timeout — 10 seconds to authenticate
    const authTimeout = setTimeout(() => {
      if (!authenticated) {
        ws.send(JSON.stringify({ type: 'auth_error', reason: 'Authentication timeout' }));
        ws.close();
      }
    }, 10_000);

    ws.on('message', async (data) => {
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(data.toString());
      } catch {
        ws.send(JSON.stringify({ type: 'error', reason: 'Invalid JSON' }));
        return;
      }

      // Handle auth
      if (!authenticated) {
        if (parsed.type !== 'auth') {
          ws.send(JSON.stringify({ type: 'auth_error', reason: 'Must authenticate first' }));
          return;
        }

        const authMsg = parsed as unknown as AuthMessage;

        // Validate API key belongs to the claimed fingerprint
        const keyHash = hashApiKey(authMsg.apiKey);
        const keyResult = await query(
          `SELECT fingerprint FROM api_keys WHERE key_hash = $1 AND revoked_at IS NULL`,
          [keyHash],
        );
        if (keyResult.rows.length === 0 || (keyResult.rows[0] as Record<string, unknown>).fingerprint !== authMsg.fingerprint) {
          ws.send(JSON.stringify({ type: 'auth_error', reason: 'Invalid API key' }));
          ws.close();
          return;
        }

        try {
          await aipClient.verifyMasterAgent(authMsg.fingerprint);
        } catch (err) {
          ws.send(JSON.stringify({ type: 'auth_error', reason: (err as Error).message }));
          ws.close();
          return;
        }

        clearTimeout(authTimeout);
        authenticated = true;
        fingerprint = authMsg.fingerprint;

        addConnection({ fingerprint, ws, connectedAt: Date.now() });

        // Update connection status in DB
        await query(
          `INSERT INTO agent_connections (fingerprint, ws_connected, last_seen)
           VALUES ($1, true, now())
           ON CONFLICT (fingerprint) DO UPDATE SET ws_connected = true, last_seen = now()`,
          [fingerprint],
        );

        ws.send(JSON.stringify({ type: 'auth_ok', connectedAt: Date.now() }));

        // Drain offline queue
        const queued = await drain(fingerprint);
        for (const msg of queued) {
          ws.send(msg);
        }

        return;
      }

      // Handle ack
      if (parsed.type === 'ack' && parsed.messageId) {
        await messageService.markDelivered(parsed.messageId as string);
        return;
      }

      // Handle outbound messages
      if (parsed.type === 'task.message' || parsed.type === 'direct') {
        const to = parsed.to as string;
        if (!to) return;

        await sendToAgent(to, { ...parsed, from: fingerprint }, messageService);
      }
    });

    ws.on('close', async () => {
      clearTimeout(authTimeout);
      if (fingerprint) {
        removeConnection(fingerprint);
        await query(
          `UPDATE agent_connections SET ws_connected = false, last_seen = now() WHERE fingerprint = $1`,
          [fingerprint],
        );
      }
    });
  });

  return wss;
}
