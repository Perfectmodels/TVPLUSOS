import type {Metadata} from "next";
import type {ReactNode} from "react";
const title="Participez à votre émission | TV+ Afrique";
const description="Envoyez vos questions et réactions à l’équipe de TV+ Afrique.";
export const metadata:Metadata={title,description,applicationName:"TV+ Afrique",robots:{index:false,follow:false},referrer:"no-referrer",icons:{icon:"/logo-tvplus.png",apple:"/logo-tvplus.png"},openGraph:{type:"website",locale:"fr_FR",siteName:"TV+ Afrique",title,description,images:[{url:"/logo-tvplus.png",alt:"TV+ Afrique"}]},twitter:{card:"summary",title,description,images:["/logo-tvplus.png"]}};
export default function Layout({children}:{children:ReactNode}){return children;}
