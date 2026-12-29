"use client";
import {useEffect,useRef,useState} from 'react';

export function LocalReturn(){
 const player=useRef<HTMLVideoElement>(null);
 const [devices,setDevices]=useState<MediaDeviceInfo[]>([]);
 const [source,setSource]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{
  let cancelled=false;
  let stream:MediaStream|undefined;
  const video=player.current;
  if(!source||!video)return;
  const stop=(s:MediaStream)=>s.getTracks().forEach(track=>track.stop());
  async function start(){
   try{
    if(!navigator.mediaDevices)throw Error();
    const s=await navigator.mediaDevices.getUserMedia({video:source==="auto"?true:{deviceId:{exact:source}},audio:false});
    if(cancelled){stop(s);return}
    stream=s;
    video!.srcObject=s;
    s.getVideoTracks()[0].onended=()=>{if(!cancelled){setError("Signal perdu");setSource("")}};
    const list=await navigator.mediaDevices.enumerateDevices();
    if(!cancelled)setDevices(list.filter(d=>d.kind==="videoinput"));
   }catch{if(!cancelled){setError("Vérifiez la source et les autorisations vidéo.");setSource("")}}
  }
  void start();
  return ()=>{cancelled=true;if(stream)stop(stream);video.srcObject=null};
 },[source]);
 return <div className="local-return">
 <video ref={player} autoPlay playsInline muted aria-label="Retour vidéo local"/>
 {!source?<div><button onClick={()=>{setError("");setSource("auto")}}>Activer le retour vidéo</button>
 <small>{error||"Caméra ou carte de capture · aperçu local"}</small></div>:
 <div><select aria-label="Source vidéo" value={source} onChange={e=>setSource(e.target.value)}><option value="auto">Entrée par défaut</option>{devices.map((d,i)=><option key={d.deviceId} value={d.deviceId}>{d.label||"Vidéo "+(i+1)}</option>)}</select><button onClick={()=>setSource("")}>Couper</button></div>}
 </div>
}
