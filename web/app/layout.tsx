import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import "./globals.css";
import { MotionProvider } from "@/components/Motion";

const serif = Newsreader({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-newsreader", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-plex-mono", display: "swap" });

// og:image needs an absolute URL; set NEXT_PUBLIC_SITE_URL to the deployed address (TODO_SITE_URL).
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: "TriggerLab",
  description:
    "An anomaly-detection trigger on CMS open data, moved from floating point into FPGA fixed-point arithmetic and checked bit by bit.",
  openGraph: {
    title: "What changes when a particle-physics trigger computes with fewer bits",
    description:
      "An open-data study of an LHC anomaly-detection trigger moved into FPGA fixed-point arithmetic, with every implementation checked bit by bit and the hardware latency estimated.",
    type: "website",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "An LHC anomaly trigger in fixed point: collision scores against a threshold" }],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/og.png"],
    title: "What changes when a particle-physics trigger computes with fewer bits",
    description:
      "An open-data study of an LHC anomaly-detection trigger moved into FPGA fixed-point arithmetic, with every implementation checked bit by bit and the hardware latency estimated.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#121315" },
  ],
};

// Applies a stored theme choice before first paint, so the page does not flash.
const themeScript = `try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <body>
        <Script id="theme-init" strategy="beforeInteractive">
          {themeScript}
        </Script>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
