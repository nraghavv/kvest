"use client";


import { useEffect, useState } from "react";

export type ThemeId = "nta" | "kvest" | "emerald" | "dusk";

export const THEMES: { id: ThemeId; name: string; blurb: string; swatch: [string, string, string]; meta: string }[] = [
  { id: "kvest", name: "Kvest Night", blurb: "Deep navy with Kvest red", swatch: ["#05081a", "#0f1634", "#ce172c"], meta: "#05081a" },
  { id: "nta", name: "NTA Light", blurb: "Bright and clean, like the real NTA exam screen", swatch: ["#f3f5f9", "#091953", "#2f6fb5"], meta: "#f3f5f9" },
  { id: "emerald", name: "Emerald Storm", blurb: "Dark green, glowing mint and drifting smoke", swatch: ["#06100e", "#123d31", "#5ee0a8"], meta: "#06100e" },
  { id: "dusk", name: "Crimson Dusk", blurb: "Sunset skyline in crimson and gold", swatch: ["#0f0b0a", "#4a1a10", "#f2b04a"], meta: "#0f0b0a" },
];

import { DEFAULT_THEME, THEME_KEY as KEY } from "./theme-boot";
export { DEFAULT_THEME };
const EVENT = "kvest-theme";

const isTheme = (v: unknown): v is ThemeId => THEMES.some((t) => t.id === v);

export function getTheme(): ThemeId {
  if (typeof document === "undefined") return DEFAULT_THEME;
  const t = document.documentElement.dataset.theme;
  return isTheme(t) ? t : DEFAULT_THEME;
}

export function setTheme(id: ThemeId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {}
  document.documentElement.dataset.theme = id;
  const meta = THEMES.find((t) => t.id === id)?.meta;
  if (meta) document.querySelector("meta[name=theme-color]")?.setAttribute("content", meta);
  window.dispatchEvent(new Event(EVENT));
}

export function useTheme(): [ThemeId, (id: ThemeId) => void] {
  const [theme, set] = useState<ThemeId>(DEFAULT_THEME);
  useEffect(() => {
    const sync = () => set(getTheme());
    sync();
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, []);
  return [theme, setTheme];
}

/** Resolved CSS colour variables, for libraries (charts) that need real colour values. */
export function useCssColors<T extends Record<string, string>>(vars: T): Record<keyof T, string> {
  const [theme] = useTheme();
  const read = () => {
    const out = {} as Record<keyof T, string>;
    const cs = typeof document !== "undefined" ? getComputedStyle(document.documentElement) : null;
    for (const k in vars) out[k] = (cs?.getPropertyValue(vars[k]).trim() || "") as string;
    return out;
  };
  const [colors, setColors] = useState(read);
  useEffect(() => {
    setColors(read());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
  return colors;
}
