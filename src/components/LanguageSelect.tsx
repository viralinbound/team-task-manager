"use client";

import { Languages } from "lucide-react";
import { LANGS, useLang, type Lang } from "@/lib/i18n";

/** Compact language picker (sign-in page). Settings has the full one. */
export function LanguageSelect({ className = "" }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <label className={`inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface/90 px-2.5 text-sm text-ink-soft shadow-sm backdrop-blur ${className}`}>
      <Languages size={16} strokeWidth={1.75} aria-hidden />
      <span className="sr-only">Language</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="bg-transparent pr-1 font-medium text-ink outline-none">
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}
