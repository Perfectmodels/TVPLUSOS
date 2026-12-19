// Shared A4 layout. Coordinates are measured from the top edge, in points.
const navy="0.035 0.105 0.22", blue="0.035 0.29 0.58", red="0.8 0.065 0.16", white="1 1 1", pale="0.943 0.961 0.985"
const clean=(s:string)=>s.normalize("NFC").replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,"-").replace(/…/g,"...").replace(/œ/g,"oe").replace(/Œ/g,"OE").replace(/[\u00a0\u202f\t]/g," ").replace(/\r/g,"").replace(/[^\x20-\x7E\xA1-\xFF\n]/g,"?")
const escape=(s:string)=>s.replace(/[\\()]/g,"\\$&")
const bytes=(s:string)=>Uint8Array.from(s,c=>c.charCodeAt(0))
const widths = [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 260, 1000, 1000, 1000, 260, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 278, 334, 475, 556, 556, 889, 723, 239, 334, 334, 389, 584, 278, 334, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 334, 334, 584, 584, 584, 612, 1015, 723, 723, 723, 723, 667, 612, 778, 723, 278, 556, 723, 612, 834, 723, 778, 667, 778, 723, 667, 612, 723, 667, 945, 667, 667, 612, 334, 278, 334, 584, 556, 334, 556, 612, 556, 612, 556, 334, 612, 612, 278, 278, 556, 278, 889, 612, 612, 612, 612, 389, 556, 334, 612, 556, 778, 556, 556, 500, 389, 281, 389, 584, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 278, 334, 556, 556, 556, 556, 281, 556, 334, 737, 371, 556, 584, 334, 737, 334, 401, 584, 334, 334, 334, 612, 556, 278, 334, 334, 366, 556, 834, 834, 834, 612, 723, 723, 723, 723, 723, 723, 1000, 723, 667, 667, 667, 667, 278, 278, 278, 278, 723, 723, 778, 778, 778, 778, 778, 584, 778, 723, 723, 723, 723, 667, 667, 612, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 612, 612, 612, 612, 612, 612, 612, 584, 612, 612, 612, 612, 612, 556, 612, 556]
function wrap(value:string,w:number,size:number){
 const result:string[]=[]
 for(let p of clean(value).split("\n")){
  p=p.trim()
  if(!p){result.push("");continue}
  while(p){
   let i=0,x=0
   while(i<p.length && (x+=widths[p.charCodeAt(i)]*size/1000)<=w)i++
   if(i<p.length)i=Math.max(1,p.lastIndexOf(" ",i)>0?p.lastIndexOf(" ",i):i)
   result.push(p.slice(0,i));p=p.slice(i).trimStart()
  }
 }
 return result
}
export function documentPdf(kind:string,stamp:string,privateFile=false){
 const pages:string[][]=[]
 let page:string[]=[], y=0
 function bar(top:number,h:number,color:string,x=34,w=527){page.push(color+" rg "+x+" "+(842-top-h)+" "+w+" "+h+" re f")}
 function text(s:string,x:number,top:number,size=10,color=navy,bold=false){
  page.push(color+" rg BT /"+(bold?"B":"R")+" "+size+" Tf "+x+" "+(842-top)+" Td ("+escape(clean(s))+") Tj ET")
 }
 function start(){
  page=[];pages.push(page);bar(0,64,navy,0,595);bar(0,64,red,0,7)
  text("TV+ AFRIQUE",34,29,15,white,true);text("AOS    /    "+kind,34,47,9,white,true)
  text(stamp,435,37,10,white,true);y=84
 }
 start()
 function reserve(height:number){if(y+height>780)start()}
 function heading(title:string){
  const lines=wrap(title,520,17)
  reserve(Math.min(100,lines.length*21+50))
  for(const line of lines){reserve(23);text(line,34,y+16,17,navy,true);y+=21}
  y+=7
 }
 function field(label:string,value?:string|null){
  if(!value?.trim())return
  const lines=wrap(value,514,11)
  for(let i=0;i<lines.length;i++){
   if(!i||y+16>780){
    reserve(38);text(label+(i?"  (suite)":""),34,y+10,9,blue,true);y+=17
   }
   text(lines[i],34,y+11,11);y+=15
  }
  y+=10
 }
 function table(labels:string[],sizes:number[],data:string[][]){
  function band(){
   bar(y,24,blue);let x=42
   labels.forEach((l,j)=>{text(l,x,y+16,9,white,true);x+=sizes[j]});y+=24
  }
  reserve(54);band()
  data.forEach((row,n)=>{
   const cells=row.map((v,j)=>wrap(v||"–",sizes[j]-16,10))
   const count=Math.max(...cells.map(c=>c.length))
   if(y+Math.min(660,14+count*14)>780){start();band()}
   for(let i=0;i<count;){
    if(y+28>780){start();band()}
    const take=Math.min(count-i,Math.floor((780-y-14)/14))
    const height=14+take*14
    bar(y,height,n%2?white:pale)
    let x=42
    cells.forEach((cell,j)=>{
     cell.slice(i,i+take).forEach((l,k)=>text(l,x,y+17+k*14,10,j?navy:blue,j===0))
     x+=sizes[j]
    })
    y+=height;i+=take
   }
  })
  y+=16
 }
 function finish(){
  const objects=["<< /Type /Catalog /Pages 2 0 R >>","",...["Helvetica","Helvetica-Bold"].map(f=>"<< /Type /Font /Subtype /Type1 /BaseFont /"+f+" /Encoding /WinAnsiEncoding >>")]
  const ids:number[]=[]
  pages.forEach((commands,i)=>{
   page=commands;bar(797,1,blue)
   text(privateFile?"CONFIDENTIEL   /   PERSONNEL":"USAGE INTERNE   /   TV+ AFRIQUE",34,817,8,blue,true)
   text("Page "+(i+1)+" / "+pages.length,477,817,9)
   const body=page.join("\n"),id=objects.length+1;ids.push(id)
   objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents "+(id+1)+" 0 R >>","<< /Length "+body.length+" >>\nstream\n"+body+"\nendstream")
  })
  objects[1]="<< /Type /Pages /Kids ["+ids.map(id=>id+" 0 R").join(" ")+"] /Count "+ids.length+" >>"
  let file="%PDF-1.4\n%âãÏÓ\n",index="0000000000 65535 f \n"
  objects.forEach((obj,i)=>{index+=String(file.length).padStart(10,"0")+" 00000 n \n";file+=(i+1)+" 0 obj\n"+obj+"\nendobj\n"})
  const count=objects.length+1
  return bytes(file+"xref\n0 "+count+"\n"+index+"trailer\n<< /Size "+count+" /Root 1 0 R >>\nstartxref\n"+file.length+"\n%%EOF\n")
 }
 return {heading,field,table,finish,start,reserve}
}
