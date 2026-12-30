import {isRoleKey} from "@/lib/types";
export const limits={firstName:70,lastName:70,birthDate:10,birthPlace:100,nationality:80,address:250,sex:30,emergencyName:100,emergencyPhone:40,service:100,matricule:80,hireDate:10,contractType:60,supervisor:120,programmes:250,education:200,diplomas:500,experience:1500,skills:700,languages:250,notes:1000} as const;
export function validateDossier(b:unknown){
 if(!b||typeof b!=="object"||Array.isArray(b))return null;
 const d=b as Record<string,unknown>,clean:Record<string,string|string[]>={};
 for(const [k,max] of Object.entries(limits)){const v=d[k]??"";if(typeof v!=="string"||v.length>max)return null;clean[k]=v.trim()}
 if(!clean.firstName||!clean.lastName||!clean.service)return null;
 for(const k of ["birthDate","hireDate"]){const v=clean[k];if(v&&(!/^\d{4}-\d{2}-\d{2}$/.test(String(v))||!Number.isFinite(Date.parse(String(v)))||new Date(String(v)).toISOString().slice(0,10)!==v))return null}
 if(!Array.isArray(d.secondaryRoles)||d.secondaryRoles.length>20||!d.secondaryRoles.every(isRoleKey))return null;
 clean.secondaryRoles=Array.from(new Set(d.secondaryRoles as string[]));
 const photo=d.photo??"";if(typeof photo!=="string"||photo.length>320000)return null;
 if(photo){if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(photo))return null;const buf=Buffer.from(photo.split(",")[1],"base64");if(buf.length<4||buf.length>240000||buf[0]!==255||buf[1]!==216||buf[2]!==255||buf.at(-2)!==255||buf.at(-1)!==217)return null}
 clean.photo=photo;return clean;
}
