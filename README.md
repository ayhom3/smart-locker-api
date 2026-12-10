# Smart Locker System - Backend API

A full-stack Smart Parcel Locker simulator built with **React**, **TypeScript**, **Node.js**, **Express**, and **Supabase (PostgreSQL)**.

It handles parcel deliveries, PIN-code pickups, door locking after failed PIN attempts, role-based access control, real-time SSE backend telemetry, and a 3-column live inspector UI.

---

### 1. Database Setup (`supabase/schema.sql`)
Created four connected PostgreSQL tables with built-in rules to keep data valid:
- **`locations`** - Locker sites (`Berlin Mitte`, `Berlin Kreuzberg`).
- **`lockers`** - Physical locker cabinets at each site (`BER-MIT-01`, `BER-KRZ-01`).
- **`compartments`** - 4 individual doors (`01` to `04`) per cabinet. Each door tracks its status (`EMPTY`, `OCCUPIED`, or `LOCKED`) and locks automatically after `3` wrong PIN attempts.
- **`compartment_events`** - History log that records every action, who did it, and when it happened.

### 2. Backend Core (`server/src/`)
- **Database Connection (`lib/db.ts`)** - Connects the Express server to Supabase using secure server credentials.
- **Live Log Streamer (`lib/logger.ts`)** - Broadcasts every auth check, database query, and door status change in real time so a frontend inspector can display them live.
- **Role & Token Checks (`lib/auth.ts`)** - Checks `Authorization: Bearer <token>` headers to identify whether a request comes from a `COURIER`, `CUSTOMER`, or `GUEST`, blocking unauthorized actions (`401` / `403`).
- **Types & Starter Server (`lib/types.ts`, `index.ts`)** - Defines data shapes in TypeScript, serves root overview (`GET /`) and health check (`GET /api/health`) endpoints, and mounts all API routers.


### 3. API Routes (`server/src/routes/`)
- **Root & Health (`index.ts`)** - Serves `GET /` (API overview and endpoint directory) and `GET /api/health` (server status check).
- **Live Backend Stream (`routes/stream.ts`)** - Opens a Server-Sent Events (`GET /api/stream`) connection so clients receive live step-by-step backend execution logs.
- **Public Locations (`routes/locations.ts`)** - Serves `GET /api/locations` with all Berlin sites, cabinets, and door statuses while hiding sensitive `pin_code` values.
- **Compartment State Machine (`routes/compartments.ts`)** - Handles parcel drop-offs (`POST /api/compartments/:id/assign`), customer PIN pickups and 3-attempt lockouts (`POST /api/compartments/:id/verify`), courier overrides (`POST /api/compartments/:id/release`), and door audit logs (`GET /api/compartments/:id/events`).

### 4. Frontend Inspector Dashboard (`client/src/`)
A 3-column React + Vite + TypeScript live inspector UI connected to the backend REST API and SSE stream:
- **Lockers Column (`App.tsx`, `api.ts`)** - Displays Berlin Mitte and Berlin Kreuzberg cabinets in `2×2` compartment grids with live state badges (`EMPTY`, `OCCUPIED`, `LOCKED`), auto-generated tracking numbers (`DHL-BER-XXXX`), and role-isolated 4-digit PIN inputs.
- **Live Backend Stream (`App.tsx`)** - Connects to `GET /api/stream` via `EventSource` to show color-coded real-time logs (`HTTP`, `AUTH`, `DB`, `STATE`, `LOCK`) grouped by action burst, with a role terminal switcher (`GUEST`, `CUSTOMER`, `COURIER`).
- **Audit History (`App.tsx`)** - Dedicated right-hand panel displaying append-only `compartment_events` from PostgreSQL for any selected compartment.


## User Roles & Demo Tokens

| Role | Bearer Token | Allowed Actions |
| :--- | :--- | :--- |
| **`COURIER`** | `Bearer courier_demo_token` | Drop off parcels into `EMPTY` doors, check door status, and unlock/reset `OCCUPIED` or `LOCKED` doors |
| **`CUSTOMER`** | `Bearer customer_demo_token` | Enter a 4-digit PIN to pick up a parcel from an `OCCUPIED` door |
| **`GUEST`** | *(No token / invalid)* | View public locker availability only; blocked from protected actions (`401 Unauthorized`) |


---

## Local Development

### 1. Database Setup
Run `supabase/schema.sql` in your Supabase SQL Editor to create the tables and seed the Berlin locations and compartments.

### 2. Backend (`server/`)
```bash
cd server
npm install
# Create .env with SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and CORS_ORIGIN=http://localhost:5173
npm run dev
```

### 3. Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Production Deployment

* **Backend (`server/`):** Hosted on Railway (`Root Directory = server`, `Build Command = npm install && npm run build`, `Start Command = npm start`) with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `CORS_ORIGIN` configured.
* **Frontend (`client/`):** Hosted on Vercel (`Root Directory = client`, `Build Command = npm run build`, `Output Directory = dist`) with `VITE_API_URL` pointing to the deployed `/api` URL.