"use client";
import dynamic from "next/dynamic";
import type {RoleKey} from "@/lib/types";
import type {NavigationItem} from "@/lib/navigation";
import {ProductionModuleGate} from "@/components/production-module-gate";
const loading=()=> <p role="status" className="p-5 text-sm text-slate-600">Chargement de l’outil métier…</p>;
const Reports=dynamic(()=>import("./editorial-reports").then(m=>m.EditorialReports),{loading});
const Supervision=dynamic(()=>import("./production-overview").then(m=>m.ProductionOverview),{loading});
const Governance=dynamic(()=>import("./editorial-governance").then(m=>m.EditorialGovernance),{loading});
const Conductors=dynamic(()=>import("./conductor-library").then(m=>m.ConductorLibrary),{loading});
const Presenter=dynamic(()=>import("./presenter-studio").then(m=>m.PresenterStudio),{loading});
const Live=dynamic(()=>import("./live-control-room").then(m=>m.LiveControlRoom),{loading});
const WebPlanning=dynamic(()=>import("./web-planning").then(m=>m.WebPlanning),{loading});
const CMS=dynamic(()=>import("./cms-workspace").then(m=>m.CmsWorkspace),{loading});
const Digital=dynamic(()=>import("./digital-workspace").then(m=>m.DigitalWorkspace),{loading});
const Attendance=dynamic(()=>import("./dashboard-home").then(m=>m.Attendance),{loading});
const Technical=dynamic(()=>import("./technical-workstation").then(m=>m.TechnicalWorkstation),{loading});
const Archive=dynamic(()=>import("./editorial-archive-workspace").then(m=>m.EditorialArchiveWorkspace),{loading});
const Scanner=dynamic(()=>import("./guest-scanner").then(m=>m.GuestScanner),{loading});

/** The dashboard mounts the existing production components, not demo copies. */
export function RolePrimaryModule({role,tools,onRefresh}:{role:RoleKey;tools:NavigationItem[];onRefresh:()=>void}){
 const has=(href:string)=>tools.some(t=>t.href===href);
 switch(role){
  case "president_directeur_general":return has("/rapports")?<ProductionModuleGate module="reports"><Reports/></ProductionModuleGate>:null;
  case "directeur_information":return has("/production/supervision")?<ProductionModuleGate module="overview"><Supervision title="Pilotage des éditions"/></ProductionModuleGate>:null;
  case "redacteur_en_chef":return has("/redaction?tab=conferences")?<ProductionModuleGate module="tasks"><Governance initialTab="conferences"/></ProductionModuleGate>:null;
  case "chef_edition":return has("/production/conducteurs")?<ProductionModuleGate module="writing"><Conductors/></ProductionModuleGate>:null;
  case "presentateur":return has("/production/presentateur")?<ProductionModuleGate module="presenter"><Presenter/></ProductionModuleGate>:null;
  case "realisateur":return has("/production/regie")?<ProductionModuleGate module="presenter"><Live/></ProductionModuleGate>:null;
  case "chef_service_web":return has("/numerique/planning")?<ProductionModuleGate module="digital"><WebPlanning/></ProductionModuleGate>:null;
  case "community_manager":return has("/numerique")?<ProductionModuleGate module="digital"><Digital/></ProductionModuleGate>:null;
  case "redacteur_web":return has("/cms")?<ProductionModuleGate module="cms"><CMS/></ProductionModuleGate>:null;
  case "responsable_production":return has("/production/supervision")?<ProductionModuleGate module="overview"><Supervision title="Supervision de production"/></ProductionModuleGate>:null;
  case "responsable_rh":return has("/dashboard/rh")?<Attendance hr/>:null;
  case "pole_innovation_tech":return <Technical/>;
  case "documentaliste":return has("/archives")?<ProductionModuleGate module="archives"><Archive/></ProductionModuleGate>:null;
  case "secretariat":return has("/production/scanner/accueil")?<ProductionModuleGate station="accueil"><Scanner station="accueil" onScanned={onRefresh}/></ProductionModuleGate>:null;
  case "maquilleuse":return has("/production/scanner/maquillage")?<ProductionModuleGate station="maquillage"><Scanner station="maquillage" onScanned={onRefresh}/></ProductionModuleGate>:null;
  case "regie_son_image":return has("/production/scanner/plateau")?<ProductionModuleGate station="plateau"><Scanner station="plateau" onScanned={onRefresh}/></ProductionModuleGate>:null;
  default:return null;
 }
}
