"use client";

import { useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { withTimeout } from "@/lib/async-timeout";

type Listener = (module: unknown) => void;
const listeners = new Set<Listener>();
let disconnect: (() => void) | null = null;

function subscribe(listener: Listener) {
  listeners.add(listener);
  if (!disconnect && supabase) {
    const client = supabase;
    let disposed = false;
    let connecting = false;
    let channel: ReturnType<typeof client.channel> | null = null;
    const connect = async (token?: string) => {
      if (disposed || channel || connecting) return;
      connecting = true;
      try {
        const accessToken = token ?? (await withTimeout(client.auth.getSession(), 10000, "Temps réel indisponible")).data.session?.access_token;
        if (disposed || !accessToken) return;
        await client.realtime.setAuth(accessToken);
        if (disposed) return;
        channel = client.channel("tvplus:updates", { config: { private: true } })
          .on("broadcast", { event: "changed" }, ({ payload }) => { listeners.forEach((notify) => notify(payload?.module)); })
          .subscribe();
      } catch { /* Socket failures must not block API reads or manual refresh. */ }
      finally { connecting = false; }
    };
    void connect();
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        if (channel) { void client.removeChannel(channel); channel = null; }
      } else if (event === "TOKEN_REFRESHED" && session) {
        void client.realtime.setAuth(session.access_token).catch(() => undefined);
      } else if (event === "SIGNED_IN" && session) {
        void connect(session.access_token);
      }
    });
    disconnect = () => {
      disposed = true;
      data.subscription.unsubscribe();
      if (channel) void client.removeChannel(channel);
    };
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) { disconnect?.(); disconnect = null; }
  };
}

/** Share one private subscription across dashboard widgets. Only module names travel on the socket. */
export function useNewsroomRealtime(onChange: () => void, modules?: readonly string[]) {
  const latestCallback = useRef(onChange);
  useEffect(() => { latestCallback.current = onChange; }, [onChange]);
  const moduleKey = modules?.join(",") ?? "";
  useEffect(() => {
    if (!supabase) return;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const names = moduleKey ? moduleKey.split(",") : [];
    const unsubscribe = subscribe((module) => {
      if (names.length && (typeof module !== "string" || !names.includes(module))) return;
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => latestCallback.current(), 350);
    });
    return () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      unsubscribe();
    };
  }, [moduleKey]);
}
