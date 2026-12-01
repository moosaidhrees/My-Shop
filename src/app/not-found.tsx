import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl font-bold">404</h1>
      <p className="mt-2 text-gray-600">We could not find that page.</p>
      <Link href="/" className="btn-primary mt-6 inline-flex">Home</Link>
    </div>
  );
}
