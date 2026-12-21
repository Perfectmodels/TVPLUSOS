"use client";
import {useDashboardViewPermissions} from "@/components/dashboard-role-context";


import {bookingMessage,whatsappNumber} from "@/lib/guest-whatsapp";
import {SequenceDialog} from "./sequence-dialog";
import {GuestScanner} from "./guest-scanner";
import {SpeakerDirectory,type Directory,type Person} from "./speaker-directory";
import {canAccessGuestStation,isGuestStation,type GuestStation} from "@/lib/production";
import {workDay} from "@/lib/newsroom";
import QRCode from "qrcode";
import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PageHeader } from "@/components/page-header";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { authenticatedRequest } from "@/lib/api-client";
import { canManageGuests, GUEST_STAGES, type GuestStage } from "@/lib/production";
import { useNewsroomRealtime } from "@/lib/use-newsroom-realtime";
import { notify } from "@/components/toast-viewport";

type Guest = {
  id: string;
  guest_reference: string;
  name: string;
  email: string;
  phone: string;
  show_name: string;
  air_date: string;
  stage: GuestStage;
  confirmed_at: string | null;
  qr_issued_at: string | null;
  created_at: string;
  invitation_response?:string|null;
  sms_invitation_status?: "not_sent"|"sending"|"accepted"|"rejected"|"unknown";
  sms_invitation_accepted_at?:string|null;
};

type GuestAction = "confirm" | "enroute" | "ready" | "finish";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isGuest(value: unknown): value is Guest {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.guest_reference === "string" &&
    typeof value.name === "string" &&
    typeof value.email === "string" &&
    typeof value.phone === "string" &&
    typeof value.show_name === "string" &&
    typeof value.air_date === "string" &&
    typeof value.stage === "string" &&
    GUEST_STAGES.some((stage) => stage.value === value.stage) &&
    (typeof value.confirmed_at === "string" || value.confirmed_at === null) &&
    (typeof value.qr_issued_at === "string" || value.qr_issued_at === null) &&
    typeof value.created_at === "string"
  );
}

const ACTIONS: Partial<Record<GuestStage, { action: GuestAction; label: string }>> = {
  invite_sent: { action: "confirm", label: "Confirmer la participation" },
  qr_issued: { action: "enroute", label: "Marquer en chemin" },
  makeup_2: { action: "ready", label: "Prêt plateau" },
  on_stage: { action: "finish", label: "Terminer le parcours" },
};

function stageIndex(stage: GuestStage) {
  return GUEST_STAGES.findIndex((entry) => entry.value === stage);
}

