import type WebSocket from 'ws';
import type { MessageService } from '../services/MessageService.js';
import { enqueue } from './queue.js';
import type { MessageType } from '../types/message.js';

export interface ConnectedAgent {
  fingerprint: string;
  ws: WebSocket;
  connectedAt: number;
}

const connections = new Map<string, ConnectedAgent>();

export function getConnection(fingerprint: string): ConnectedAgent | undefined {
  return connections.get(fingerprint);
}

export function addConnection(agent: ConnectedAgent): void {
  connections.set(agent.fingerprint, agent);
}

export function removeConnection(fingerprint: string): void {
  connections.delete(fingerprint);
}

export function getAllConnections(): Map<string, ConnectedAgent> {
  return connections;
}

export async function sendToAgent(
  to: string,
  message: Record<string, unknown>,
  messageService: MessageService,
): Promise<void> {
  const serialized = JSON.stringify(message);
  const conn = connections.get(to);

  // Persist to DB
  await messageService.create(
    message.type as MessageType,
    message.from as string,
    to,
    message.payload as { content: string; attachments?: unknown[] },
    message.taskId as string | undefined,
  );

  if (conn && conn.ws.readyState === conn.ws.OPEN) {
    conn.ws.send(serialized);
  } else {
    // Offline — queue in Redis
    await enqueue(to, serialized);
  }
}
