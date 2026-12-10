import type { Compartment, CompartmentEvent, Location, Role } from './types';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

const ROLE_TOKENS: Record<Role, string | null> = {
  GUEST: null,
  CUSTOMER: 'customer_demo_token',
  COURIER: 'courier_demo_token',
};

async function request<T>(
  path: string,
  role: Role,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const token = ROLE_TOKENS[role];
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  return data as T;
}

export async function fetchLocations(): Promise<Location[]> {
  const res = await request<Location[] | { locations?: Location[]; data?: Location[] }>(
    '/locations',
    'GUEST'
  );
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.locations)) return res.locations;
  if (Array.isArray(res.data)) return res.data;
  return [];
}

export function assignParcel(
  compartmentId: string,
  trackingId: string,
  role: Role,
  pinCode?: string
): Promise<{ compartment: Compartment; pin_code: string }> {
  return request(`/compartments/${compartmentId}/assign`, role, {
    method: 'POST',
    body: JSON.stringify({
      tracking_id: trackingId,
      ...(pinCode ? { pin_code: pinCode } : {}),
    }),
  });
}

export function verifyPin(
  compartmentId: string,
  pinCode: string,
  role: Role
): Promise<{ message: string; compartment: Compartment }> {
  return request(`/compartments/${compartmentId}/verify`, role, {
    method: 'POST',
    body: JSON.stringify({ pin_code: pinCode }),
  });
}

export function releaseCompartment(
  compartmentId: string,
  role: Role
): Promise<{ message: string; compartment: Compartment }> {
  return request(`/compartments/${compartmentId}/release`, role, {
    method: 'POST',
  });
}

export async function fetchEvents(compartmentId: string): Promise<CompartmentEvent[]> {
  const res = await request<
    CompartmentEvent[] | { events?: CompartmentEvent[]; data?: CompartmentEvent[] }
  >(`/compartments/${compartmentId}/events`, 'GUEST');
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.events)) return res.events;
  if (Array.isArray(res.data)) return res.data;
  return [];
}