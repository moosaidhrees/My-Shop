// One-time bootstrap of the first Super Admin. Run locally:
//   npm run admin:create -- you@example.com "Your Name"
// Reads .env.local. Refuses to run if a Super Admin already exists.
import { createClient } from '@supabase/supabase-js';
import { createInterface } from 'node:readline';
import { existsSync } from 'node:fs';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');

const [email, ...nameParts] = process.argv.slice(2);
const fullName = nameParts.join(' ') || 'Super Admin';
if (!email || !email.includes('@')) {
  console.error('Usage: npm run admin:create -- <email> "<full name>"');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.');
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { count, error: countErr } = await admin
  .from('staff_profiles')
  .select('user_id', { count: 'exact', head: true })
  .eq('role', 'super_admin');
if (countErr) {
  console.error('Could not read staff_profiles. Did you run the migrations?', countErr.message);
  process.exit(1);
}
if ((count ?? 0) > 0) {
  console.error('A Super Admin already exists. Use the admin Users page to add more staff.');
  process.exit(1);
}

function askHidden(prompt) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write(prompt);
    rl._writeToOutput = () => {}; // do not echo the password
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

const password = await askHidden('Choose a password (12+ characters): ');
if (password.length < 12) {
  console.error('Password must be at least 12 characters.');
  process.exit(1);
}

const { data: created, error } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});
if (error || !created.user) {
  console.error('Could not create the user:', error?.message);
  process.exit(1);
}

const { error: profileErr } = await admin.from('staff_profiles').insert({
  user_id: created.user.id,
  email,
  full_name: fullName,
  role: 'super_admin',
  active: true,
});
if (profileErr) {
  await admin.auth.admin.deleteUser(created.user.id);
  console.error('Could not create the staff profile:', profileErr.message);
  process.exit(1);
}

console.log(`Super Admin created: ${email}`);
console.log('Next: open /admin/login, sign in, and set up your authenticator app (two-factor is required).');
