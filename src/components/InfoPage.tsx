import type { ReactNode } from 'react';

/**
 * Shell for the static information pages. The copy on these pages is English and is a
 * starting template: have it reviewed for your business (and translated) before launch.
 */
export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article lang="en" dir="ltr" className="card mx-auto max-w-2xl space-y-4 p-6 leading-relaxed text-gray-800">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      {children}
    </article>
  );
}

export const H2 = ({ children }: { children: ReactNode }) => <h2 className="pt-2 text-lg font-semibold text-gray-900">{children}</h2>;
