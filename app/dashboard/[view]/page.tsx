import {notFound} from "next/navigation";
import {DashboardHome} from "@/components/dashboard-home";
export const dynamicParams=false;
export function generateStaticParams(){return ["rh","pointage","activite"].map(view=>({view}));}
export default function Page({params}:{params:{view:string}}){
 const view=params.view;
 if(view!=="rh"&&view!=="pointage"&&view!=="activite")notFound();
 return <DashboardHome key={view} view={view}/>;
}
