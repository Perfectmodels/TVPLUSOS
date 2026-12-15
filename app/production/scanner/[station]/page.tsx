import {notFound,redirect} from "next/navigation";
import {isGuestStation} from "@/lib/production";
export default function Station({params}:{params:{station:string}}){
 if(!isGuestStation(params.station))notFound();
 redirect("/production/invites?poste="+params.station);
}