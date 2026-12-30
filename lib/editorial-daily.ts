export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const editorialRoles=['redacteur_en_chef','chef_edition','journaliste','correspondant','presentateur'];
export type EditorialDailyRow={memberId:string;name:string;assignment:string;target:number;unit:string;titles:string[];conformity:'pending'|'yes'|'no'|'not_applicable';note:string};
const text=(x:unknown,max:number):x is string=>typeof x==='string'&&x.length<=max;
export function cleanDailyRows(input:unknown):EditorialDailyRow[]|null{
 if(!Array.isArray(input)||input.length>100)return null;
 const seen=new Set<string>(),rows:EditorialDailyRow[]=[];
 for(const r of input){
  if(!r||!text(r.memberId,36)||!UUID.test(r.memberId)||seen.has(r.memberId)||!text(r.name,200)||!text(r.assignment,180)||!r.assignment.trim()||!Number.isInteger(r.target)||r.target<0||r.target>25||!text(r.unit,100)||!r.unit.trim()||!Array.isArray(r.titles)||r.titles.length>25||r.titles.some((t:unknown)=>!text(t,300)||!t.trim())||!['pending','yes','no','not_applicable'].includes(r.conformity)||!text(r.note,1200))return null;
  seen.add(r.memberId);rows.push({memberId:r.memberId,name:r.name.trim(),assignment:r.assignment.trim(),target:r.target,unit:r.unit.trim(),titles:r.titles.map((v:string)=>v.trim()),conformity:r.conformity,note:r.note.trim()});
 }
 return rows;
}
export const unresolvedRows=(rows:EditorialDailyRow[])=>rows.filter(r=>r.conformity==='pending'||(r.conformity!=='yes'&&!r.note.trim())||(r.titles.length<r.target&&r.conformity!=='not_applicable'&&!r.note.trim()));
