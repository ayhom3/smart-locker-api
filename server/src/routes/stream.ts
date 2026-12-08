import { Router, Request, Response } from 'express';
import { logEmitter } from '../lib/logger.js';
import { BackendLogEvent } from '../lib/types.js';

const router = Router();

// GET /api/stream - Server-Sent Events (SSE) live backend log stream
router.get('/', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const connectedEvent: BackendLogEvent = {
    id: 'stream-init',
    timestamp: new Date().toISOString(),
    method: 'GET',
    route: '/api/stream',
    step: 'RESPONSE',
    message: 'Connected to live backend SSE log stream',
    statusCode: 200,
  };
  res.write(`data: ${JSON.stringify(connectedEvent)}\n\n`);

  const onBackendLog = (log: BackendLogEvent) => {
    res.write(`data: ${JSON.stringify(log)}\n\n`);
  };

  logEmitter.on('backend-log', onBackendLog);

  const heartbeat = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    logEmitter.off('backend-log', onBackendLog);
  });
});

export default router;