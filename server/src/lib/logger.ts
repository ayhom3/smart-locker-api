import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import { BackendLogEvent } from './types';

// 1. Create a single global event bus for the Node.js process
export const logEmitter = new EventEmitter();

// Allow up to 50 simultaneous browser tabs/inspectors without memory leak warnings
logEmitter.setMaxListeners(50);

// 2. Helper function that any API route can call to broadcast a live step
export function emitLog(
  event: Omit<BackendLogEvent, 'id' | 'timestamp'>
): BackendLogEvent {
  const payload: BackendLogEvent = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    ...event,
  };

  // Broadcast to all connected SSE listeners
  logEmitter.emit('backend-log', payload);

  // Also print to your VS Code terminal for server-side debugging
  console.log(
    `[${payload.step}] ${payload.method} ${payload.route} -> ${payload.message}` +
      (payload.latencyMs !== undefined ? ` (${payload.latencyMs}ms)` : '')
  );

  return payload;
}