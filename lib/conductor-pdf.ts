import "server-only";
type Header={name:string;air_date:string;planned_start?:string|null;planned_duration_seconds?:number|null;presenter_name?:string;workflow_state?:string;opening_text?:string;closing_text?:string};
type Sequence={title:string;subject_type:string;duration_seconds:number;workflow_state:string;jri_name?:string|null;angle?:string;script?:string;guest_names?:string[];studio_notes?:string;actual_duration_seconds?:number|null};
const sanitize=(s:string)=>s.replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,"-").replace(/…/g,"...").replace(/[^\x20-\x7E\xA0-\xFF\n]/g,"?");
const escape=(s:string)=>sanitize(s).replace(/\\/g,"\\\\").replace(/\(/g,"\\(").replace(/\)/g,"\\)");
function wrap(s:string,max=87):string[]{return sanitize(s).split(/\r?\n/).flatMap(p=>{const out:string[]=[];let line="";for(const word of p.split(/\s+/)){if(!word)continue;if(line&&line.length+word.length+1>max){out.push(line);line="";}if(word.length>max){if(line){out.push(line);line="";}for(let i=0;i<word.length;i+=max)out.push(word.slice(i,i+max));}else line+=(line?" ":"")+word;}if(line||!out.length)out.push(line);return out;});}
const hms=(sec:number)=>[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(v=>String(Math.floor(v)).padStart(2,"0")).join(":");
export function conductorPdf(header:Header,rows:Sequence[]):Buffer{
 const pages:string[][]=[];let lines:string[]=[];
 function add(s:string){for(const part of wrap(s)){if(lines.length>=49){pages.push(lines);lines=[];}lines.push(part);}}
 const clock=header.planned_start?.split(":").map(Number)??[];const base=clock.length>=2?clock[0]*3600+clock[1]*60+(clock[2]??0):null;
 const total=rows.reduce((s,r)=>s+(Number(r.duration_seconds)||0),0);
 add(header.name);add("Edition : "+header.air_date+"  |  Statut : "+(header.workflow_state??""));add("Presentateur : "+(header.presenter_name||"Non renseigne"));
 add("Duree cible : "+hms(header.planned_duration_seconds??total)+"  |  Total sequences : "+hms(total));add("");
 if(header.opening_text){add("OUVERTURE");add(header.opening_text);add("");}
 let offset=0;
 rows.forEach((r,i)=>{const d=Number(r.duration_seconds)||0;const time=base===null?hms(offset):hms((base+offset)%86400);const end=base===null?hms(offset+d):hms((base+offset+d)%86400);
 if(lines.length>42){pages.push(lines);lines=[];}
 add(String(i+1).padStart(2,"0")+" | "+time+" - "+end+" | "+hms(d)+" | "+r.subject_type+" | "+r.workflow_state);
 add(r.title);if(r.jri_name)add("Responsable : "+r.jri_name);if(r.guest_names?.length)add("Intervenants : "+r.guest_names.join(", "));if(r.angle)add("Angle : "+r.angle);if(r.script)add("Script : "+r.script);if(r.studio_notes)add("Notes regie : "+r.studio_notes);if(r.actual_duration_seconds!=null)add("Duree reelle : "+hms(r.actual_duration_seconds));add("");offset+=d;});
 if(header.closing_text){add("CONCLUSION");add(header.closing_text);}
 if(lines.length||!pages.length)pages.push(lines);
 const objects:string[]=["<< /Type /Catalog /Pages 2 0 R >>","", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"];
 const ids:number[]=[];
 for(let i=0;i<pages.length;i++){const id=objects.length+1;ids.push(id);const commands=["0.03 0.12 0.25 rg","0 785 595 57 re f","1 1 1 rg","BT /F1 16 Tf 38 808 Td (TV+ AFRIQUE | CONDUCTEUR) Tj ET","0 0 0 rg","BT /F1 10 Tf 38 765 Td 14 TL",...pages[i].map(l=>"("+escape(l)+") Tj T*"),"ET","BT /F1 9 Tf 38 32 Td ("+escape("TV+A OS | "+header.air_date+" | Page "+(i+1)+"/"+pages.length)+") Tj ET"].join("\n");objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+Buffer.byteLength(commands,"latin1")+" >>\nstream\n"+commands+"\nendstream");}
 objects[1]="<< /Type /Pages /Kids ["+ids.map(id=>id+" 0 R").join(" ")+"] /Count "+pages.length+" >>";
 let file="%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";const offsets=[0];objects.forEach((o,i)=>{offsets.push(Buffer.byteLength(file,"latin1"));file+=(i+1)+" 0 obj\n"+o+"\nendobj\n";});const xref=Buffer.byteLength(file,"latin1");file+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(o=>String(o).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n";return Buffer.from(file,"latin1");
}