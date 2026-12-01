// Nightly maintenance (run by .github/workflows/nightly.yml, or manually: npm run maintenance)
//  1. rejects unpaid orders past their payment window (fallback if pg_cron is not enabled)
//  2. deletes bank slips past the retention period
//  3. doubles as a keep-alive so the free Supabase project is not paused for inactivity
import { createClient } from '@supabase/supabase-js';
import { existsSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: expired, error: expErr } = await admin.rpc('expire_unpaid_orders');
if (expErr) {
  console.error('expire_unpaid_orders failed:', expErr.message);
  process.exit(1);
}
console.log(`Expired unpaid orders: ${expired}`);

const { data: due, error: dueErr } = await admin.rpc('slips_due_for_purge');
if (dueErr) {
  console.error('slips_due_for_purge failed:', dueErr.message);
  process.exit(1);
}
let removed = 0;
for (let i = 0; i < (due ?? []).length; i += 100) {
  const batch = due.slice(i, i + 100);
  const { error: rmErr } = await admin.storage.from('slips').remove(batch.map((s) => s.path));
  if (rmErr) {
    console.error('Storage removal failed:', rmErr.message);
    continue;
  }
  const { error: delErr } = await admin.from('order_slips').delete().in('id', batch.map((s) => s.id));
  if (delErr) console.error('Row deletion failed:', delErr.message);
  else removed += batch.length;
}
console.log(`Slips purged: ${removed}`);
