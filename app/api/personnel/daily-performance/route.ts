import {NextResponse} from 'next/server';
import {authorizeUser} from '@/lib/admin-api';
import {validDate,WEB_SLOTS,entryFor,slotStatus,validateEntries} from '@/lib/web-planning';
import {cleanDailyRows,UUID} from '@/lib/editorial-daily';
import {ROLE_CATALOG} from '@/lib/role-catalog';
import {isRoleKey} from '@/lib/types';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private,no-store'}});
export async function GET(req:Request){
 const a=await authorizeUser(req);if('response'in a)return a.response;
 const u=new URL(req.url),date=u.searchParams.get('date'),member=u.searchParams.get('member');
 if(!validDate(date)||member&&!UUID.test(member))return json({error:'Paramètres invalides.'},400);
 const r=a.roleMetiers,broad=!a.deniedModules.includes('reports')&&(a.appRole==='rh'||r.includes('responsable_rh')||r.includes('president_directeur_general')||r.includes('directeur_information'));
 const editorial=r.includes('redacteur_en_chef')&&!a.deniedModules.includes('newsroom'),web=r.includes('chef_service_web')&&!a.deniedModules.includes('digital');
 const link=await a.client.from('staff_account_links').select('member_id').eq('account_id',a.userId).maybeSingle();
 if(link.error)return json({error:'Liaison du personnel indisponible.'},503);
 if(!broad&&!editorial&&!web&&!link.data)return json({error:'Accès non autorisé.'},403);
 const staffQuery=a.client.from('membres').select('id,nom,role').order('nom').limit(1000);
 const own=link.data?.member_id;
 const [staff,red,w,links]=await Promise.all([
  staffQuery,
  broad||editorial||own?a.client.from('editorial_daily_sheets').select('id,date,revision,entries,validated_by_name,validated_at').eq('date',date).not('validated_at','is',null).order('revision',{ascending:false}).limit(1).maybeSingle():Promise.resolve({data:null,error:null}),
  broad||web||own?a.client.from('web_daily_reports').select('id,date,revision,entries,submitted_by_name,submitted_at').eq('date',date).order('revision',{ascending:false}).limit(1).maybeSingle():Promise.resolve({data:null,error:null}),
  a.client.from('staff_account_links').select('account_id,member_id,linked_at').limit(1000)
 ]);
 if(staff.error||red.error||w.error||links.error)return json({error:'Bilans du personnel indisponibles.'},503);
 const permitted=(p:{id:string;role:unknown})=>broad||p.id===own||isRoleKey(p.role)&&(editorial&&ROLE_CATALOG[p.role].service==='redaction'||web&&ROLE_CATALOG[p.role].service==='web');
 const people=(staff.data||[]).filter(permitted);
 if(member&&!people.some(p=>p.id===member))return json({error:'Collaborateur hors périmètre.'},403);
 const ids=new Set(people.filter(p=>!member||p.id===member).map(p=>p.id));
 const linked=new Map((links.data||[]).map(x=>[x.account_id,x]));
 const webMember=(slotId:number,ownerId?:string)=>{const row=w.data?.entries?.[String(slotId)];if(row&&Object.hasOwn(row,'personnel_member_id'))return typeof row.personnel_member_id==='string'?row.personnel_member_id:undefined;const l=ownerId?linked.get(ownerId):undefined;return l&&w.data?.submitted_at&&Date.parse(l.linked_at)<=Date.parse(w.data.submitted_at)?l.member_id:undefined};
 const editorialRows=cleanDailyRows(red.data?.entries)||[];
 const redRows=editorialRows.filter(x=>ids.has(x.memberId)&&(broad||editorial||x.memberId===own)).map(x=>({...x,source:'Rédaction',sourceId:red.data?.id,validatedAt:red.data?.validated_at,validatedBy:red.data?.validated_by_name}));
 const entries=validateEntries(w.data?.entries)||{};
 const webRows=w.data?WEB_SLOTS.flatMap(s=>{const e=entryFor(entries,s);const id=webMember(s.id,e.ownerId);if(!id||!ids.has(id)||!(broad||web||id===own))return [];const status=slotStatus(s,e);return [{memberId:id,name:e.owner,source:'Web',sourceId:w.data!.id,validatedAt:w.data!.submitted_at,validatedBy:w.data!.submitted_by_name,assignment:s.time+' · '+s.title,unit:'créneau',target:status==='Non applicable'?0:1,titles:e.content?[e.content]:[],actual:status==='Publié'?1:0,conformity:status,note:[e.note,...Object.values(e.channels).map(c=>c.note).filter(Boolean)].filter(Boolean).join(' · ')}]}):[];
 const unlinked=broad||web?(w.data?WEB_SLOTS.filter(s=>{const e=entryFor(entries,s);return !webMember(s.id,e.ownerId)}).length:0):undefined;
 return json({date,people:people.map(p=>({id:p.id,name:p.nom})),rows:[...redRows.map(x=>({...x,actual:x.titles.length})),...webRows],unlinked,hasEditorial:!!red.data,hasWeb:!!w.data});
}