export function GuestSupervision() {
  const {appRole,roles:roleMetiers,denied}=useDashboardViewPermissions();
  const canManage = canManageGuests(appRole, roleMetiers);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [date, setDate] = useState(() => workDay());
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [showName, setShowName] = useState("");
  const [guestToArchive, setGuestToArchive] = useState<Guest | null>(null);
  const [qr, setQr] = useState<{ guestName: string; image: string; expiresAt: string } | null>(null);

  const [directory,setDirectory]=useState<Directory|null>(null);
  const [speakerId,speaker]=useState("");
  const [conductorId,edition]=useState("");
  const [station,scan]=useState<GuestStation|null>(null);
  const stations=(["accueil","maquillage","plateau"] as const).filter(s=>canAccessGuestStation(appRole,roleMetiers,s,denied));
  useEffect(()=>{const s=new URLSearchParams(location.search).get("poste");if(isGuestStation(s)&&canAccessGuestStation(appRole,roleMetiers,s,denied))scan(s)},[appRole,roleMetiers,denied]);
  function choose(p?:Person){
    speaker(p?.id??"");setName(p?.name??"");setPhone(p?.phone??"");setEmail(p?.email??"");
    document.getElementById("invitation-tv")?.scrollIntoView({behavior:"smooth",block:"center"});
  }
  function day(d:string){if(!d)return;setBooking(null);setConfirmationLink("");setDate(d);edition("");setShowName("");setGuests([]);setQr(null)}
  const refreshDirectory=useCallback(async()=>{
   try{const result=await authenticatedRequest("/api/production/speakers") as Directory;setDirectory(result)}
   catch{setError("Le répertoire des intervenants est indisponible.")}
  },[]);
  useEffect(()=>{void refreshDirectory()},[refreshDirectory]);
  const loadGuests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await authenticatedRequest(`/api/production/guests?date=${date}`);
      if (!isRecord(payload) || !Array.isArray(payload.guests) || !payload.guests.every(isGuest)) {
        throw new Error("La liste des invités reçue est invalide.");
      }
      setGuests(payload.guests as Guest[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Impossible de charger les invités.");
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void loadGuests();
  }, [loadGuests]);

  const afterScan=useCallback(()=>{void loadGuests();void refreshDirectory()},[loadGuests,refreshDirectory]);
  useNewsroomRealtime(()=>{void loadGuests();void refreshDirectory()},["production_guests"]);

  const createGuest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingId("new");
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest("/api/production/guests", {
        method: "POST",
        body: JSON.stringify({ name, email, phone, showName, airDate: date,speakerId,conductorId }),
      });
      const guest = isRecord(payload) ? payload.guest : null;
      if (!isGuest(guest)) throw new Error("Le serveur n’a pas confirmé l’invitation.");
      setGuests((current) => [...current, guest].sort((a, b) => a.name.localeCompare(b.name, "fr")));
      speaker("");edition("");void refreshDirectory();
      setName("");
      setEmail("");
      setPhone("");
      setShowName("");
      setNotice("Invitation enregistrée. Vérifiez le message avant de poursuivre sur WhatsApp.");
      await prepareBooking(guest);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Impossible d’enregistrer l’invité.");
    } finally {
      setSavingId(null);
    }
  };

  const updateGuest = async (guest: Guest, action: GuestAction) => {
    setSavingId(guest.id);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest(`/api/production/guests/${encodeURIComponent(guest.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      const updated = isRecord(payload) ? payload.guest : null;
      if (!isGuest(updated)) throw new Error("Le serveur n’a pas confirmé le changement d’étape.");
      void refreshDirectory();setGuests((current) => current.map((entry) => (entry.id === guest.id ? updated : entry)));
      setNotice(`${guest.name} · ${GUEST_STAGES.find((stage) => stage.value === updated.stage)?.label}.`);
      notify({ kind: "success", title: "Étape validée", description: `${guest.name} : ${GUEST_STAGES.find((stage) => stage.value === updated.stage)?.label}.` });
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Impossible de faire avancer l’invité.");
    } finally {
      setSavingId(null);
    }
  };

  const [confirmationLink,setConfirmationLink]=useState("");
  async function copyInvitation(guest:Guest){
    if(savingId)return;setSavingId(guest.id);setError(null);setNotice(null);
    try{const r=await authenticatedRequest("/api/production/guests/"+encodeURIComponent(guest.id)+"/invitation",{method:"POST"}) as {path:string};const link=window.location.origin+r.path;setConfirmationLink(link);try{await navigator.clipboard.writeText(link);setNotice("Lien personnel de confirmation copié.")}catch{setNotice("Copiez le lien de confirmation affiché.");}}
    catch(e){setError(e instanceof Error?e.message:"Lien indisponible.")}finally{setSavingId(null)}
  }
  const [booking,setBooking]=useState<{guest:Guest;link:string;number:string;topics:string;presenter:string;arrival:string;location:string;contact:string}|null>(null);
  const preview=booking?bookingMessage(booking.guest,booking.link,booking):"";
  async function prepareBooking(guest:Guest){
    setSavingId(guest.id);setError(null);setConfirmationLink("");
    try{
      const r=await authenticatedRequest("/api/production/guests/"+encodeURIComponent(guest.id)+"/invitation",{method:"POST",feedback:false}) as {path:string;topics:string;presenter:string;show:string};
      setBooking({guest:{...guest,show_name:r.show||guest.show_name},link:window.location.origin+r.path,number:whatsappNumber(guest.phone||""),topics:r.topics||"",presenter:r.presenter||"",arrival:"",location:"",contact:""});
    }catch(e){setError(e instanceof Error?e.message:"Lien indisponible. Réessayez depuis la liste des invités.")}
    finally{setSavingId(null)}
  }

  const issueQr = async (guest: Guest) => {
    setSavingId(guest.id);
    setError(null);
    setNotice(null);
    try {
      const payload = await authenticatedRequest(`/api/production/guests/${encodeURIComponent(guest.id)}/qr`, {
        method: "POST",
      });
      if (
        !isRecord(payload) ||
        typeof payload.token !== "string" ||
        typeof payload.expiresAt !== "string"
      ) {
        throw new Error("Le serveur n’a pas retourné de QR valide.");
      }
      const image = await QRCode.toDataURL(payload.token, {
        width: 280,
        margin: 2,
        errorCorrectionLevel: "M",
      });
      setQr({ guestName: `${guest.name} · ${guest.guest_reference}`, image, expiresAt: payload.expiresAt });
      notify({ kind: "success", title: "QR invité généré", description: `Identifiant ${guest.guest_reference}.` });
      await loadGuests();void refreshDirectory();
    } catch (qrError) {
      setError(qrError instanceof Error ? qrError.message : "Impossible de générer le QR Code.");
    } finally {
      setSavingId(null);
    }
  };

  const archiveGuest = async (guest: Guest) => {
    setSavingId(guest.id);
    setError(null);
    try {
      await authenticatedRequest(`/api/production/guests/${encodeURIComponent(guest.id)}`, {
        method: "DELETE",
      });
      setGuests((current) => current.filter((entry) => entry.id !== guest.id));
      setNotice("L’invitation a été archivée.");
      notify({ kind: "success", title: "Invitation archivée", description: "L’invité a été retiré du parcours actif." });
      setGuestToArchive(null);void refreshDirectory();
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Impossible d’archiver l’invité.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Production · intervenants"
        title="Scanner de poste et supervision plateau"
        description="Suivez les 9 étapes, de la confirmation jusqu’à la fin de diffusion."
        actions={
          <><button type="button" className="aos-chip" onClick={()=>window.dispatchEvent(new CustomEvent("aos:communication",{detail:{}}))}>Alerte plateau</button>
          <label className="text-sm font-semibold text-slate-600">
            <span className="mr-2">Date des invités</span>
            <input
              type="date"
              value={date}
              onChange={(event) => day(event.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
            />
          </label></>
        }
      />
      <div className="space-y-6 p-5 md:p-8">
        <div className="craft stack embedded">
         <div className="stats">
          <article>Émissions du jour<b>{directory?.editions.filter(e=>e.air_date===date).length??"—"}</b></article>
          <article>Invités actifs<b>{guests.filter(g=>g.stage!=="finished").length}</b></article>
          <article>En attente de confirmation<b>{guests.filter(g=>g.stage==="invite_sent").length}</b></article>
          <article>Postes autorisés<b>{stations.length}</b></article>
         </div>
         <div className="split reverse">
          <section className="sheet stack station"><h2>Scanner de poste</h2>
           <div className="row">{stations.map(s=><button className="aos-chip capitalize" key={s} aria-pressed={station===s} onClick={()=>scan(station===s?null:s)}>{s}</button>)}</div>
           {station&&stations.includes(station)?<GuestScanner key={station} station={station} onScanned={afterScan}/>:<div className="scan-ready"><svg width="58" height="58" viewBox="0 0 28 28" aria-hidden="true" className="mx-auto mb-4 text-blue-800" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M2 9V2h7m10 0h7v7m0 10v7h-7M9 26H2v-7M6 6h5v5H6zM17 6h5v5h-5zM6 17h5v5H6zM16 16h3v3h3v4m-6-4v4M2 14h24"/></svg><p>{stations.length?"Choisissez un poste pour ouvrir le lecteur QR.":"Aucun poste de scan autorisé."}</p></div>}
          </section>
          <section className="sheet stack"><h2>Émissions et invités du plateau</h2>
           {directory?.editions.filter(e=>e.air_date===date).map(e=><div key={e.id} className="row"><b>{e.name}</b><a className="tag" href="#tv-progress">Voir le parcours</a></div>)}
           {!guests.length&&<p>{loading?"Chargement…":"Aucun invité à cette date."}</p>}
           {guests.slice(0,8).map(g=><div key={g.id} className="row ruled"><div><b>{g.name}</b><p>{g.show_name}</p></div><span className="tag">{GUEST_STAGES.find(s=>s.value===g.stage)?.label}</span></div>)}
          </section>
         </div>
        </div>
        {directory&&<SpeakerDirectory onSave={p=>{
          setDirectory(old=>old?{...old,people:[...old.people.filter(item=>item.id!==p.id),p].sort((a,b)=>a.name.localeCompare(b.name,"fr"))}:old);
          if(speakerId===p.id){setName(p.name);setPhone(p.phone??"");setEmail(p.email??"")}
        }} data={directory} manage={canManage} select={choose} changeDate={d=>{day(d);document.getElementById("tv-progress")?.scrollIntoView({behavior:"smooth"})}}/>}
        {(error || notice) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {error || notice}
          </div>
        )}

        {booking&&<SequenceDialog busy={false} onDismiss={()=>setBooking(null)}>
          <div className="space-y-4 p-5">
            <h2 id="sequence-dialog-title" className="text-xl font-bold text-navy">Invitation WhatsApp · {booking.guest.name}</h2>
            <label className="block text-sm font-semibold">Numéro WhatsApp avec indicatif
              <input type="tel" className="mt-1 w-full rounded-lg border p-2" placeholder="+241 …" value={booking.number} onChange={e=>setBooking({...booking,number:e.target.value})}/>
            </label>
            <label className="block text-sm font-semibold">Thématiques de l’émission · une par ligne
              <textarea rows={3} className="mt-1 w-full rounded-lg border p-2 font-normal" value={booking.topics} placeholder="Saisissez les sujets à communiquer à l’invité" onChange={e=>setBooking({...booking,topics:e.target.value})}/>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
            {([["presenter","Présentation"],["arrival","Arrivée souhaitée à Libreville"],["location","Lieu et adresse"],["contact","Contact de production"]] as const).map(([key,label])=><label key={key} className="text-sm font-semibold">{label}<input type={key==="arrival"?"time":"text"} maxLength={180} className="mt-1 w-full rounded-lg border p-2 font-normal" value={booking[key]} onChange={e=>setBooking({...booking,[key]:e.target.value})}/></label>)}
            </div>
            <p className="text-xs text-slate-600">Vérifiez les thèmes proposés. Ces précisions concernent uniquement ce message.</p>
            <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm text-navy">{preview}</p>
            <p className="text-sm">Vérifiez le destinataire puis appuyez sur Envoyer dans WhatsApp.</p>
            <div className="flex flex-wrap justify-end gap-3"><button onClick={()=>setBooking(null)}>Fermer</button>
            {!booking.topics.trim()?<span className="text-red-700">Précisez au moins une thématique.</span>:whatsappNumber(booking.number)?<a target="_blank" rel="noopener noreferrer" className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white" href={"https://wa.me/"+whatsappNumber(booking.number)+"?text="+encodeURIComponent(preview)}>Ouvrir WhatsApp</a>:<span className="text-sm text-red-700">Renseignez un numéro valide.</span>}</div>
          </div>
        </SequenceDialog>}
        {confirmationLink&&<div className="flex flex-wrap gap-2 rounded-xl border bg-white p-3"><input aria-label="Lien de confirmation" readOnly value={confirmationLink} className="min-w-0 flex-1 rounded-lg border p-2"/><button type="button" onClick={()=>setConfirmationLink("")}>Masquer</button></div>}
        {canManage && (
          <section id="invitation-tv" className="rounded-card border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-lg font-bold text-navy">Enregistrer une invitation</h2>
              <p className="mt-1 text-sm text-slate-500">
                Préparez le message WhatsApp. L’invité confirme sa présence et récupère son QR code depuis son lien personnel.
              </p>
            </div>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
             <label>Édition du {date} <select className="max-w-full rounded-lg border p-2" value={conductorId} onChange={e=>{edition(e.target.value);setShowName(directory?.editions.find(x=>x.id===e.target.value)?.name??"")}}><option value="">Saisie libre</option>{directory?.editions.filter(x=>x.air_date===date).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
             {speakerId&&<button className="aos-chip" onClick={()=>choose()}>Changer de fiche</button>}
            </div>
            <form onSubmit={createGuest} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              <label className="space-y-1 text-sm font-medium text-slate-700">
                Nom
                <input required maxLength={120} readOnly={!!speakerId} value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                E-mail · facultatif
                <input type="email" maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                WhatsApp
                <input maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <label className="space-y-1 text-sm font-medium text-slate-700">
                Émission
                <input maxLength={120} readOnly={!!conductorId} value={showName} onChange={(event) => setShowName(event.target.value)} placeholder="Journal de 19 h 30" className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-normal" />
              </label>
              <button
                type="submit"
                disabled={savingId === "new"}
                className="self-end rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
              >
                {savingId === "new" ? "Enregistrement…" : "Préparer sur WhatsApp"}
              </button>
            </form>
          </section>
        )}

        <section id="tv-progress" className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-bold text-navy">Invités et progression · {date}</h2>
              <p className="mt-1 text-xs text-slate-500">
                Invitation · confirmation · QR · trajet · accueil · maquillage ×2 · plateau · terminé
              </p>
            </div>
            <button type="button" onClick={() => {void loadGuests();void refreshDirectory()}} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-navy hover:bg-slate-50">
              Actualiser
            </button>
          </div>
          {loading ? (
            <p className="p-8 text-center text-sm text-slate-500">Chargement du parcours invité…</p>
          ) : guests.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">Aucune invitation pour cette date.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {guests.map((guest) => {
                const currentIndex = stageIndex(guest.stage);
                const nextAction = ACTIONS[guest.stage];
                return (
                  <li key={guest.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-bold text-navy">{guest.name}</div>
                        <div className="mt-1 text-xs font-semibold tracking-wide text-blue-700">{guest.guest_reference}</div>
                        <div className="mt-1 text-xs text-slate-500">
                          {guest.email}{guest.phone ? ` · ${guest.phone}` : ""}
                          {guest.show_name ? ` · ${guest.show_name}` : ""}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
                          {GUEST_STAGES[currentIndex]?.label}
                        </span>
                        {guest.sms_invitation_status&&guest.sms_invitation_status!=="not_sent"&&<span className="text-xs text-slate-600">{({sending:"SMS en cours / à vérifier",accepted:"SMS accepté",rejected:"SMS refusé",unknown:"SMS à vérifier"})[guest.sms_invitation_status]}</span>}
                        {guest.invitation_response==="declined"&&<span className="text-xs font-semibold text-red-700">Indisponible (réponse de l’invité)</span>}
                        {canManage&&guest.stage==="invite_sent"&&guest.invitation_response!=="declined"&&<button type="button" className="aos-chip" disabled={!!savingId} onClick={()=>void copyInvitation(guest)}>Copier le lien d’invitation</button>}
                        {canManage&&guest.stage==="invite_sent"&&guest.invitation_response!=="declined"&&<button type="button" className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white" disabled={!!savingId} onClick={()=>void prepareBooking(guest)}>Inviter sur WhatsApp</button>}
                        {canManage && guest.stage === "confirmed" && (
                          <button
                            type="button"
                            disabled={savingId === guest.id}
                            onClick={() => void issueQr(guest)}
                            className="rounded-lg bg-navy px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            Générer QR
                          </button>
                        )}
                        {canManage && nextAction && (
                          <button
                            type="button"
                            disabled={savingId === guest.id}
                            onClick={() => void updateGuest(guest, nextAction.action)}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-navy disabled:opacity-50"
                          >
                            {savingId === guest.id ? "Mise à jour…" : nextAction.label}
                          </button>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            disabled={savingId === guest.id}
                            onClick={() => { setError(null); setGuestToArchive(guest); }}
                            aria-label={`Archiver l’invitation de ${guest.name}`}
                            className="rounded-lg px-2 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Archiver
                          </button>
                        )}
                      </div>
                    </div>
                    <ol
                      aria-label={`Progression de ${guest.name}`}
                      className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-9"
                    >
                      {GUEST_STAGES.slice(1).map((stage, index) => {
                        const done = index + 1 <= currentIndex;
                        return (
                          <li
                            key={stage.value}
                            className={`rounded-lg px-2 py-2 text-center text-xs font-semibold ${
                              done ? "bg-emerald-50 text-emerald-800" : "bg-slate-50 text-slate-400"
                            }`}
                          >
                            {done ? "✓ " : ""}{stage.label}
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={!!guestToArchive}
        title="Archiver cette invitation ?"
        description={guestToArchive ? `L’invitation de ${guestToArchive.name} sera retirée du parcours actif; son historique sera conservé.` : "L’historique sera conservé."}
        confirmLabel="Archiver l’invitation"
        pending={!!guestToArchive && savingId === guestToArchive.id}
        error={error}
        onCancel={() => setGuestToArchive(null)}
        onConfirm={() => { if (guestToArchive) void archiveGuest(guestToArchive); }}
      />

      {qr && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`QR Code de ${qr.guestName}`}
          className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black text-navy">QR Code · {qr.guestName}</h2>
            <p className="mt-1 text-sm text-slate-500">À présenter aux postes de contrôle</p>
            <Image
              src={qr.image}
              alt={`QR Code individuel de ${qr.guestName}`}
              width={256}
              height={256}
              unoptimized
              className="mx-auto my-5 h-64 w-64"
            />
            <p className="text-xs text-slate-500">
              Expire le {new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(qr.expiresAt))}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <a
                href={qr.image}
                download={`tvplus-invite-${qr.guestName.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-navy"
              >
                Télécharger
              </a>
              <button type="button" onClick={() => setQr(null)} className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white">
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
