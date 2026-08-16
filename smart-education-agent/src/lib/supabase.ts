import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

/**
 * True if Supabase credentials are configured.
 * When false, the app should show a configuration error instead of crashing.
 */
export const isSupabaseConfigured = !!(supabaseUrl && supabaseAnonKey);

// Create client even with empty strings — methods will fail gracefully
// rather than crashing the entire app on import
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  },
);
