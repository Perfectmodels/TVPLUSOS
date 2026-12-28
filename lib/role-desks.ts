import type {RoleKey} from "./types";
import {ORDERED_ROLES,ROLE_CATALOG} from "./role-catalog";
export const ROLE_DESKS=Object.fromEntries(ORDERED_ROLES.map(key=>[key,[ROLE_CATALOG[key].heading,ROLE_CATALOG[key].description,...ROLE_CATALOG[key].tools]])) as Record<RoleKey,[string,string,...string[]]>;
