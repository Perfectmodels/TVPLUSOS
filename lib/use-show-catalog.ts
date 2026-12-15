"use client";
import {useCallback,useEffect,useState} from "react";
import {authenticatedRequest} from "@/lib/api-client";
import type {Show} from "@/lib/show-catalog";
export function useShowCatalog(enabled=true){
 const [shows,setShows]=useState<Show[]>([]),[loading,setLoading]=useState(enabled),[error,setError]=useState(""),[canManage,setCanManage]=useState(false);
 const load=useCallback(async()=>{if(!enabled)return;setLoading(true);setError("");try{const r=await authenticatedRequest("/api/production/show-catalog") as {shows:Show[];canManage:boolean};if(!Array.isArray(r.shows))throw Error("Catalogue invalide.");setShows(r.shows);setCanManage(r.canManage)}catch(e){setError(e instanceof Error?e.message:"Catalogue indisponible.");setShows([]);setCanManage(false)}finally{setLoading(false)}},[enabled]);
 useEffect(()=>{void load()},[load]);
 return {shows,loading,error,canManage,load};
}