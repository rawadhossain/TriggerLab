import type { Metadata } from "next";
import { Redirect } from "@/components/Redirect";

export const metadata: Metadata = { title: "Moved · TriggerLab", robots: { index: false } };

export default function EnginesMoved() {
  return <Redirect to="/speed/" title="speed and hardware" />;
}
