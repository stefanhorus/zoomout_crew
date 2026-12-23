"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { withBasePath } from "@/lib/base-path";

// Jocul ca aplicație pe telefon: pictogramă pe ecranul principal, tot ecranul, merge și fără internet (public/game-sw.js).
// Pe Android browserul are fereastra lui de instalare; pe iPhone se pune din butonul Share, așa că arătăm pașii.

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
}
let waiting: InstallEvent | null = null; // vine o singură dată, poate chiar înainte să pornească jocul
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    waiting = event as InstallEvent;
    listeners.forEach((run) => run());
  });
}

const never = () => () => {};
const isStandalone = () => window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches || (navigator as { standalone?: boolean }).standalone === true;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function useInstall() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const standalone = useSyncExternalStore(never, isStandalone, () => false);
  const apple = useSyncExternalStore(never, isApple, () => false);

  useEffect(() => {
    const sync = () => setEvent(waiting);
    sync();
    listeners.add(sync);
    return () => void listeners.delete(sync);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || window.location.hostname === "localhost") return;
    let gone = false;
    navigator.serviceWorker
      .register(withBasePath("/game-sw.js"), { scope: withBasePath("/game") })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        // ce s-a încărcat deja la prima vizită, înainte să existe service worker-ul
        window.setTimeout(() => {
          if (gone) return;
          const urls = performance.getEntriesByType("resource").map((entry) => entry.name);
          registration.active?.postMessage({ keep: [window.location.pathname, ...urls] });
        }, 4000);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, []);

  const ask = useCallback(() => {
    void waiting?.prompt();
    waiting = null;
    setEvent(null);
  }, []);
  return { standalone, possible: !standalone && (apple || Boolean(event)), prompt: event ? ask : null };
}
