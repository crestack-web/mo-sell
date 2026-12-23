import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const title = 'MO Sell by Busmo — Sell on WhatsApp & Instagram, keep 92% of every sale';
const description =
  'MO Sell turns your WhatsApp, Instagram and TikTok selling into a hosted store with Paystack checkout and naira payouts. Free to start, no card required — pay 8% commission only when you sell and keep 92% of every sale.';

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: 'https://www.mo-sell.store/welcome' },
  openGraph: {
    title,
    description,
    url: 'https://www.mo-sell.store/welcome',
    siteName: 'MO Sell by Busmo',
    type: 'website',
    locale: 'en_NG',
  },
  twitter: {
    card: 'summary',
    title,
    description,
  },
};

export default function WelcomeLayout({ children }: { children: ReactNode }) {
  return children;
}
