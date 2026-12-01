import { headers } from 'next/headers';
import Script from 'next/script';

/**
 * Cloudflare Turnstile widget. Renders nothing when no site key is configured (local development).
 * The widget adds a hidden "cf-turnstile-response" input to the surrounding <form>.
 */
export async function TurnstileField() {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!siteKey) return null;
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" strategy="afterInteractive" nonce={nonce} />
      <div className="cf-turnstile" data-sitekey={siteKey} />
    </>
  );
}
