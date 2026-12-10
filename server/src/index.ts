import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { emitLog } from './lib/logger';
import streamRouter from './routes/stream';
import locationsRouter from './routes/locations';
import compartmentsRouter from './routes/compartments';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        callback(null, true);
      } else {
        callback(new Error(`CORS blocked for origin: ${origin}`));
      }
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// 1. Core middleware
app.use(express.json());

// 2. Request & latency telemetry middleware (emits to /api/stream)
app.use((req: Request, res: Response, next: NextFunction) => {
  // Avoid recursive logging on the SSE stream itself
  if (req.path === '/api/stream') {
    return next();
  }

  const start = Date.now();
  emitLog({
    method: req.method,
    route: req.originalUrl,
    step: 'REQUEST',
    message: `Incoming ${req.method} ${req.originalUrl}`,
  });

  res.on('finish', () => {
    const latencyMs = Date.now() - start;
    emitLog({
      method: req.method,
      route: req.originalUrl,
      step: 'RESPONSE',
      message: `Completed with status ${res.statusCode}`,
      latencyMs,
      statusCode: res.statusCode,
    });
  });

  next();
});

app.get('/', (_req: Request, res: Response) => {
  res.status(200).json({
    service: 'Smart Locker API',
    status: 'running',
    endpoints: {
      health: 'GET /api/health',
      stream: 'GET /api/stream',
      locations: 'GET /api/locations',
      assign: 'POST /api/compartments/:id/assign',
      verify: 'POST /api/compartments/:id/verify',
      release: 'POST /api/compartments/:id/release',
      events: 'GET /api/compartments/:id/events',
    },
  });
});

// 3. Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: 'smart-locker-api' });
});

// 4. Mount domain routers
app.use('/api/stream', streamRouter);
app.use('/api/locations', locationsRouter);
app.use('/api/compartments', compartmentsRouter);

// 5. Start server
app.listen(PORT, () => {
  console.log(`Smart Locker API running on port ${PORT}`);
});