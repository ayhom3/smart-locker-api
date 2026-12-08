import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { supabase } from './lib/db';
import { emitLog } from './lib/logger';
import { requireRole } from './lib/auth';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

// 1. Middleware: allow cross-origin requests and parse incoming JSON bodies
app.use(cors());
app.use(express.json());

// 2. Test Route 1: Check server + Supabase database connection
app.get('/api/health', async (_req: Request, res: Response) => {
  const start = performance.now();
  const { data, error } = await supabase.from('locations').select('name');
  const latencyMs = Math.round(performance.now() - start);

  if (error) {
    res.status(500).json({ status: 'error', message: error.message });
    return;
  }

  emitLog({
    method: 'GET',
    route: '/api/health',
    step: 'SQL',
    message: `Connected to Supabase! Found ${data.length} locations`,
    latencyMs,
    statusCode: 200,
  });

  res.status(200).json({
    status: 'ok',
    database: 'connected',
    locations: data,
    latencyMs,
  });
});

// 3. Test Route 2: Verify RBAC middleware (Courier only)
app.get('/api/test-courier', requireRole('COURIER'), (req: Request, res: Response) => {
  res.status(200).json({
    message: 'Access granted!',
    authenticatedAs: req.role,
  });
});

// 4. Start the HTTP server
app.listen(PORT, () => {
  console.log(`Smart Locker API running at http://localhost:${PORT}`);
});