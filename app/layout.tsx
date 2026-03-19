import type { Metadata } from "next";
import "./globals.css";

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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <meta name="theme-color" content="#0A0A0A" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body>{children}</body>
    </html>
  );
}
