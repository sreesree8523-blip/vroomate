import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

// Public values: safe to ship inside the app. Privacy is enforced by the database rules.
export const SUPABASE_URL = 'https://hzpvuacptrhfbvslfhcb.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_3ZRarCqCf9Fp-DLW8HUWtQ_UuDsaI4g';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type Pin = { seq: number; name: string; lat: number; lng: number; km_from_start: number };

export type Profile = {
  id: string;
  full_name: string;
  upi_id: string | null;
  vehicle_type: 'car' | 'bike' | null;
  vehicle_desc: string | null;
  spare_helmet: boolean;
  trusted_contact_phone: string | null;
};

export type Trip = {
  id: string;
  request_id: string;
  host_id: string;
  rider_id: string;
  vehicle_type: 'car' | 'bike';
  status: 'ongoing' | 'completed' | 'cancelled';
  trip_cost: number | null;
  rider_share: number | null;
  rider_paid: boolean;
  host_received: boolean;
};

// Turn a database error into a short sentence a person can act on
export function friendlyError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (/network|fetch/i.test(msg)) return 'No internet connection. Check your data or Wi-Fi and try again.';
  if (/Invalid login credentials/i.test(msg)) return 'That email and password do not match.';
  if (/already registered/i.test(msg)) return 'This email already has an account. Sign in instead.';
  if (/Password should be/i.test(msg)) return 'Use a password of at least 8 characters.';
  return msg;
}
