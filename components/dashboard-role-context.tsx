"use client";
import {createContext,useContext,useMemo,type ReactNode} from "react";
import type {RoleKey,AppRole} from "@/lib/types";
import {useTeamStore} from "@/lib/store";
const DashboardRoleContext=createContext<RoleKey|null>(null);
export function DashboardRoleProvider({role,children}:{role:RoleKey|null;children:ReactNode}){
 return <DashboardRoleContext.Provider value={role}>{children}</DashboardRoleContext.Provider>;
}
/** Only for display of role-specific controls. Never use this to authenticate requests. */
export function useDashboardViewPermissions(){
 const role=useContext(DashboardRoleContext);
 const account=useTeamStore(s=>s.appRole),assignments=useTeamStore(s=>s.roleMetiers),denied=useTeamStore(s=>s.deniedModules);
 return useMemo(()=>({appRole:(role?"pointeur":account) as AppRole|null,roles:role?[role]:assignments,denied}),[role,account,assignments,denied]);
}
