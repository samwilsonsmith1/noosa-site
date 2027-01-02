// Reads one table of the app's listings with its public key, the same as build-pages.mjs does.
const BASE = process.env.SUPABASE_URL || 'https://umktkwggbjhwotnvafjo.supabase.co';
const KEY = process.env.SUPABASE_KEY || 'sb_publishable_M7yFbPRsyRWmJ05qo6pfeg_fIoabeMV';
export async function table(name) {
  const res = await fetch(`${BASE}/rest/v1/${name}?select=*`, { headers: { apikey: KEY } });
  if (!res.ok) throw new Error(`${name}: ${res.status} ${await res.text()}`);
  return res.json();
}
