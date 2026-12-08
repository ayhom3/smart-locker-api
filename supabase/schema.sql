-- Drop existing tables if resetting
DROP TABLE IF EXISTS compartment_events CASCADE;
DROP TABLE IF EXISTS compartments CASCADE;
DROP TABLE IF EXISTS lockers CASCADE;
DROP TABLE IF EXISTS locations CASCADE;

-- 1. Locations (e.g., Berlin Mitte, Berlin Kreuzberg)
CREATE TABLE locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Lockers (physical cabinets at a location)
CREATE TABLE lockers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Compartments (4 individual doors per locker)
CREATE TABLE compartments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  locker_id UUID NOT NULL REFERENCES lockers(id) ON DELETE CASCADE,
  slot_number TEXT NOT NULL CHECK (slot_number IN ('01', '02', '03', '04')),
  state TEXT NOT NULL DEFAULT 'EMPTY' CHECK (state IN ('EMPTY', 'OCCUPIED', 'LOCKED')),
  tracking_id TEXT,
  pin_code TEXT,
  failed_attempts INT NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0 AND failed_attempts <= 3),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (locker_id, slot_number)
);

-- 4. Compartment Events (immutable audit log of every action)
CREATE TABLE compartment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  compartment_id UUID NOT NULL REFERENCES compartments(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for fast relational lookups
CREATE INDEX idx_lockers_location_id ON lockers(location_id);
CREATE INDEX idx_compartments_locker_id ON compartments(locker_id);
CREATE INDEX idx_events_compartment_id ON compartment_events(compartment_id);

-- Seed Data: 2 Berlin Locations, 2 Lockers, 8 Compartments
WITH inserted_locations AS (
  INSERT INTO locations (name, address) VALUES
    ('Berlin Mitte', 'Torstraße 112, 10119 Berlin'),
    ('Berlin Kreuzberg', 'Oranienstraße 45, 10969 Berlin')
  RETURNING id, name
),
inserted_lockers AS (
  INSERT INTO lockers (location_id, code)
  SELECT id, CASE WHEN name = 'Berlin Mitte' THEN 'BER-MIT-01' ELSE 'BER-KRZ-01' END
  FROM inserted_locations
  RETURNING id, code
)
INSERT INTO compartments (locker_id, slot_number, state, tracking_id, pin_code, failed_attempts)
SELECT
  l.id,
  s.slot_number,
  CASE
    WHEN l.code = 'BER-MIT-01' AND s.slot_number = '01' THEN 'OCCUPIED'
    WHEN l.code = 'BER-KRZ-01' AND s.slot_number = '02' THEN 'LOCKED'
    ELSE 'EMPTY'
  END,
  CASE
    WHEN l.code = 'BER-MIT-01' AND s.slot_number = '01' THEN 'PKG-8841'
    WHEN l.code = 'BER-KRZ-01' AND s.slot_number = '02' THEN 'PKG-9920'
    ELSE NULL
  END,
  CASE
    WHEN l.code = 'BER-MIT-01' AND s.slot_number = '01' THEN '4829'
    WHEN l.code = 'BER-KRZ-01' AND s.slot_number = '02' THEN '7310'
    ELSE NULL
  END,
  CASE
    WHEN l.code = 'BER-KRZ-01' AND s.slot_number = '02' THEN 3
    ELSE 0
  END
FROM inserted_lockers l
CROSS JOIN (VALUES ('01'), ('02'), ('03'), ('04')) AS s(slot_number);

-- Grant table privileges to Supabase service_role
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT USAGE ON SCHEMA public TO service_role;