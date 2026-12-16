import {hasBusinessRole,type AppRole,type RoleAssignments} from "./types";
import {canAccessProductionModule,type ProductionModule} from "./production";
export type AntennaDesk="regie"|"presentateur"|"public";
const editorial=["directeur_information","redacteur_en_chef","chef_edition"] as const;
export function canAccessAntennaDesk(appRole:AppRole|null,roles:RoleAssignments,desk:AntennaDesk,denied:readonly ProductionModule[]=[]):boolean{
 if(!appRole||appRole==="en_attente")return false;
 if(appRole==="admin")return true;
 if(!canAccessProductionModule(appRole,roles,"presenter",denied))return false;
 const editor=editorial.some(role=>hasBusinessRole(roles,role));
 return editor||(desk==="regie"?hasBusinessRole(roles,"realisateur"):hasBusinessRole(roles,"presentateur"));
}
