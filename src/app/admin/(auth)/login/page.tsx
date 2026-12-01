import { TurnstileField } from '@/components/TurnstileField';
import { StaffLoginForm } from './StaffLoginForm';

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const { e } = await searchParams;
  const notice =
    e === 'timeout' ? 'Your session expired. Please sign in again.' : e === 'noaccess' ? 'This account does not have admin access.' : null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Sign in</h1>
      {notice && <p role="alert" className="text-sm text-amber-700">{notice}</p>}
      <StaffLoginForm turnstile={<TurnstileField />} />
    </div>
  );
}
