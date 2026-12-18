import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

// A secret key in the website would give every visitor full database access.
function isSecret(k) {
  if (k.startsWith('sb_secret_')) return true;
  try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; }
  catch { return false; }
}
if (key && isSecret(key)) throw new Error('VITE_SUPABASE_ANON_KEY holds a secret key. Use the anon/publishable key and rotate the secret one.');

// Sample-data preview. Only possible with the dev server, never in a built site.
export const DEMO = import.meta.env.DEV && import.meta.env.VITE_DEMO === 'true';
export const supabase = url && key ? createClient(url, key) : null;
