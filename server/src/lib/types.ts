// 1. The 3 possible states of a physical locker compartment
export type CompartmentState = 'EMPTY' | 'OCCUPIED' | 'LOCKED';

// 2. The 3 possible caller roles determined by the Authorization header
export type Role = 'COURIER' | 'CUSTOMER' | 'GUEST';

// 3. Database table shapes (matching the columns in supabase/schema.sql)
export interface Location {
  id: string;
  name: string;
  address: string;
  created_at: string;
}

export interface Locker {
  id: string;
  location_id: string;
  code: string;
  created_at: string;
}

export interface Compartment {
  id: string;
  locker_id: string;
  slot_number: '01' | '02' | '03' | '04';
  state: CompartmentState;
  tracking_id: string | null;
  pin_code: string | null;
  failed_attempts: number;
  updated_at: string;
}

export interface CompartmentEvent {
  id: string;
  compartment_id: string;
  actor_role: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

// 4. Shape of each real-time log line sent to the Live Backend Inspector UI
export interface BackendLogEvent {
  id: string;
  timestamp: string;
  method: string;
  route: string;
  step: 'REQUEST' | 'AUTH' | 'HIERARCHY' | 'SQL' | 'STATE_MACHINE' | 'RESPONSE';
  message: string;
  latencyMs?: number;
  statusCode?: number;
}