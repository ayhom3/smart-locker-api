# Smart Locker System - Backend API

A backend API for a Smart Parcel Locker network built with **Node.js**, **Express**, **TypeScript**, and **Supabase (PostgreSQL)**.

It handles parcel deliveries, PIN-code pickups, door locking after failed PIN attempts, user role permissions, and live backend activity streaming.

---

### 1. Database Setup (`supabase/schema.sql`)
Created four connected PostgreSQL tables with built-in rules to keep data valid:
* **`locations`** - Locker sites (`Berlin Mitte`, `Berlin Kreuzberg`).
* **`lockers`** - Physical locker cabinets at each site (`BER-MIT-01`, `BER-KRZ-01`).
* **`compartments`** - 4 individual doors (`01` to `04`) per cabinet. Each door tracks its status (`EMPTY`, `OCCUPIED`, or `LOCKED`) and locks automatically after `3` wrong PIN attempts.
* **`compartment_events`** - History log that records every action, who did it, and when it happened.

### 2. Backend Core (`server/src/`)
* **Database Connection (`lib/db.ts`)** - Connects the Express server to Supabase using secure server credentials.
* **Live Log Streamer (`lib/logger.ts`)** - Broadcasts every auth check, database query, and door status change in real time so a frontend inspector can display them live.
* **Role & Token Checks (`lib/auth.ts`)** - Checks `Authorization: Bearer <token>` headers to identify whether a request comes from a `COURIER`, `CUSTOMER`, or `GUEST`, blocking unauthorized actions (`401` / `403`).
* **Types & Starter Server (`lib/types.ts`, `index.ts`)** - Defines data shapes in TypeScript and provides test endpoints (`/api/health` and `/api/test-courier`) to verify the database connection and role checks.

---

## User Roles & Demo Tokens

| Role | Bearer Token | Allowed Actions |
| :--- | :--- | :--- |
| **`COURIER`** | `Bearer courier_demo_token` | Drop off parcels into `EMPTY` doors, check door status, and unlock/reset `OCCUPIED` or `LOCKED` doors |
| **`CUSTOMER`** | `Bearer customer_demo_token` | Enter a 4-digit PIN to pick up a parcel from an `OCCUPIED` door |
| **`GUEST`** | *(No token / invalid)* | View public locker availability only; blocked from protected actions (`401 Unauthorized`) |