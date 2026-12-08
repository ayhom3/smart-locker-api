import { Router, Request, Response } from 'express';
import { supabase } from '../lib/db';
import { emitLog } from '../lib/logger';
import { requireRole } from '../lib/auth';
import { Compartment } from '../lib/types';

const router = Router();

// Helper to record an immutable audit event in compartment_events
async function logCompartmentEvent(
  compartmentId: string,
  actorRole: string,
  action: string,
  metadata: Record<string, unknown> = {}
) {
  await supabase.from('compartment_events').insert({
    compartment_id: compartmentId,
    actor_role: actorRole,
    action,
    metadata,
  });
}

// POST /api/compartments/:id/assign (COURIER only)
// Transition: EMPTY -> OCCUPIED
router.post('/:id/assign', requireRole('COURIER'), async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { tracking_id, pin_code } = req.body as {
    tracking_id?: string;
    pin_code?: string;
  };

  if (!tracking_id || typeof tracking_id !== 'string' || !tracking_id.trim()) {
    return res.status(400).json({ error: 'tracking_id is required' });
  }

  // Use provided 4-digit PIN or generate a random 4-digit PIN
  const assignedPin =
    pin_code && /^\d{4}$/.test(pin_code)
      ? pin_code
      : String(Math.floor(1000 + Math.random() * 9000));

  emitLog({
    method: 'POST',
    route: `/api/compartments/${id}/assign`,
    step: 'SQL',
    message: `Fetching compartment ${id} to verify EMPTY state`,
  });

  const { data: compartment, error: fetchError } = await supabase
    .from('compartments')
    .select('*')
    .eq('id', id)
    .single<Compartment>();

  if (fetchError || !compartment) {
    return res.status(404).json({ error: 'Compartment not found' });
  }

  if (compartment.state !== 'EMPTY') {
    emitLog({
      method: 'POST',
      route: `/api/compartments/${id}/assign`,
      step: 'STATE_MACHINE',
      message: `Rejected assign: compartment is ${compartment.state} (must be EMPTY)`,
      statusCode: 409,
    });
    return res.status(409).json({
      error: `Cannot assign parcel: compartment is currently ${compartment.state}`,
    });
  }

  const { data: updated, error: updateError } = await supabase
    .from('compartments')
    .update({
      state: 'OCCUPIED',
      tracking_id: tracking_id.trim(),
      pin_code: assignedPin,
      failed_attempts: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, locker_id, slot_number, state, tracking_id, failed_attempts, updated_at')
    .single();

  if (updateError || !updated) {
    return res.status(500).json({ error: updateError?.message || 'Failed to assign compartment' });
  }

  await logCompartmentEvent(id, 'COURIER', 'PARCEL_ASSIGNED', {
    tracking_id: tracking_id.trim(),
  });

  emitLog({
    method: 'POST',
    route: `/api/compartments/${id}/assign`,
    step: 'STATE_MACHINE',
    message: `Transition EMPTY -> OCCUPIED (tracking: ${tracking_id.trim()})`,
    statusCode: 200,
  });

  // Return generated pin_code ONLY in the courier's direct assign response
  return res.status(200).json({
    compartment: updated,
    pin_code: assignedPin,
  });
});

// POST /api/compartments/:id/verify (CUSTOMER only)
// Transition: OCCUPIED -> EMPTY (valid PIN) OR OCCUPIED -> LOCKED (3 failed attempts)
router.post('/:id/verify', requireRole('CUSTOMER'), async (req: Request, res: Response) => {
  const id = String(req.params.id);
  const { pin_code } = req.body as { pin_code?: string };

  if (!pin_code || typeof pin_code !== 'string') {
    return res.status(400).json({ error: 'pin_code is required' });
  }

  const { data: compartment, error: fetchError } = await supabase
    .from('compartments')
    .select('*')
    .eq('id', id)
    .single<Compartment>();

  if (fetchError || !compartment) {
    return res.status(404).json({ error: 'Compartment not found' });
  }

  if (compartment.state !== 'OCCUPIED') {
    emitLog({
      method: 'POST',
      route: `/api/compartments/${id}/verify`,
      step: 'STATE_MACHINE',
      message: `Rejected verify: compartment is ${compartment.state} (must be OCCUPIED)`,
      statusCode: 409,
    });
    return res.status(409).json({
      error: `Cannot verify PIN: compartment is currently ${compartment.state}`,
    });
  }

  // Case 1: Correct PIN -> unlock door and reset compartment to EMPTY
  if (compartment.pin_code === pin_code.trim()) {
    const previousTracking = compartment.tracking_id;

    const { data: updated, error: updateError } = await supabase
      .from('compartments')
      .update({
        state: 'EMPTY',
        tracking_id: null,
        pin_code: null,
        failed_attempts: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('id, locker_id, slot_number, state, tracking_id, failed_attempts, updated_at')
      .single();

    if (updateError || !updated) {
      return res.status(500).json({ error: updateError?.message || 'Failed to open compartment' });
    }

    await logCompartmentEvent(id, 'CUSTOMER', 'PARCEL_PICKED_UP', {
      tracking_id: previousTracking,
    });

    emitLog({
      method: 'POST',
      route: `/api/compartments/${id}/verify`,
      step: 'STATE_MACHINE',
      message: `PIN verified -> transition OCCUPIED -> EMPTY`,
      statusCode: 200,
    });

    return res.status(200).json({
      message: 'PIN verified. Compartment unlocked and released.',
      compartment: updated,
    });
  }

  // Case 2: Wrong PIN -> increment failed_attempts; lock at 3 strikes
  const nextAttempts = compartment.failed_attempts + 1;
  const shouldLock = nextAttempts >= 3;
  const nextState = shouldLock ? 'LOCKED' : 'OCCUPIED';

  const { data: updated, error: updateError } = await supabase
    .from('compartments')
    .update({
      state: nextState,
      failed_attempts: nextAttempts,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, locker_id, slot_number, state, tracking_id, failed_attempts, updated_at')
    .single();

  if (updateError || !updated) {
    return res.status(500).json({ error: updateError?.message || 'Failed to record failed attempt' });
  }

  await logCompartmentEvent(
    id,
    'CUSTOMER',
    shouldLock ? 'COMPARTMENT_LOCKED' : 'INVALID_PIN_ATTEMPT',
    { failed_attempts: nextAttempts }
  );

  emitLog({
    method: 'POST',
    route: `/api/compartments/${id}/verify`,
    step: 'STATE_MACHINE',
    message: shouldLock
      ? `3 failed PIN attempts -> transition OCCUPIED -> LOCKED`
      : `Invalid PIN (${nextAttempts}/3 attempts)`,
    statusCode: shouldLock ? 423 : 401,
  });

  return res.status(shouldLock ? 423 : 401).json({
    error: shouldLock
      ? 'Maximum PIN attempts exceeded. Compartment is now LOCKED.'
      : `Invalid PIN. ${3 - nextAttempts} attempt(s) remaining.`,
    compartment: updated,
  });
});

// POST /api/compartments/:id/release (COURIER only)
// Transition: LOCKED or OCCUPIED -> EMPTY (admin/courier override)
router.post('/:id/release', requireRole('COURIER'), async (req: Request, res: Response) => {
  const id = String(req.params.id);

  const { data: compartment, error: fetchError } = await supabase
    .from('compartments')
    .select('*')
    .eq('id', id)
    .single<Compartment>();

  if (fetchError || !compartment) {
    return res.status(404).json({ error: 'Compartment not found' });
  }

  if (compartment.state === 'EMPTY') {
    return res.status(409).json({ error: 'Compartment is already EMPTY' });
  }

  const previousState = compartment.state;

  const { data: updated, error: updateError } = await supabase
    .from('compartments')
    .update({
      state: 'EMPTY',
      tracking_id: null,
      pin_code: null,
      failed_attempts: 0,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, locker_id, slot_number, state, tracking_id, failed_attempts, updated_at')
    .single();

  if (updateError || !updated) {
    return res.status(500).json({ error: updateError?.message || 'Failed to release compartment' });
  }

  await logCompartmentEvent(id, 'COURIER', 'COMPARTMENT_RELEASED', {
    previous_state: previousState,
    previous_tracking_id: compartment.tracking_id,
  });

  emitLog({
    method: 'POST',
    route: `/api/compartments/${id}/release`,
    step: 'STATE_MACHINE',
    message: `Courier override: ${previousState} -> EMPTY`,
    statusCode: 200,
  });

  return res.status(200).json({
    message: 'Compartment released and reset to EMPTY.',
    compartment: updated,
  });
});

// GET /api/compartments/:id/events (Public audit trail)
router.get('/:id/events', async (req: Request, res: Response) => {
  const id = String(req.params.id);

  const { data, error } = await supabase
    .from('compartment_events')
    .select('*')
    .eq('compartment_id', id)
    .order('created_at', { ascending: false });

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ events: data ?? [] });
});

export default router;