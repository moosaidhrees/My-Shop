import type { Metadata } from 'next';
import { H2, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Privacy policy' };

// TEMPLATE: review with someone qualified before launch and adjust to how you actually operate.
export default function PrivacyPage() {
  return (
    <InfoPage title="Privacy policy">
      <H2>What we collect</H2>
      <p>
        When you order we collect your name, phone number, email address and delivery address, the items you order, and the bank slip you upload as proof of payment. If you create an account we also store your sign-in details.
      </p>
      <H2>Why we use it</H2>
      <p>To process and deliver your order, check your payment, contact you about your order, and keep records the business needs.</p>
      <H2>Who can see it</H2>
      <p>
        Only our staff, and only what their role needs. Bank slips are stored privately and are never public. We use these service providers to run the shop: Supabase (database and file storage), Vercel (hosting), Cloudflare (bot protection) and an email and messaging provider to send order updates. We do not sell your information.
      </p>
      <H2>How long we keep it</H2>
      <p>
        Bank slips are deleted automatically about 12 months after your order is delivered or cancelled. Order records are kept as long as the business needs them for accounting.
      </p>
      <H2>Cookies</H2>
      <p>
        We use only the cookies the shop needs to work: your language choice, your sign-in session, and a short-lived order-tracking session. Your cart is kept in your own browser. We do not use advertising or tracking cookies.
      </p>
      <H2>Your choices</H2>
      <p>You can ask us for a copy of your data or ask us to delete it. Orders we must keep for accounting will be anonymised instead. Contact us using the details on the Contact page.</p>
    </InfoPage>
  );
}
