/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    // Product photos are compressed once, in the admin's browser, into 400/800/1600px WebP renditions
    // (quality ~0.9). Serve those exactly as stored: letting Next re-encode them would add a second,
    // lossy pass (default quality 75) and use up Vercel's image-optimization quota.
    unoptimized: true,
  },
  async headers() {
    // The Content-Security-Policy (with a per-request nonce) is set in src/middleware.ts.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
        ],
      },
    ];
  },
};

export default nextConfig;
