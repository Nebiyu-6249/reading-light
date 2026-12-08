import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

const SITE = 'https://reading-light-ochre.vercel.app';

const title = 'reading-light: show the document being read';
const description =
  'A React component that lights up the words of an uploaded page in reading order while your model works, instead of a spinner.';

// The preview images come from opengraph-image.png and twitter-image.png next to this file.
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title,
  description,
  openGraph: { title, description, url: '/', siteName: 'reading-light', type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
