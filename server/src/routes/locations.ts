import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { emitLog } from '../lib/logger';

const router = Router();

// GET /api/locations - Fetch all Berlin locations, lockers, and compartments
router.get('/', async (_req: Request, res: Response) => {
  emitLog({
    method: 'GET',
    route: '/api/locations',
    step: 'SQL',
    message: 'SELECT locations -> lockers -> compartments (excluding pin_code)',
  });

  const { data, error } = await supabase
    .from('locations')
    .select(`
      id,
      name,
      address,
      lockers (
        id,
        code,
        compartments (
          id,
          slot_number,
          state,
          tracking_id,
          failed_attempts,
          updated_at
        )
      )
    `)
    .order('name', { ascending: true });

  if (error) {
    emitLog({
      method: 'GET',
      route: '/api/locations',
      step: 'RESPONSE',
      message: `Database query failed: ${error.message}`,
      statusCode: 500,
    });
    return res.status(500).json({ error: error.message });
  }

  // Sort nested lockers by code and compartments by slot_number ('01'..'04')
  const sortedLocations = (data ?? []).map((location) => ({
    ...location,
    lockers: [...(location.lockers ?? [])]
      .sort((a, b) => a.code.localeCompare(b.code))
      .map((locker) => ({
        ...locker,
        compartments: [...(locker.compartments ?? [])].sort((a, b) =>
          a.slot_number.localeCompare(b.slot_number)
        ),
      })),
  }));

  emitLog({
    method: 'GET',
    route: '/api/locations',
    step: 'RESPONSE',
    message: `Returned ${sortedLocations.length} locations with nested lockers & compartments`,
    statusCode: 200,
  });

  return res.status(200).json({ locations: sortedLocations });
});

export default router;