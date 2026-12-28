import type {AppRole,RoleKey} from "./types";
/** Compatibility projection only; job, activation, and technical administrator flag are independent. */
export const effectiveAccountRole=(roles:readonly RoleKey[],enabled:boolean,technicalAdmin:boolean):AppRole=>
 !enabled?"en_attente":technicalAdmin?"admin":roles.includes("responsable_rh")?"rh":"pointeur";
export function accessFields(value:{role?:unknown;enabled?:unknown;technicalAdmin?:unknown},roles:readonly RoleKey[],fallback?:{enabled:boolean;technicalAdmin:boolean}){
 if(value.enabled!==undefined&&typeof value.enabled!=="boolean"||value.technicalAdmin!==undefined&&typeof value.technicalAdmin!=="boolean")return null;
 if(value.role!==undefined&&!["admin","rh","pointeur","en_attente"].includes(String(value.role)))return null;
 const enabled=typeof value.enabled==="boolean"?value.enabled:value.role!==undefined?value.role!=="en_attente":fallback?.enabled??true;
 const technicalAdmin=typeof value.technicalAdmin==="boolean"?value.technicalAdmin:value.role!==undefined?(value.role==="admin"||(value.role==="en_attente"&&!!fallback?.technicalAdmin)):fallback?.technicalAdmin??false;
 // The legacy RH level cannot independently grant RH access.
 return {enabled,technicalAdmin,role:effectiveAccountRole(roles,enabled,technicalAdmin)};
}
