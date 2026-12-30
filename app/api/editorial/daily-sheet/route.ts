import {NextResponse} from 'next/server';
import {authorizeUser,type AdminContext} from '@/lib/admin-api';
import {validDate} from '@/lib/web-planning';
import {editorialRoles,cleanDailyRows,unresolvedRows} from '@/lib/editorial-daily';
export const dynamic='force-dynamic';
const result=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error:string,status=400)=>result({error},status);
const rights=(a:AdminContext)=>({
 edit:a.appRole==='admin'||(!a.deniedModules.includes('newsroom')&&a.roleMetiers.some(r=>['directeur_information','redacteur_en_chef','chef_edition'].includes(r))),
 validate:a.appRole==='admin'||(!a.deniedModules.includes('newsroom')&&a.roleMetiers.some(r=>['directeur_information','redacteur_en_chef'].includes(r))),
 read:a.appRole==='admin'||(!a.deniedModules.includes('reports')&&a.roleMetiers.some(r=>['president_directeur_general','directeur_information','responsable_rh'].includes(r)))||a.appRole==='rh'
});
const columns='id,date,revision,entries,observations,prepared_by_name,prepared_at,validated_by_name,validated_at';
async function roster(a:AdminContext){return a.client.from('membres').select('id,nom,role,statut').in('role',editorialRoles).eq('statut','actif').order('nom').limit(1000);}
async function actor(a:AdminContext){const {data,error}=await a.client.from('profiles').select('nom').eq('id',a.userId).maybeSingle();return error?null:data?.nom||null}
export async function GET(req:Request){
 const a=await authorizeUser(req);if('response'in a)return a.response;
 const p=rights(a);if(!p.edit&&!p.read)return fail('Accès réservé aux responsables autorisés.',403);
 const date=new URL(req.url).searchParams.get('date');if(!validDate(date))return fail('Date invalide.');
 let q=a.client.from('editorial_daily_sheets').select(columns).eq('date',date).order('revision',{ascending:false}).limit(1);
 if(!p.edit)q=q.not('validated_at','is',null);
 const [sheet,staff]=await Promise.all([q.maybeSingle(),p.edit?roster(a):Promise.resolve({data:[],error:null})]);
 if(sheet.error||staff.error)return fail('Registre de rédaction indisponible.',503);
 return result({date,sheet:sheet.data,roster:staff.data||[],canEdit:p.edit,canValidate:p.validate});
}
export async function PUT(req:Request){
 const a=await authorizeUser(req);if('response'in a)return a.response;if(!rights(a).edit)return fail('Modification réservée à la rédaction autorisée.',403);
 let b;try{b=await req.json()}catch{return fail('Requête invalide.')}
 const rows=cleanDailyRows(b?.entries);if(!rows||!validDate(b?.date)||!Number.isInteger(b.revision)||b.revision<0||typeof b.observations!=='string'||b.observations.length>4000)return fail('Fiche invalide.');
 const [last,staff,n]=await Promise.all([a.client.from('editorial_daily_sheets').select('revision,entries').eq('date',b.date).order('revision',{ascending:false}).limit(1).maybeSingle(),roster(a),actor(a)]);
 if(last.error||staff.error||!n)return fail('Registre indisponible.',503);
 if((last.data?.revision||0)!==b.revision)return fail('Une autre version existe. Rechargez la fiche.',409);
 const names=new Map((staff.data||[]).map(r=>[r.id,r.nom]));
 const previous=new Map((cleanDailyRows(last.data?.entries)||[]).map(r=>[r.memberId,r.name]));
 for(const row of rows){const name=names.get(row.memberId)||previous.get(row.memberId);if(typeof name!=='string')return fail('Collaborateur hors du service rédaction.');row.name=name}
 const {data,error}=await a.client.from('editorial_daily_sheets').insert({date:b.date,revision:b.revision+1,entries:rows,observations:b.observations.trim(),prepared_by:a.userId,prepared_by_name:n}).select(columns).single();
 if(error?.code==='23505')return fail('Une nouvelle version existe. Rechargez.',409);
 if(error)return fail('Enregistrement impossible.',503);return result({sheet:data});
}
export async function POST(req:Request){
 const a=await authorizeUser(req);if('response'in a)return a.response;if(!rights(a).validate)return fail('Validation réservée à la direction éditoriale.',403);
 let b;try{b=await req.json()}catch{return fail('Requête invalide.')}
 if(!validDate(b?.date)||!Number.isInteger(b.revision)||b.revision<1)return fail('Enregistrez la fiche avant validation.');
 const {data,error}=await a.client.from('editorial_daily_sheets').select(columns).eq('date',b.date).order('revision',{ascending:false}).limit(1).maybeSingle();
 if(error)return fail('Registre indisponible.',503);
 if(!data||data.revision!==b.revision||data.validated_at)return fail('Fiche déjà validée ou modifiée.',409);
 const rows=cleanDailyRows(data.entries);
 if(!rows?.length||unresolvedRows(rows).length)return fail('Vérifiez la conformité de chaque ligne et motivez les écarts ou exclusions.');
 const n=await actor(a);if(!n)return fail('Profil indisponible.',503);
 const saved=await a.client.from('editorial_daily_sheets').update({validated_by:a.userId,validated_by_name:n,validated_at:new Date().toISOString()}).eq('id',data.id).is('validated_at',null).select(columns).maybeSingle();
 if(saved.error)return fail('Validation impossible.',503);if(!saved.data)return fail('Fiche déjà validée.',409);
 return result({sheet:saved.data});
}
