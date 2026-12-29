export const ATTENDANCE_ACTIONS=["arrivee","depart","sortie","retour"] as const;
export const ATTENDANCE_REASONS=["pause","commission","mission","rendez_vous","autre"] as const;
export const attendanceUuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
export function positionInput(value:unknown){
 if(!object(value)||Object.keys(value).some(k=>!["lat","lon","accuracy","measuredAt"].includes(k))||typeof value.lat!=="number"||!Number.isFinite(value.lat)||Math.abs(value.lat)>90||typeof value.lon!=="number"||!Number.isFinite(value.lon)||Math.abs(value.lon)>180||typeof value.accuracy!=="number"||!Number.isFinite(value.accuracy)||value.accuracy<=0||typeof value.measuredAt!=="string"||!Number.isFinite(Date.parse(value.measuredAt)))return null;
 return {p_lat:value.lat,p_lon:value.lon,p_accuracy:value.accuracy,p_measured_at:value.measuredAt};
}
export const attendanceDate=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Libreville",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
