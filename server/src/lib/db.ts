import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// 1. Load the secret variables from server/.env into Node's process.env
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

// 2. Fail fast on startup if either secret is missing
if (!supabaseUrl || !supabaseSecretKey) {
  throw new Error(
    'Missing SUPABASE_URL or SUPABASE_SECRET_KEY in server/.env'
  );
}

// 3. Create and export a single shared database client
export const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});