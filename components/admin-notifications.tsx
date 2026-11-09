"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { authenticatedRequest } from "@/lib/api-client";
import { controlDate } from "@/components/admin-control-center";

type Notification = { id: string; title: string; message: string; entity_type: string; created_at: string; read_at: string | null };
const destination = (type: string) => type === "publication" ? "/numerique" : ["task", "mission", "decision", "conference"].includes(type) ? "/redaction" : type === "subject" ? "/production/conducteurs" : type === "archive" ? "/archives" : "/veille";

export function AdminNotifications() {
  const [rows, setRows] = useState<Notification[]>([]); const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false);
  const [error, setError] = useState(""); const [onlyUnread, setOnlyUnread] = useState(false);
  const load = useCallback(async () => { setLoading(true); setError(""); try { const payload = await authenticatedRequest("/api/notifications") as { notifications: Notification[]; unreadCount: number }; if (!Array.isArray(payload.notifications)) throw new Error("Notifications invalides."); setRows(payload.notifications); setUnread(payload.unreadCount); } catch (cause) { setError(cause instanceof Error ? cause.message : "Notifications indisponibles."); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  const mark = async (id?: string) => { setSaving(true); setError(""); try { await authenticatedRequest("/api/notifications", { method: "PATCH", body: JSON.stringify(id ? { notificationId: id } : { markAllRead: true }) }); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Modification impossible."); } finally { setSaving(false); } };
  const visible = rows.filter((row) => !onlyUnread || !row.read_at);
  return <><PageHeader eyebrow="Vue générale" title="Notifications" description={`${unread} notification(s) non lue(s) dans votre compte.`} actions={<button onClick={() => void load()} disabled={loading} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold">Actualiser</button>} />
    <div className="space-y-5 p-5 lg:p-8"><div className="flex flex-wrap items-center justify-between gap-3"><label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={onlyUnread} onChange={(event) => setOnlyUnread(event.target.checked)} />Non lues uniquement</label><button disabled={saving || !unread} onClick={() => void mark()} className="rounded-xl bg-navy px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Tout marquer comme lu</button></div>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}{loading ? <p role="status">Chargement des notifications…</p> : !visible.length ? <p className="rounded-xl bg-white p-5 text-sm text-slate-500">Aucune notification dans ce périmètre.</p> : <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">{visible.map((row) => <li key={row.id} className={`p-5 ${!row.read_at ? "bg-blue-50/40" : ""}`}><h2 className="font-semibold text-navy">{row.title}</h2><p className="mt-1 text-sm text-slate-600">{row.message}</p><p className="mt-2 text-xs text-slate-500">{controlDate(row.created_at)} · {row.read_at ? "Lue" : "Non lue"}</p><div className="mt-3 flex gap-4"><Link href={destination(row.entity_type)} className="text-sm font-semibold text-blue-700">Ouvrir le module →</Link>{!row.read_at && <button disabled={saving} onClick={() => void mark(row.id)} className="text-sm font-semibold text-slate-600">Marquer comme lue</button>}</div></li>)}</ul>}
    </div></>;
}
