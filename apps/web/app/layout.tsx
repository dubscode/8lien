import '@/assets/globals.css';

import { Inter, Press_Start_2P } from 'next/font/google';

import { Analytics } from '@vercel/analytics/react';
import type { Metadata } from 'next';
import { ThemeProvider } from '@/components/theme-provider';

const inter = Inter({ subsets: ['latin'] });
const pressStart2P = Press_Start_2P({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-press-start-2p'
});

export const metadata: Metadata = {
  title: '8lien',
  description:
    'Two games on one dark station: 8lien in 3D, a first-person pixel shooter with saved runs, and the original 8-bit maze. Play as Ripley, Hicks, Bishop or the Alien and reach the airlock.'
};

export default function RootLayout({
  children
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang='en' suppressHydrationWarning>
      <body
        className={`${inter.className} ${pressStart2P.variable} flex flex-col bg-black text-white`}
      >
        <ThemeProvider
          attribute='class'
          defaultTheme='system'
          enableSystem
          disableTransitionOnChange
        >
          <main className='flex grow'>{children}</main>
          <Analytics />
        </ThemeProvider>
      </body>
    </html>
  );
}
