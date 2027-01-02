"use client";

import { useTheme } from "next-themes";

/** Names the theme it switches to. */
export function ThemeSwitch({ className = "" }: { className?: string }) {
  const { setTheme, resolvedTheme } = useTheme();

  return (
    <button
      type="button"
      className={`inline-flex min-h-11 items-center font-mono text-[13px] tracking-[-0.04em] text-quiet decoration-hover decoration-2 underline-offset-[5px] hover:underline ${className}`}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      {/* The server doesn't know the theme, so CSS picks the word. */}
      <span className="dark:hidden">Dark</span>
      <span className="hidden dark:inline">Light</span>
      <span className="sr-only">&nbsp;theme</span>
    </button>
  );
}
