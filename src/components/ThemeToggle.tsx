"use client";
import { useEffect, useState } from "react";

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  const toggle = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("tm-theme", next ? "dark" : "light");
    } catch {
      /* Speicher nicht verfügbar */
    }
  };
  return (
    <button onClick={toggle} className="btn-ghost px-2.5" aria-label={dark ? "Helles Design" : "Dunkles Design"} title={dark ? "Helles Design" : "Dunkles Design"}>
      {dark ? "☀️" : "🌙"}
    </button>
  );
}
