import {isDate} from "./operational-continuity";
export function archiveSearchParams(params:URLSearchParams){
 const values={q:(params.get("q")??"").trim(),person:(params.get("person")??"").trim(),topic:(params.get("topic")??"").trim(),country:(params.get("country")??"").trim(),format:(params.get("format")??"").trim(),from:(params.get("from")??"").trim(),to:(params.get("to")??"").trim()};
 const pageRaw=params.get("page")??"1",page=Number(pageRaw);
 if(Object.values(values).some(v=>v.length>180)||values.q.length>100||values.topic.length>100||values.country.length>100||values.format.length>100||(values.from&&!isDate(values.from))||(values.to&&!isDate(values.to))||(values.from&&values.to&&values.from>values.to)||!/^\d+$/.test(pageRaw)||!Number.isSafeInteger(page)||page<1||page>10000)return null;
 const query=values.q.replace(/[^\p{L}\p{N}\s-]/gu," ").replace(/\s+/g," ").trim();
 if(values.q&&!query)return null;
 return {...values,q:query,page,pageSize:50};
}
