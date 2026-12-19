"use client";
import {ROLES} from "@/lib/roles";
import type {AppRole,RoleKey} from "@/lib/types";
import {PRODUCTION_MODULES,canAccessProductionModule,canControlLive,canManageGuests,canAccessGuestStation,type ProductionModule} from "@/lib/production";
const modules:Record<ProductionModule,string>={newsroom:"Suivi rédaction",overview:"Pilotage",editorial:"Veille",digital:"Digital",archives:"Archives",cms:"CMS",reports:"Rapports",tasks:"Conférences & tâches",writing:"Conducteurs",timeline:"Production",presenter:"Présentation",guests:"Invités"};
export const accessLabels:Record<AppRole,string>={
 pointeur:"Accès métier",rh:"Gestion du personnel",admin:"Administration générale",en_attente:"Accès suspendu ou en attente"
};

function changePrimary(roles:RoleKey[],key:RoleKey):RoleKey[]{
 // A replacement must not silently retain the previous job's privileges.
 return [key,...roles.slice(1).filter(r=>r!==key)];
}
export function AccountPermissions({role,roles,disabled=false,onChange}:{
 role:AppRole;roles:RoleKey[];disabled?:boolean;onChange:(role:AppRole,roles:RoleKey[])=>void
}){
 const active=role!=="en_attente";
 const elevated=role==="admin"||role==="rh";
 const selected=ROLES.filter(r=>roles.slice(1).includes(r.key)).map(r=>r.label);
 const spaces=PRODUCTION_MODULES.filter(m=>canAccessProductionModule(role,roles,m)).map(m=>modules[m]);
 const stations=(["accueil","maquillage","plateau"] as const).filter(s=>canAccessGuestStation(role,roles,s));
 return <fieldset disabled={disabled} className="col-span-full grid min-w-0 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800">
  <label className="grid gap-1 font-bold">Rôle principal
   <select className="w-full rounded-lg border bg-white p-2" value={roles[0]??""} required={active&&role!=="admin"}
    onChange={e=>onChange(role,changePrimary(roles,e.target.value as RoleKey))}>
    <option value="" disabled>Choisir une fonction</option>
    {ROLES.map(r=><option key={r.key} value={r.key}>{r.label}</option>)}
   </select>
  </label>
  {selected.length>0&&<p className="text-xs text-blue-900">Fonctions ajoutées · {selected.join(", ")}</p>}
  {roles.length>0&&<details>
   <summary className="cursor-pointer font-semibold">Fonctions complémentaires · {roles.length-1}</summary>
   <p className="my-2 text-xs">Chaque fonction cochée ajoute ses droits. Changer le rôle principal retire l’ancien rôle.</p>
   <div className="grid max-h-48 gap-2 overflow-auto sm:grid-cols-2">
    {ROLES.filter(r=>r.key!==roles[0]).map(r=><label key={r.key} className="flex items-center gap-2">
     <input type="checkbox" checked={roles.includes(r.key)} onChange={e=>onChange(role,e.target.checked?[...roles,r.key]:roles.filter(k=>k!==r.key))}/>{r.label}
    </label>)}
   </div>
  </details>}
  <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={active} onChange={e=>onChange(e.target.checked?"pointeur":"en_attente",roles)}/> Autoriser la connexion</label>
  {active&&<details key={String(elevated)} open={elevated}>
   <summary className="cursor-pointer font-semibold">Responsabilités administratives facultatives</summary>
   <label className="mt-2 grid gap-1">Droits supplémentaires
    <select className="w-full rounded-lg border bg-white p-2" value={role} onChange={e=>onChange(e.target.value as AppRole,roles)}>
     <option value="pointeur">Droits métier uniquement</option>
     <option value="rh">Gestion du personnel et tableau de bord RH</option>
     <option value="admin">Administration générale et gestion des comptes</option>
    </select>
   </label>
   {elevated&&<p className="mt-2 text-amber-900">{role==="admin"?"Accès à tous les espaces, aux comptes et aux autorisations.":"Accès aux fiches du personnel et au suivi RH."} La suspension retire ces droits. Une réactivation repart des droits métier.</p>}
  </details>}
  <div aria-live="polite" className="rounded-lg bg-slate-50 p-3">
   <strong>{active?"Accès prévus":"Connexion bloquée"}</strong>
   {!active?<p>Les fonctions restent enregistrées. La réactivation rétablit les droits métier uniquement.</p>:<>
    <p>{roles.length||elevated?"Annuaire et pointage inclus.":"Sélectionnez un rôle pour afficher ses droits."} {elevated&&accessLabels[role]}</p>
    <div className="mt-2 flex flex-wrap gap-1">
     {[...spaces,...stations.map(s=>"Scanner "+s),...(canControlLive(role,roles)?["Pilotage du direct"]:[]),...(canManageGuests(role,roles)?["Gestion des invités"]:[])].map(name=><span key={name} className="rounded-lg bg-blue-100 px-2 py-1 text-xs text-blue-950">{name}</span>)}
    </div>
    <small>Les restrictions individuelles peuvent réduire ces accès.</small>
   </>}
  </div>
  {disabled&&<small>Vous ne pouvez pas modifier vos propres autorisations.</small>}
 </fieldset>
}