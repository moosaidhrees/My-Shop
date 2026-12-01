import { requireStaff } from '@/lib/staff';
import { saveSettingsAction, saveZoneAction } from '@/actions/admin-settings';
import { SettingsForm, ZoneRow } from './SettingsControls';
import type { DeliveryZone, ShopSettings } from '@/lib/types';

export default async function AdminSettingsPage() {
  const { supabase } = await requireStaff('settings.manage');
  const [{ data: settings }, { data: zones }] = await Promise.all([
    supabase.from('shop_settings').select('*').eq('id', 1).single(),
    supabase.from('delivery_zones').select('*').order('atoll').order('island'),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <h1 className="text-2xl font-bold">Settings</h1>
      <SettingsForm settings={settings as ShopSettings} action={saveSettingsAction} />

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Delivery fees</h2>
        <p className="text-sm text-gray-600">One row per atoll and island. Customers pick their island at checkout and the fee is added automatically.</p>
        <div className="space-y-3">
          {((zones ?? []) as DeliveryZone[]).map((z) => <ZoneRow key={z.id} zone={z} action={saveZoneAction.bind(null, z.id)} />)}
        </div>
        <details className="card p-4">
          <summary className="cursor-pointer font-medium text-brand-700">Add a delivery zone</summary>
          <div className="mt-3"><ZoneRow zone={null} action={saveZoneAction.bind(null, null)} /></div>
        </details>
      </section>
    </div>
  );
}
