import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'About' };
export const revalidate = 300;

export default async function AboutPage() {
  const supabase = await createClient();
  const { data: s } = await supabase.from('shop_settings').select('shop_name').eq('id', 1).maybeSingle();
  const name = s?.shop_name || 'Stallion Fresh';
  return (
    <InfoPage title={`About ${name}`}>
      <p>
        {name} is a local online shop. Browse the catalogue, place an order, pay by bank transfer and we deliver to your island.
      </p>
      <p>
        We only deliver locally. Delivery fees depend on where you live and are shown at checkout before you place your order.
      </p>
    </InfoPage>
  );
}
