"use client";

import { useEffect, useState } from "react";

/** Manual light/dark switch; without a choice the page follows prefers-color-scheme. */
export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const set = document.documentElement.dataset.theme;
    setDark(set ? set === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {
      // storage can be unavailable (private mode); the choice then lasts for this page only
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      className="mono inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-[12px] text-text-2 transition-colors duration-150 hover:text-text md:min-h-8"
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
    >
      <span aria-hidden className="block h-3 w-3 rounded-full border border-current [background:linear-gradient(90deg,currentColor_50%,transparent_50%)]" />
      {dark === null ? "Theme" : dark ? "Light" : "Dark"}
    </button>
  );
}
