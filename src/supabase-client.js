import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// A Supabase publishable key is designed to be exposed in browser applications.
// Never place a Supabase secret/service-role key in this file or the GitHub repo.
export const SUPABASE_URL = "https://vhenijjxfsilpypaulip.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HZfQPbxxPID-yWi3gF1Ftw_ZRviTzip";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
