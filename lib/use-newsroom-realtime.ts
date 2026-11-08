"use client";

import { useEffect } from "react";
import { supabase } from "@/lib/supabase";

/** Private invalidation channel: only module names travel over the socket.
 * Read the actual records through existing role-checked APIs.
 */
export function useNewsroomRealtime(onChange: () => void, modules?: readonly string[]) {
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let disposed = false;
    let channel: ReturnType<typeof client.channel> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const refresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => { if (!disposed) onChange(); }, 350);
    };

    const connect = async () => {
      const { data } = await client.auth.getSession();
      if (disposed || !data.session) return;
      client.realtime.setAuth(data.session.access_token);
      channel = client.channel("tvplus:updates", { config: { private: true } })
        .on("broadcast", { event: "changed" }, ({ payload }) => {
          if (!modules?.length || (typeof payload?.module === "string" && modules.includes(payload.module))) refresh();
        })
        .subscribe();
    };

    void connect();
    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        if (channel) { void client.removeChannel(channel); channel = null; }
      } else if (event === "TOKEN_REFRESHED" && session) {
        client.realtime.setAuth(session.access_token);
      } else if (event === "SIGNED_IN" && session && !channel) {
        void connect();
      }
    });

    return () => {
      disposed = true;
      if (refreshTimer) clearTimeout(refreshTimer);
      authListener.subscription.unsubscribe();
      if (channel) void client.removeChannel(channel);
    };
  }, [onChange, modules]);
}
