import { createClient } from "@supabase/supabase-js";

// ============================================================
// PLACEHOLDER: Replace these with your Supabase project values
// ============================================================
export const SUPABASE_URL = "https://byeeidifygebwmefhmps.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ5ZWVpZGlmeWdlYndtZWZobXBzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM4NjM1NTcsImV4cCI6MjA4OTQzOTU1N30.EHaWYwKIIs1mRLMTSyHCDIvMwJftvc2CeH7oeJ8i5vI";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

export function isSupabaseConfigured(): boolean {
  return (
    !SUPABASE_URL.includes("YOUR_PROJECT_ID") &&
    !SUPABASE_ANON_KEY.includes("YOUR_ANON_KEY")
  );
}
