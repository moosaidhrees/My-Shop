import type { Metadata } from 'next';
import { createClient } from '@/lib/supabase/server';
import { InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Contact' };
export const revalidate = 300;

export default async function ContactPage() {
  const supabase = await createClient();
  const { data: s } = await supabase.from('shop_settings').select('shop_name, contact_phone, contact_email').eq('id', 1).maybeSingle();
  return (
    <InfoPage title="Contact us">
      <p>Questions about an order? Have your order number ready and get in touch.</p>
      <dl className="space-y-2">
        {s?.contact_phone && (
          <div>
            <dt className="font-medium">Phone</dt>
            <dd>
              <a className="text-brand-700 underline" href={`tel:${s.contact_phone}`}>
                {s.contact_phone}
              </a>
            </dd>
          </div>
        )}
        {s?.contact_email && (
          <div>
            <dt className="font-medium">Email</dt>
            <dd>
              <a className="text-brand-700 underline" href={`mailto:${s.contact_email}`}>
                {s.contact_email}
              </a>
            </dd>
          </div>
        )}
        {!s?.contact_phone && !s?.contact_email && <p>Contact details will be added soon.</p>}
      </dl>
    </InfoPage>
  );
}
