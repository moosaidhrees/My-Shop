import { getT } from '@/i18n';
import { createClient } from '@/lib/supabase/server';
import { TurnstileField } from '@/components/TurnstileField';
import { CheckoutForm } from './CheckoutForm';
import type { DeliveryZone, ShopSettings } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  const { t } = await getT();
  const supabase = await createClient();
  const [{ data: zones }, { data: settings }, auth] = await Promise.all([
    supabase.from('delivery_zones').select('*').eq('active', true).order('atoll').order('island'),
    supabase.from('shop_settings').select('*').eq('id', 1).single(),
    supabase.auth.getUser(),
  ]);

  let profile: { full_name: string; phone: string } | null = null;
  if (auth.data.user) {
    const { data } = await supabase.from('customer_profiles').select('full_name, phone').eq('user_id', auth.data.user.id).maybeSingle();
    profile = data;
  }

  const labels = {
    checkout_title: t('checkout_title'),
    name: t('name'),
    phone: t('phone'),
    email: t('email'),
    zone: t('zone'),
    zone_choose: t('zone_choose'),
    address: t('address'),
    notes: t('notes'),
    place_order: t('place_order'),
    subtotal: t('subtotal'),
    delivery_fee: t('delivery_fee'),
    gst: t('gst'),
    gst_included: t('gst_included'),
    total: t('total'),
    cart_empty: t('cart_empty'),
    err_generic: t('err_generic'),
    err_stock: t('err_stock'),
    err_rate: t('err_rate'),
    err_open_orders: t('err_open_orders'),
    err_captcha: t('err_captcha'),
    err_invalid: t('err_invalid'),
    uploading: t('uploading'),
  };

  return (
    <CheckoutForm
      zones={(zones ?? []) as DeliveryZone[]}
      settings={settings as ShopSettings}
      defaults={{ name: profile?.full_name ?? '', phone: profile?.phone ?? '', email: auth.data.user?.email ?? '' }}
      labels={labels}
      turnstile={<TurnstileField />}
    />
  );
}
