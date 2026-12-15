"use client";
import {useEffect,useState,type FormEvent} from "react";
import {authAction,supabase} from "@/lib/supabase";
import Link from "next/link";

export function AccountAccess({requestLink=false}:{requestLink?:boolean}){
 const [step,setStep]=useState<"check"|"request"|"sent"|"change"|"done"|"expired">(requestLink?"request":"check");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [account,setAccount]=useState("");
 useEffect(()=>{
  if(requestLink)return;
  const client=supabase;
  if(!client||!authAction||authAction==="error"){
   window.history.replaceState(window.history.state,"","/auth/callback");
   setStep("expired");return;
  }
  let active=true;
  async function finish(){
   if(!client)return;
   const {data:session,error:initError}=await client.auth.getSession();
   if(!active)return;
   window.history.replaceState(window.history.state,"","/auth/callback");
   if(initError||!session.session){setStep("expired");return;}
   const {data,error}=await client.auth.getUser();
   if(!active)return;
   if(error||!data.user){setStep("expired");return;}
   if(authAction==="recovery"||authAction==="invite"){
    setAccount(data.user.id);setStep("change");return;
   }
   window.location.replace("/dashboard");
  }
  void finish().catch(()=>{if(active)setStep("expired")});
  return ()=>{active=false};
 },[requestLink]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;
  const f=new FormData(e.currentTarget);
  setBusy(true);setError("");
  try{
   if(!supabase)throw Error();
   if(step==="request"){
    const {error}=await supabase.auth.resetPasswordForEmail(String(f.get("email")).trim(),{redirectTo:"https://v2.tvplusaos.com/auth/callback"});
    if(error)throw error;
    setStep("sent");
   }else if(step==="change"){
    const password=String(f.get("password"));
    if(password!==f.get("confirm")){setError("Les mots de passe ne correspondent pas.");return;}
    const {data}=await supabase.auth.getUser();
    if(!account||data.user?.id!==account){setStep("expired");return;}
    const {error}=await supabase.auth.updateUser({password});
    if(error){setError("Choisissez un nouveau mot de passe différent, conforme aux exigences de sécurité.");return;}
    setStep("done");
   }
  }catch{setError("La demande n’a pas abouti. Réessayez dans quelques instants.");}
  finally{setBusy(false)}
 }
 const title={check:"Vérification du lien…",request:"Mot de passe oublié",sent:"Consultez votre messagerie",change:"Choisissez votre mot de passe",done:"Mot de passe enregistré",expired:"Lien invalide ou expiré"}[step];
 const field="mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3 text-slate-900";
 return <section className="grid min-h-screen place-items-center bg-[#081932] p-5 text-slate-900">
  <div className="w-full max-w-md space-y-5 rounded-3xl border-t-4 border-cyan-400 bg-white p-7 shadow-xl">
   <strong className="text-sm text-blue-800">TV+ Afrique · AOS</strong>
   <h1 className="text-3xl font-bold" role="status">{title}</h1>
   {(step==="request"||step==="change")&&<form onSubmit={submit} className="grid gap-4">
   {step==="request"?<label>Adresse e-mail professionnelle<input className={field} type="email" name="email" autoComplete="email" required/></label>:<>
    <label>Nouveau mot de passe<input className={field} type="password" name="password" autoComplete="new-password" required/></label>
    <label>Confirmer le mot de passe<input className={field} type="password" name="confirm" autoComplete="new-password" required/></label></>}
    <button className="rounded-xl bg-blue-700 p-3 font-semibold text-white disabled:opacity-60" disabled={busy}>{busy?"Veuillez patienter…":step==="request"?"Recevoir un lien":"Enregistrer mon mot de passe"}</button>
   </form>}
   {error&&<p role="alert" className="text-red-800">{error}</p>}
   {step==="sent"&&<p>Si cette adresse correspond à un compte, vous recevrez un lien personnel. Vérifiez également vos courriers indésirables.</p>}
   {step==="expired"&&<p>Utilisez le dernier lien reçu ou demandez une nouvelle invitation à votre administrateur.</p>}
   {step==="done"?<a className="block text-blue-800 underline" href="/dashboard">Ouvrir mon espace</a>:<Link className="block text-blue-800 underline" href="/login">Retour à la connexion</Link>}
  </div>
 </section>
}
