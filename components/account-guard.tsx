"use client";
import {useEffect,useState,type ReactNode} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {supabase} from "@/lib/supabase";
export function AccountGuard({children}:{children:ReactNode}){
 const [state,setState]=useState("loading"),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
 let active=true;
 async function check(){
 try{const r=await authenticatedRequest("/api/account/security") as {change:boolean};if(active)setState(r.change?"change":"ok")}
 catch(e){if(!active)return;const msg=e instanceof Error?e.message:"Accès indisponible";
 if(msg.includes("Session révoquée")){await supabase?.auth.signOut({scope:"local"});location.replace("/login");return}
 setError(msg);setState("error")}
 }
 void check();const timer=setInterval(check,30000);window.addEventListener("focus",check);
 return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",check)}
 },[]);
 if(state==="ok")return <>{children}</>;
 if(state==="loading")return <p className="p-6">Vérification des accès…</p>;
 return <main className="mx-auto my-12 max-w-md space-y-4 rounded-xl bg-white p-6 text-slate-900">
 {state==="change"&&<form className="grid gap-4" onSubmit={async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget);if(f.get("password")!==f.get("confirm"))return setError("Les mots de passe diffèrent.");
 setBusy(true);try{await authenticatedRequest("/api/account/security",{method:"POST",body:JSON.stringify({password:f.get("password")})});location.reload()}catch(err){setError(err instanceof Error?err.message:"Modification impossible.")}finally{setBusy(false)}
 }}><h1 className="text-xl font-bold">Choisissez votre mot de passe personnel</h1>
 <label>Nouveau mot de passe (12 caractères minimum)<input className="w-full rounded border p-3" type="password" name="password" required minLength={12} autoComplete="new-password"/></label>
 <label>Confirmation<input className="w-full rounded border p-3" type="password" name="confirm" required autoComplete="new-password"/></label>
 <button disabled={busy} className="rounded bg-blue-800 p-3 text-white">Enregistrer</button></form>}
 {error&&<p role="alert">{error}</p>}<button onClick={()=>location.reload()}>Actualiser</button>
 <button className="ml-4" onClick={async()=>{await supabase?.auth.signOut({scope:"local"});location.replace("/login")}}>Se déconnecter</button></main>
}
