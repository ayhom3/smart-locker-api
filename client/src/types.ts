export type Role = 'GUEST' | 'CUSTOMER' | 'COURIER';

export type CompartmentState = 'EMPTY' | 'OCCUPIED' | 'LOCKED';

export interface Compartment {
  id: string;
  locker_id: string;
  slot_number: string;
  state: CompartmentState;
  tracking_id: string | null;
  failed_attempts: number;
  updated_at: string;
}

export interface Locker {
  id: string;
  code: string;
  name: string;
  compartments: Compartment[];
}

export interface Location {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  lockers: Locker[];
}

export interface CompartmentEvent {
  id: string;
  compartment_id: string;
  event_type: string;
  actor_role: Role;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface BackendLogEvent {
  id: string;
  timestamp: string;
  category: 'REQUEST' | 'AUTH' | 'SQL' | 'STATE_MACHINE' | 'RESPONSE' | 'ERROR';
  message: string;
  meta?: Record<string, unknown>;
}