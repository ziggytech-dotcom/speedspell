import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "600", "700", "800", "900"],
  variable: "--font-nunito",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-visual",
};

export const metadata: Metadata = {
  title: "SpeedSpell — Word Chain Game",
  description: "Type a word that starts with the last letter of the previous word. Beat the 10-second timer. How far can you chain?",
  keywords: ["word game", "word chain", "spelling game", "speed game", "vocabulary"],
  openGraph: {
    title: "SpeedSpell ⚡",
    description: "The word chain game that never stops. 10 seconds. Every word.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "SpeedSpell ⚡",
    description: "The word chain game that never stops. 10 seconds. Every word.",
  },
};

const adsenseId = process.env.NEXT_PUBLIC_ADSENSE_ID;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={nunito.variable}>
      <head>
        <meta name="theme-color" content="#0A0A0F" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.ico" />
        {adsenseId && adsenseId !== "placeholder" && (
          <script
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseId}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body>{children}</body>
    </html>
  );
}
