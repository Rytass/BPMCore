import type { Metadata, Viewport } from 'next';
import './global.scss';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: 'BPM Admin',
  description: 'Internal BPM approval engine administration console',
  icons: {
    icon: [
      { rel: 'icon', url: '/favicon.ico' },
      { rel: 'icon', type: 'image/png', url: '/icon.png' },
    ],
  },
};

export const viewport: Viewport = {
  initialScale: 1,
  width: 'device-width',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="zh-TW">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
