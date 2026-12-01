import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { formatMVR } from '@/lib/money';
import { H2, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Delivery and payment' };
export const revalidate = 300;

export default async function DeliveryPage() {
  const supabase = await createClient();
  const [{ data: zones }, { data: s }] = await Promise.all([
    supabase.from('delivery_zones').select('id, atoll, island, fee_laari').eq('active', true).order('atoll').order('island'),
    supabase.from('shop_settings').select('payment_window_hours').eq('id', 1).maybeSingle(),
  ]);
  return (
    <InfoPage title="Delivery and payment">
      <H2>How paying works</H2>
      <ol className="list-decimal space-y-1 ps-5">
        <li>Place your order. You will see our bank account details and your order number.</li>
        <li>Transfer the total amount to our account and use your order number as the reference.</li>
        <li>Upload a photo or PDF of the bank slip on your order page.</li>
        <li>We check the slip and approve your order, then deliver it.</li>
      </ol>
      <p>
        Please upload your slip within {s?.payment_window_hours ?? 48} hours. Orders without a slip after that time are cancelled and the items go back on sale.
      </p>
      <H2>Delivery fees</H2>
      {(zones ?? []).length === 0 ? (
        <p>Delivery fees will be listed here soon.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b text-start">
              <th className="py-2 text-start font-medium">Atoll</th>
              <th className="py-2 text-start font-medium">Island</th>
              <th className="py-2 text-end font-medium">Fee</th>
            </tr>
          </thead>
          <tbody>
            {(zones ?? []).map((z) => (
              <tr key={z.id} className="border-b last:border-0">
                <td className="py-2">{z.atoll}</td>
                <td className="py-2">{z.island}</td>
                <td className="py-2 text-end">{z.fee_laari === 0 ? 'Free' : formatMVR(z.fee_laari)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </InfoPage>
  );
}
