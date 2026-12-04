import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const serif = Newsreader({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-newsreader", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-plex-mono", display: "swap" });

// og:image needs an absolute URL. Without NEXT_PUBLIC_SITE_URL the build emits no image tags, so
// nothing points at localhost; set it to the deployed address to publish the social image.
const site = process.env.NEXT_PUBLIC_SITE_URL;
const gaId = process.env.NEXT_PUBLIC_GA_ID ?? "G-P1Q71D4GGZ";
const ogTitle = "What changes when a particle-physics trigger computes with fewer bits";
const ogDescription =
  "An open-data study of an LHC anomaly-detection trigger moved into FPGA fixed-point arithmetic. Five implementations agree bit by bit; the circuit was checked on selected vectors, and its latency is a synthesis estimate.";

export const metadata: Metadata = {
  ...(site ? { metadataBase: new URL(site) } : {}),
  title: "TriggerLab",
  description:
    "An anomaly-detection trigger on CMS open data, moved from floating point into FPGA fixed-point arithmetic. Checked bit by bit in software, and in the circuit on selected vectors.",
  openGraph: {
    title: ogTitle,
    description: ogDescription,
    type: "website",
    ...(site ? { images: [{ url: "/og.png", width: 1200, height: 630, alt: "An LHC anomaly trigger in fixed point: collision scores against a threshold" }] } : {}),
  },
  twitter: {
    card: site ? "summary_large_image" : "summary",
    ...(site ? { images: ["/og.png"] } : {}),
    title: ogTitle,
    description: ogDescription,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#121315" },
  ],
};

// Before first paint: apply a stored theme choice, and mark that scripts run, so CSS can pick the
// scripted layout of the showpieces without a switch after hydration.
const themeScript = `document.documentElement.classList.add("js");try{var t=localStorage.getItem("theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Inline and blocking on purpose: next/script queues beforeInteractive code until the runtime loads. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        {children}
        {gaId ? (
          <>
            <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
            <Script id="google-analytics" strategy="afterInteractive">
              {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`}
            </Script>
          </>
        ) : null}
      </body>
    </html>
  );
}
