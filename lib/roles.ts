import type {RoleKey} from "./types";
import {ORDERED_ROLES,ROLE_CATALOG} from "@/lib/role-catalog";
export type RoleConfig = {
 key:RoleKey; label:string; description:string; missions:string[];
 indicateurs:{label:string;value:string}[];
 dashboard:{agendaTitle:string;focusTitle:string;agenda:{time:string;title:string;detail:string;state:"termine"|"en_cours"|"a_venir"}[];focus:{label:string;value:string;detail:string}[]};
};
// Les indicateurs sont chargés depuis l'API ; aucun chiffre ou agenda fictif.
export const ROLES:RoleConfig[]=ORDERED_ROLES.map(key=>{
 const r=ROLE_CATALOG[key];
 return {key,label:r.label,description:r.description,missions:r.missions,indicateurs:[],dashboard:{agendaTitle:r.heading,focusTitle:"Priorités · "+r.label,agenda:[],focus:[]}};
});
export const ROLE_BY_KEY=Object.fromEntries(ROLES.map(r=>[r.key,r])) as Record<RoleKey,RoleConfig>;
