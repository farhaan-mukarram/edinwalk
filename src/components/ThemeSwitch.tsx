import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const root = document.documentElement;
const device = window.matchMedia("(prefers-color-scheme: dark)");

// Browsers can block storage. The switch then only lasts for this visit.
const savedTheme = () => {
  try {
    return localStorage.getItem("theme");
  } catch {
    return null;
  }
};
const saveTheme = (theme: string) => {
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Nothing to do
  }
};

/** Follows the device's setting until it's used. index.html sets the first theme, before the page draws. */
export const ThemeSwitch = () => {
  const [dark, setDark] = useState(() => root.classList.contains("dark"));
  useEffect(() => {
    root.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    // Some devices go dark in the evening
    const follow = () => {
      if (!savedTheme()) setDark(device.matches);
    };
    device.addEventListener("change", follow);
    return () => device.removeEventListener("change", follow);
  }, []);
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label="Dark theme"
      aria-pressed={dark}
      title={dark ? "Use the light theme" : "Use the dark theme"}
      onClick={() => {
        saveTheme(dark ? "light" : "dark");
        setDark(!dark);
      }}
      className="grid size-11 place-items-center rounded-lg hover:bg-white/15"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
};
