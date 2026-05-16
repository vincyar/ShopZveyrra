// Configuration
// PLEASE REPLACE THESE WITH YOUR ACTUAL SUPABASE URL AND ANON KEY
const SUPABASE_URL = 'https://pftlqkdpuzxnlcquyrnh.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_lEBetNGbZhCxwD0E6hYTug_cUY7QmUg';

// Initialize Supabase Client
window.db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
