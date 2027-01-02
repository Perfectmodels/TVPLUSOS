// Validation des demandes RH, sans accès à la base : testable seule.
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export class HrError extends Error{constructor(status,message){super(message);this.status=status}}
const bad=m=>{throw new HrError(400,m)};
export const validDay=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const id=(v,label)=>typeof v==='string'&&UUID.test(v)?v:bad(label+' invalide.');
const optional=(v,check)=>v===null||v===undefined||v===''?null:check(v);
const fcfa=(v,label)=>Number.isSafeInteger(v)&&v>=0&&v<=1e9?v:bad(label+' : indiquez un montant entier en FCFA.');
/** Traduit une demande en un seul appel de fonction SQL. L’auteur est ajouté par la route, jamais lu dans la demande. */
export function hrCall(b){
 if(!b||typeof b!=='object'||Array.isArray(b))bad('Requête invalide.');
 if(b.action==='profile'){
  if(!Number.isSafeInteger(b.revision)||b.revision<0)bad('Version manquante. Actualisez.');
  if(typeof (b.objectives??'')!=='string'||(b.objectives??'').length>3000)bad('Objectifs trop longs.');
  return ['hr_save_profile',{p_member:id(b.member,'Collaborateur'),p_revision:b.revision,p_department:optional(b.department,v=>id(v,'Service')),p_manager:optional(b.manager,v=>id(v,'Responsable')),p_hired_on:optional(b.hired_on,v=>validDay(v)?v:bad('Date d’embauche invalide.')),p_objectives:b.objectives??''}];
 }
 if(b.action==='salary'){
  const reason=typeof b.reason==='string'?b.reason.trim():'';
  if(reason.length<3||reason.length>500)bad('Indiquez le motif du changement de salaire.');
  if(!validDay(b.from))bad('Date d’effet invalide.');
  return ['hr_set_salary',{p_member:id(b.member,'Collaborateur'),p_from:b.from,p_base:fcfa(b.base,'Salaire de base'),p_allowances:fcfa(b.allowances??0,'Indemnités'),p_reason:reason}];
 }
 if(b.action==='salary_access'){
  if(typeof b.enabled!=='boolean')bad('Choix manquant.');
  return ['hr_grant_salary_access',{p_account:id(b.account,'Compte'),p_enable:b.enabled}];
 }
 bad('Action inconnue.');
}
/** Seuls les messages écrits pour l’utilisateur sortent ; une erreur technique ne révèle rien. */
export function hrFailure(error){
 const text=String(error?.message||'');
 if(error?.code==='42501'&&!/permission denied|row-level/i.test(text))return [403,text];
 if(error?.code==='40001')return [409,text];
 if(error?.code==='23505')return [409,'Un salaire existe déjà à cette date d’effet.'];
 if(error?.code==='23514'&&!/violates|constraint/i.test(text))return [400,text];
 if(error?.code==='23514')return [400,'Valeur refusée. Vérifiez la saisie.'];
 return [503,'Service RH indisponible. Aucune modification confirmée.'];
}
