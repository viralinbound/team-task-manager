"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useState } from "react";
import { HI } from "./hi";

/**
 * Interface language. English text is the key; `HI` maps it to Hindi. Anything not in the
 * dictionary (and everything people type: task names, comments) stays as written.
 *
 * The current language is also kept in a module variable so plain helpers (dates, "2h ago")
 * can use it, and the app tree is re-mounted on change so every `tr()` call re-runs.
 */
export type Lang = "en" | "hi";
const KEY = "workboard-lang";
let current: Lang = "en";

export const getLang = () => current;
/** Locale for dates and numbers. */
export const loc = () => (current === "hi" ? "hi-IN" : "en-IN");

/** Translate a UI string; `{name}` placeholders are filled from `vars`. */
export function tr(s: string, vars?: Record<string, string | number>): string {
  let out = current === "hi" ? (HI[s] ?? s) : s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "en", setLang: () => {} });

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setState] = useState<Lang>("en");

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "hi") {
        current = "hi";
        setState("hi");
      }
    } catch {
      /* storage blocked: stay in English */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    current = l;
    setState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {}
  }, []);

  return (
    <Ctx.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </Ctx.Provider>
  );
}

export const useLang = () => useContext(Ctx);
