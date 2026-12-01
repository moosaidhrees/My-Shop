import type { Metadata } from 'next';
import { H2, InfoPage } from '@/components/InfoPage';

export const metadata: Metadata = { title: 'Terms of sale' };

// TEMPLATE: review with someone qualified before launch and adjust to how you actually operate.
export default function TermsPage() {
  return (
    <InfoPage title="Terms of sale">
      <H2>Orders</H2>
      <p>
        Placing an order is a request to buy. An order is confirmed only when we have checked your payment slip and approved it. We may reject an order, for example if the payment cannot be found or an item is no longer available, and we will tell you why.
      </p>
      <H2>Prices and payment</H2>
      <p>
        Prices are in Maldivian Rufiyaa (MVR). Payment is by bank transfer to the account shown at checkout. Orders without a payment slip within the time shown on the Delivery page are cancelled automatically.
      </p>
      <H2>Delivery</H2>
      <p>We deliver locally only. The delivery fee for your island is shown before you place your order. Please make sure your address and phone number are correct.</p>
      <H2>Problems with an order</H2>
      <p>If something is wrong with your order, contact us as soon as you receive it using the details on the Contact page and we will sort it out with you.</p>
    </InfoPage>
  );
}
