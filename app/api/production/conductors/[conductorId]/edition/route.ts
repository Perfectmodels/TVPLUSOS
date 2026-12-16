import {withActionFeedback} from "@/lib/server-action-feedback";
import {linkNewEdition} from "@/lib/edition-audience";
import {hasBusinessRole} from "@/lib/types";
import {NextResponse} from "next/server";
import {assignmentError} from "@/lib/sequence-assignments";
import {authorizeProduction} from "@/lib/admin-api";
const fail=(error:string,status=400)=>NextResponse.json({error},{status});
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const steps:Record<string,[string[],string]>={
 submit:[["brouillon","en_construction","modifie"],"a_valider"],
 approve:[["a_valider"],"valide"],returnDraft:[["a_valider","valide"],"modifie"],
 close:[["valide","transfere_antenne"],"clos"],archive:[["clos"],"archive"],restore:[["archive"],"clos"]
};
async function handlePOST(request:Request,{params}:{params:{conductorId:string}}){
 const auth=await authorizeProduction(request,"writing");
 if("response" in auth)return auth.response;
 const {client,userId}=auth,id=params.conductorId;
 const b=await request.json().catch(()=>null);
 if(!uuid.test(id)||!b||typeof b.action!=="string")return fail("Requête invalide");
 const {data:current,error:read}=await client.from("production_conductors").select("show_id,workflow_state,archived_at,updated_at").eq("id",id).maybeSingle();
 if(read||!current)return fail("Édition introuvable",404);
 if(b.action==="trash"||b.action==="recover"){
  const allowed=auth.appRole === "admin" ||
    hasBusinessRole(auth.roleMetiers, "president_directeur_general") ||
    hasBusinessRole(auth.roleMetiers, "directeur_information") ||
    hasBusinessRole(auth.roleMetiers, "redacteur_en_chef") ||
    hasBusinessRole(auth.roleMetiers, "chef_edition");
  if(!allowed)return fail("Suppression réservée aux responsables.",403);
  const deleting=b.action==="trash";
  if(!["brouillon","en_construction","modifie","a_valider","valide","clos"].includes(current.workflow_state)||deleting===Boolean(current.archived_at)||current.updated_at!==b.version)return fail("Statut incompatible ou conducteur modifié. Actualisez la liste.",409);
  const now=new Date().toISOString();
  let change=client.from("production_conductors").update({archived_at:deleting?now:null,updated_at:now}).eq("id",id).eq("updated_at",current.updated_at).eq("workflow_state",current.workflow_state);
  change=deleting?change.is("archived_at",null):change.eq("archived_at",current.archived_at);
  const result=await change.select("id").maybeSingle();
  if(result.error||!result.data)return fail(result.error?.code==="23505"?"Une édition existe déjà à cette date.": "Modification impossible. Actualisez la liste.",409);
  return NextResponse.json({conductor:result.data});
 }
 if(current.archived_at && b.action!=="restore")return fail("Édition archivée",409);
 if(b.action==="copy"){
  if(!current.show_id||typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date)return fail("Date ou émission invalide.");
  if(current.show_id!=="custom"){
   const show=await client.from("tv_show_catalog").select("archived").eq("id",current.show_id).maybeSingle();
   if(show.error)return fail("Catalogue indisponible.",503);
   if(show.data?.archived)return fail("Cette émission est archivée. Réactivez-la dans le catalogue avant de la dupliquer.",409);
  }
  const {data,error}=await client.rpc("copy_tv_edition",{src:id,airdate:b.date,actor:userId});
  if(error?.code==="23505" && current.show_id!=="custom"){
   const {data:existing}=await client.from("production_conductors").select("id, name, air_date, created_at, updated_at, show_id, workflow_state, presenter_name, opening_text, closing_text").eq("show_id",current.show_id).eq("air_date",b.date).is("archived_at",null).maybeSingle();
   if(existing)return NextResponse.json({conductor:existing,existing:true});
  }
  if(error)return fail("Duplication impossible. Vérifiez la date et l’édition existante.",409);
  const audienceReady=await linkNewEdition(client,data);
  return NextResponse.json({conductor:data,audienceReady});
 }
 if(b.version!==current.updated_at)return fail("Édition modifiée. Actualisez avant de continuer.",409);
 if(b.action==="order"){
  if(!Array.isArray(b.ids)||!b.ids.length||b.ids.length>1000||!b.ids.every((x:unknown)=>typeof x==="string"&&uuid.test(x)))return fail("Ordre invalide.");
  const {error}=await client.rpc("order_tv_sequences",{edition:id,ids:b.ids,actor:userId});
  return error?fail("Classement impossible. Actualisez le conducteur.",409):NextResponse.json({ok:true});
 }
 const now=new Date().toISOString();
 const patch:Record<string,unknown>={updated_at:now};
 if(b.action==="header"){
  if(!["brouillon","modifie","en_construction"].includes(current.workflow_state))return fail("En-tête verrouillé.",409);
  if(typeof b.presenter!=="string"||b.presenter.length>200||typeof b.opening!=="string"||b.opening.length>5000||typeof b.closing!=="string"||b.closing.length>5000)return fail("En-tête invalide.");
  Object.assign(patch,{presenter_name:b.presenter.trim(),opening_text:b.opening.trim(),closing_text:b.closing.trim()});
 }else{
  if(!Object.prototype.hasOwnProperty.call(steps,b.action))return fail("Action inconnue.");
  const [from,to]=steps[b.action];
  if(!from.includes(current.workflow_state))return fail("Transition impossible.",409);
  if(to==="a_valider"||to==="valide"){
   const r=await client.from("production_subjects").select("title,subject_type,responsible_member_id,booked_speaker_ids").eq("conductor_id",id).is("archived_at",null).limit(1000);
   if(r.error)return fail("Impossible de vérifier les affectations.",503);
   const invalid=(r.data??[]).find(s=>assignmentError(s.title,s.subject_type,s.responsible_member_id,s.booked_speaker_ids));
   if(invalid)return fail("Complétez les affectations et réservations avant validation : "+invalid.title,409);
  }
  const r=await client.rpc("transition_tv_edition_versioned",{p_edition:id,p_actor:userId,p_expected:current.updated_at,p_action:b.action});
  return r.error||!r.data?fail(r.error?.code==="23514"?r.error.message:"Transition ou sauvegarde de version impossible.",409):NextResponse.json({conductor:r.data});
 }
 const {data,error}=await client.from("production_conductors").update(patch).eq("id",id).eq("updated_at",current.updated_at).eq("workflow_state",current.workflow_state).select("id, name, air_date, created_at, updated_at, show_id, workflow_state, presenter_name, opening_text, closing_text").maybeSingle();
 return error||!data?fail("Modification impossible. Contrôlez le statut et la date d’édition.",409):NextResponse.json({conductor:data});
}

export const POST=withActionFeedback(handlePOST,(b,r)=>r.existing?{kind:"info",title:"Édition déjà existante",description:"Le conducteur existant a été ouvert."}:({copy:"Conducteur dupliqué",trash:"Conducteur placé dans la corbeille",recover:"Conducteur restauré",archive:"Conducteur archivé",restore:"Conducteur restauré",submit:"Conducteur soumis",approve:"Conducteur validé",returnDraft:"Conducteur renvoyé en rédaction",close:"Conducteur clôturé",reorder:"Ordre des séquences enregistré",header:"En-tête enregistré"} as Record<string,string>)[String(b.action)]??"Modification du conducteur enregistrée");
