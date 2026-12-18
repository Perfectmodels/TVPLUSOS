"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import {useNewsroomRealtime} from "@/lib/use-newsroom-realtime";
import type {RoleKey} from "@/lib/types";
export type AntennaSequence={title:string;kind:string;duration:number;startedAt:string|null};
export type AntennaEdition={id:string;name:string;airDate:string;live:boolean;current:AntennaSequence|null;next:AntennaSequence|null;assignment:AntennaSequence|null};
type Snapshot={editions:AntennaEdition[];serverNow:number};
export function useAntennaFollow(role?:RoleKey){
 const [snapshot,setSnapshot]=useState<Snapshot>({editions:[],serverNow:0}),[stale,setStale]=useState(false),[offset,setOffset]=useState(0);
 const running=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  if(running.current)return;
  const controller=new AbortController();running.current=controller;const started=Date.now();
  try{const r=await authenticatedRequest("/api/production/on-air"+(role?"?role="+encodeURIComponent(role):""),{signal:controller.signal,feedback:false,timeoutMs:12000}) as Snapshot;if(controller.signal.aborted)return;if(!Array.isArray(r.editions))throw Error("Suivi invalide");setSnapshot(r);setOffset(typeof r.serverNow==="number"?r.serverNow-(started+Date.now())/2:0);setStale(false);}
  catch{if(!controller.signal.aborted)setStale(true);}
  finally{if(running.current===controller)running.current=null;}
 },[role]);
 useEffect(()=>{setSnapshot({editions:[],serverNow:0});setStale(false);void refresh();const update=()=>{if(!document.hidden)void refresh()};const timer=setInterval(update,12000);window.addEventListener("focus",update);document.addEventListener("visibilitychange",update);return()=>{running.current?.abort();running.current=null;clearInterval(timer);window.removeEventListener("focus",update);document.removeEventListener("visibilitychange",update)}},[refresh]);
 useNewsroomRealtime(()=>void refresh(),["production_subjects","production_conductors","production_live_events"]);
 return {...snapshot,stale,offset,refresh};
}
