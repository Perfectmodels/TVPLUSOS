export type PromptRect={x:number;y:number;w:number;h:number};
export function fitPrompt(r:PromptRect,width:number,height:number):PromptRect{
 const vw=Math.max(1,width),vh=Math.max(1,height),margin=8;
 const maxW=Math.max(1,vw-2*margin),maxH=Math.max(1,vh-2*margin);
 const w=Math.min(maxW,Math.max(Math.min(320,maxW),r.w)),h=Math.min(maxH,Math.max(Math.min(260,maxH),r.h));
 return {w,h,x:Math.max(margin,Math.min(r.x,vw-w-margin)),y:Math.max(margin,Math.min(r.y,vh-h-margin))};
}
