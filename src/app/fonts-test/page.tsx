import type { Metadata } from 'next';

// Temporary page for choosing a Dhivehi font: it shows the same text in several fonts.
// Fonts other than "Noto Sans Thaana" appear only when installed on the device viewing the page.
export const metadata: Metadata = { title: 'Font test', robots: { index: false, follow: false } };

const SAMPLE = 'ސްޓޭލިއަން ފެރެސް — ކާޓަށް އެޅުއްވާ، އަގު 15.00، ސްޓޮކްގައި ހުރޭ';
const FONTS = ['MV Waheed', 'Noto Sans Thaana', 'MV Boli', 'Faruma', 'A_Faseyha', 'A_Waheed', 'MV Typewriter', 'Mv Elaaf Normal', 'MV Iyyu Normal', 'Segoe UI', 'Arial'];

export default function FontsTestPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold" lang="en" dir="ltr">Dhivehi font test</h1>
      <p className="text-sm text-gray-600" lang="en" dir="ltr">
        Look at each line and tell me the NUMBER of the one you like best. A line that looks like the same font as another means that font is not installed on this device.
      </p>
      {FONTS.map((f, i) => (
        <div key={f} className="card p-4">
          <p className="text-xs text-gray-500" lang="en" dir="ltr">{i + 1}. {f}</p>
          <p dir="rtl" lang="dv" style={{ fontFamily: `'${f}', sans-serif`, fontSize: 24, lineHeight: 1.8 }}>{SAMPLE}</p>
          <p dir="rtl" lang="dv" style={{ fontFamily: `'${f}', sans-serif`, fontSize: 16, lineHeight: 1.8 }}>{SAMPLE}</p>
        </div>
      ))}
    </div>
  );
}
