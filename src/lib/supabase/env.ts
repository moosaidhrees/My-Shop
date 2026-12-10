// Supabase's Vercel integration provides NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (new key format);
// manual setups use NEXT_PUBLIC_SUPABASE_ANON_KEY. Accept either. Literal process.env reads are
// required so Next.js can inline NEXT_PUBLIC_* values into the browser bundle.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)!;
