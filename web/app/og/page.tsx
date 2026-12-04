import type { Metadata } from "next";
import { HeroFrame } from "@/components/HeroStream";

export const metadata: Metadata = { title: "Social image · TriggerLab", robots: { index: false } };

/** 1200 x 630 layout captured by scripts/og.mjs into public/og.png. Not linked from the site. */
export default function OgImage() {
  return (
    <main className="grid h-[630px] w-[1200px] grid-cols-[520px_1fr] items-center gap-10 bg-bg px-16">
      <div>
        <p className="h1 !text-[60px] !leading-[64px]">An LHC anomaly trigger in fixed point</p>
        <p className="dek mt-4">Which keep-or-drop decisions change in FPGA arithmetic, and what the circuit would cost.</p>
        <p className="mt-8 text-[18px] leading-7 text-text-2">TriggerLab · an independent study on CMS 2016 Open Data</p>
      </div>
      <HeroFrame />
    </main>
  );
}
