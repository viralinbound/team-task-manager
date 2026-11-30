"use client";

import { useEffect } from "react";

type CapApp = { addListener: (event: "appUrlOpen", cb: (e: { url: string }) => void) => Promise<{ remove: () => void }> | { remove: () => void } };
type CapWindow = Window & { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { App?: CapApp } } };

/**
 * Inside the Android app: when a sign-in link from email is opened, Android hands it to the app
 * (App Links). This sends the page to that link so the sign-in completes inside the app.
 * Does nothing in a normal browser.
 */
export function AppLinks() {
  useEffect(() => {
    const w = window as CapWindow;
    const app = w.Capacitor?.isNativePlatform?.() ? w.Capacitor.Plugins?.App : undefined;
    if (!app) return;
    let handle: { remove: () => void } | undefined;
    Promise.resolve(
      app.addListener("appUrlOpen", ({ url }) => {
        try {
          const u = new URL(url);
          if (u.host === window.location.host) window.location.href = `${u.pathname}${u.search}${u.hash}`;
        } catch {}
      }),
    ).then((h) => (handle = h));
    return () => handle?.remove();
  }, []);
  return null;
}
