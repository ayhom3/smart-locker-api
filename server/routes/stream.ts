import { Router, Request, Response } from 'express';
import { logEmitter } from '../lib/logger';
import { BackendLogEvent } from '../lib/types';

const router = Router();

// GET /api/stream - Server-Sent Events (SSE) live backend log stream
router.get('/', (req: Request, res: Response) => {
  // 1. Set required SSE headers so the browser keeps the connection open
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // 2. Send an immediate welcome event so the UI knows the stream is connected
  const connectedEvent: BackendLogEvent = {
    id: 'stream-init',
    timestamp: new Date().toISOString(),
    method: 'GET',
    route: '/api/stream',
    step: 'STREAM',
    message: 'Connected to live backend SSE log stream',
    statusCode: 200,
  };
  res.write(`data: ${JSON.stringify(connectedEvent)}\n\n`);

  // 3. Subscribe to every log emitted by our API routes
  const onBackendLog = (log: BackendLogEvent) => {
    res.write(`data: ${JSON.stringify(log)}\n\n`);
  };

  logEmitter.on('backend-log', onBackendLog);

  // 4. Keep-alive ping every 25s so proxies/Render don't close idle connections
  const heartbeat = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 25000);

  // 5. Clean up listener & timer when the client disconnects
  req.on('close', () => {
    clearInterval(heartbeat);
    logEmitter.off('backend-log', onBackendLog);
  });
});

export default router;