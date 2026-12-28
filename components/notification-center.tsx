"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { authenticatedRequest } from "@/lib/api-client";
import { supabase } from "@/lib/supabase";
import { useTeamStore } from "@/lib/store";

type Notification = {
  id: string;
  notification_type: string;
  entity_type: string;
  entity_id: string | null;
  title: string;
  message: string;
  created_at: string;
  read_at: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNotification(value: unknown): value is Notification {
  return isRecord(value) && typeof value.id === "string" && typeof value.notification_type === "string" &&
    typeof value.entity_type === "string" && (typeof value.entity_id === "string" || value.entity_id === null) &&
    typeof value.title === "string" && typeof value.message === "string" && typeof value.created_at === "string" &&
    (typeof value.read_at === "string" || value.read_at === null);
}

const destination = (type: string) => {
  if (type === "publication") return "/numerique";
  if (type === "task" || type === "mission" || type === "decision" || type === "conference") return "/redaction";
  if (type === "subject") return "/production/conducteurs";
  if (type === "archive") return "/archives";
  return "/veille";
};

export function NotificationCenter({inline=false}:{inline?:boolean}={}) {
  const appRole = useTeamStore((state) => state.appRole);
  const userId = useTeamStore((state) => state.userId);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!appRole || appRole === "en_attente") return;
    try {
      const payload = await authenticatedRequest("/api/notifications");
      if (!isRecord(payload) || !Array.isArray(payload.notifications) || !payload.notifications.every(isNotification) || typeof payload.unreadCount !== "number") {
        throw new Error("Les notifications reçues sont invalides.");
      }
      setNotifications(payload.notifications as Notification[]);
      setUnreadCount(payload.unreadCount);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les notifications.");
    }
  }, [appRole]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    const channel = client
      .channel(`notifications-${userId}-${inline?"page":"menu"}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "editorial_notifications", filter: `user_id=eq.${userId}` },
        () => void load(),
      )
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [load, userId,inline]);

  const markRead = async (notification: Notification) => {
    if (notification.read_at) return;
    try {
      await authenticatedRequest("/api/notifications", {
        method: "PATCH", body: JSON.stringify({ notificationId: notification.id }),
      });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item));
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Impossible de marquer la notification comme lue.");
    }
  };

  const markAllRead = async () => {
    try {
      await authenticatedRequest("/api/notifications", { method: "PATCH", body: JSON.stringify({ markAllRead: true }) });
      const now = new Date().toISOString();
      setNotifications((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? now })));
      setUnreadCount(0);
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : "Impossible de mettre à jour les notifications.");
    }
  };

  if (!appRole || appRole === "en_attente") return null;

  return (
    <div className={inline?"min-w-0":"relative mb-5"}>
      {!inline&&<button
        type="button"
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => { setOpen((value) => !value); if (!open) void load(); }}
        className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2.5 text-left text-sm text-slate-200 transition hover:bg-white/10"
      >
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3zM9 20q3 3 6 0"/></svg><span className="sr-only">Notifications</span>
        {unreadCount > 0 && <span className="rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold text-white">{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </button>}
      {(open||inline) && <section id={inline?"account-inbox":"notification-panel"} aria-label="Centre de notifications" className={inline?"sheet inbox":"absolute left-0 top-full z-30 mt-2 w-[min(360px,calc(100vw-40px))] overflow-hidden rounded-xl border border-slate-200 bg-white text-navy shadow-2xl"}>
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-bold">{inline?"Centre de notifications · "+unreadCount+" non lues":"Notifications"}</h2>
          {unreadCount > 0 && <button type="button" onClick={() => void markAllRead()} className="text-[11px] font-semibold text-accent hover:underline">Tout marquer comme lu</button>}
        </header>
        {error && <p role="alert" className="bg-red-50 px-4 py-2 text-xs text-red-700">{error}</p>}
        {!notifications.length ? <p className="px-4 py-8 text-center text-sm text-slate-500">Aucune notification.</p> : <ul className="max-h-[min(60vh,480px)] divide-y divide-slate-100 overflow-y-auto">{notifications.map((notification) => <li key={notification.id} className={notification.read_at ? "bg-white" : "bg-blue-50/60"}>
          <Link href={notification.entity_type==="system"&&/^Bilan Web du \d{4}-\d{2}-\d{2}$/.test(notification.title)?"/rapports/web?date="+notification.title.slice(-10):destination(notification.entity_type)} onClick={() => void markRead(notification)} className="block px-4 py-3 hover:bg-slate-50">
            <div className="flex items-start gap-2"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${notification.read_at ? "bg-slate-200" : "bg-accent"}`} /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{notification.title}</span>{notification.message && <span className="mt-1 block text-xs leading-5 text-slate-600">{notification.message}</span>}<time className="mt-1 block text-[10px] text-slate-400">{new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone:"Africa/Libreville" }).format(new Date(notification.created_at))}</time></span></div>
          </Link>
        </li>)}</ul>}
      </section>}
    </div>
  );
}
