"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useState } from "react";

/**
 * Interface language. English text is the key; each language file maps it to that language.
 * Anything not in a dictionary (and everything people type: task names, comments) stays as written.
 *
 * Dictionaries load only when chosen (one small file each), so English users download none of them.
 * The current language is kept in a module variable so plain helpers (dates, "2h ago") can use it,
 * and the app tree is re-mounted on change so every `tr()` call re-runs.
 */
export const LANGS = [
  { code: "en", name: "English", english: "English", locale: "en-IN" },
  { code: "hi", name: "हिन्दी", english: "Hindi", locale: "hi-IN" },
  { code: "pa", name: "ਪੰਜਾਬੀ", english: "Punjabi", locale: "pa-IN" },
  { code: "mr", name: "मराठी", english: "Marathi", locale: "mr-IN" },
  { code: "gu", name: "ગુજરાતી", english: "Gujarati", locale: "gu-IN" },
  { code: "bn", name: "বাংলা", english: "Bengali", locale: "bn-IN" },
  { code: "ta", name: "தமிழ்", english: "Tamil", locale: "ta-IN" },
  { code: "te", name: "తెలుగు", english: "Telugu", locale: "te-IN" },
  { code: "kn", name: "ಕನ್ನಡ", english: "Kannada", locale: "kn-IN" },
  { code: "ml", name: "മലയാളം", english: "Malayalam", locale: "ml-IN" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];

type Dict = Record<string, string>;
const LOADERS: Record<Exclude<Lang, "en">, () => Promise<Dict>> = {
  hi: () => import("./lang/hi").then((m) => m.default),
  pa: () => import("./lang/pa").then((m) => m.default),
  mr: () => import("./lang/mr").then((m) => m.default),
  gu: () => import("./lang/gu").then((m) => m.default),
  bn: () => import("./lang/bn").then((m) => m.default),
  ta: () => import("./lang/ta").then((m) => m.default),
  te: () => import("./lang/te").then((m) => m.default),
  kn: () => import("./lang/kn").then((m) => m.default),
  ml: () => import("./lang/ml").then((m) => m.default),
};
const isLang = (v: unknown): v is Lang => LANGS.some((l) => l.code === v);

const KEY = "workboard-lang";
let current: Lang = "en";
let dict: Dict | null = null;

export const getLang = () => current;
/** Locale for dates and numbers. */
export const loc = () => LANGS.find((l) => l.code === current)?.locale ?? "en-IN";

/** Translate a UI string; `{name}` placeholders are filled from `vars`. */
export function tr(s: string, vars?: Record<string, string | number>): string {
  let out = dict?.[s] ?? s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

async function activate(l: Lang) {
  dict = l === "en" ? null : await LOADERS[l]();
  current = l;
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setState] = useState<Lang>("en");

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* storage blocked: stay in English */
    }
    if (isLang(saved) && saved !== "en") activate(saved).then(() => setState(saved)).catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    activate(l)
      .then(() => {
        setState(l);
        try {
          localStorage.setItem(KEY, l);
        } catch {}
      })
      .catch(() => {});
  }, []);

  return (
    <Ctx.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </Ctx.Provider>
  );
}

export const useLang = () => useContext(Ctx);
