import './globals.css';
import Providers from './providers';
import type { Metadata, Viewport } from 'next';
import { Analytics } from '@vercel/analytics/next';
import GenerationConstructionBar from '@/components/GenerationConstructionBar';
import { CANONICAL_SITE_ORIGIN, PRODUCT_NAME } from '@/lib/siteHosts';

const siteDescription = 'Other people’s thoughts, faithfully recorded.'

export const metadata: Metadata = {
  metadataBase: new URL(CANONICAL_SITE_ORIGIN),
  title: {
    default: PRODUCT_NAME,
    template: `${PRODUCT_NAME} • %s`,
  },
  description: siteDescription,
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/sand-favicon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  openGraph: {
    title: PRODUCT_NAME,
    description: siteDescription,
    url: '/',
    siteName: PRODUCT_NAME,
    type: 'website',
    images: [
      {
        url: '/opengraph/3x/Asset 61@3x-8.png',
        width: 3600,
        height: 1890,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: PRODUCT_NAME,
    description: siteDescription,
    images: ['/opengraph/3x/Asset 61@3x-8.png'],
  },
};

export const viewport: Viewport = {
  width: 600,
  initialScale: 0.65,
  minimumScale: 0.25,
  maximumScale: 5,
  userScalable: true,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const themeBootScript = `
    (function () {
      try {
        var day = { c1: '#FFFFFF', c2: '#000000' };
        var night = { c1: '#050505', c2: '#F4F1E8' };
        var modal = JSON.parse(localStorage.getItem('wvrld-modal-state') || '{}');
        var display = JSON.parse(localStorage.getItem('wvrld-profile-display') || '{}');
        var migrationKey = 'wvrld-night-default-v2';
        if (!localStorage.getItem(migrationKey)) {
          delete modal.nightMode;
          localStorage.setItem('wvrld-modal-state', JSON.stringify(modal));
          localStorage.setItem(migrationKey, '1');
        }
        var isInverted = (display.blackWhite === true || display.grayscale === true)
          ? true
          : (typeof display.invert === 'boolean' ? display.invert : true);
        var isNight = !isInverted;
        var c1 = isNight ? night.c1 : day.c1;
        var c2 = isNight ? night.c2 : day.c2;
        // Off-white page, near-black ink. Windows keep the black fill
        // they set themselves, so this does not repaint them.
        try {
          localStorage.setItem('olde-paper', 'white');
          localStorage.removeItem('olde-paper-black-v3');
          localStorage.removeItem('olde-paper-tile');
        } catch (e) {}
        document.documentElement.dataset.oldePaper = 'white';
        document.documentElement.style.removeProperty('--olde-paper-tile');
        c1 = '#fff';
        c2 = '#1a1a1a';
        isNight = false;
        document.documentElement.style.setProperty('--c1', c1);
        document.documentElement.style.setProperty('--c2', c2);
        document.documentElement.dataset.theme = isNight ? 'dark' : 'light';
        document.documentElement.style.colorScheme = isNight ? 'dark' : 'light';
        document.documentElement.style.backgroundColor = c1;
        var themeMeta = document.querySelector('meta[name="theme-color"]');
        if (!themeMeta) {
          themeMeta = document.createElement('meta');
          themeMeta.setAttribute('name', 'theme-color');
          document.head.appendChild(themeMeta);
        }
        themeMeta.setAttribute('content', c1);
      } catch (e) {}
    })();
  `
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body>
        <GenerationConstructionBar />
        {/* Global SVG clip-path definition for squircle avatar mask */}
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <clipPath id="avatar-clip" clipPathUnits="objectBoundingBox">
              <path d="M 0.5000,0.0000 c 0.3274,0.0000 0.5000,0.0981 0.5000,0.5000 0.0000,0.4019 -0.1726,0.5000 -0.5000,0.5000 C 0.1726,1.0000 0.0000,0.9019 0.0000,0.5000 0.0000,0.0981 0.1726,0.0000 0.5000,0.0000 Z" />
            </clipPath>
          </defs>
        </svg>
        <Providers>
          {children}
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}
