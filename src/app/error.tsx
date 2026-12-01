'use client';

// Never show internal error details to visitors; Next.js logs them on the server.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="mt-2 text-gray-600">Please try again. If it keeps happening, contact the shop.</p>
      <button className="btn-primary mt-6" onClick={() => reset()}>Try again</button>
    </div>
  );
}
