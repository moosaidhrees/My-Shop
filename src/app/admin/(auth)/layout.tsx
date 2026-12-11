export default function AdminAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-md space-y-4 py-10" dir="ltr">
      <p className="text-center text-sm font-semibold uppercase tracking-wide text-brand-700">Stallion Fresh admin</p>
      {children}
    </div>
  );
}
