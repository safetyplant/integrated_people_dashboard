/* Baca & tulis .xlsx tanpa library tambahan */
(()=>{
const enc=new TextEncoder(),dec=new TextDecoder();
const CRC=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0});
const crc=b=>{let c=~0;for(const x of b)c=CRC[(c^x)&255]^(c>>>8);return (~c)>>>0};
const x=s=>String(s??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const col=i=>{let s="";for(i++;i;i=(i-1)/26|0)s=String.fromCharCode(65+(i-1)%26)+s;return s};
function zip(files){const out=[],cen=[];let off=0;
  const rec=n=>{const a=new Uint8Array(n);return[a,new DataView(a.buffer)]};
  for(const [name,text] of files){const nm=enc.encode(name),d=enc.encode(text),c=crc(d);
    const [h,v]=rec(30);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(12,33,true);v.setUint32(14,c,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,nm.length,true);
    const [e,w]=rec(46);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,c,true);w.setUint32(20,d.length,true);w.setUint32(24,d.length,true);w.setUint16(28,nm.length,true);w.setUint32(42,off,true);
    out.push(h,nm,d);cen.push(e,nm);off+=30+nm.length+d.length}
  const size=cen.reduce((s,a)=>s+a.length,0),[z,v]=rec(22);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,size,true);v.setUint32(16,off,true);
  return new Blob([...out,...cen,z],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})}
function write(sheets){
  const H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',NS="http://schemas.openxmlformats.org/",R=NS+"officeDocument/2006/relationships",CT="application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const files=[["[Content_Types].xml",`${H}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="${CT}worksheet+xml"/>`).join("")}</Types>`],
   ["_rels/.rels",`${H}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
   ["xl/workbook.xml",`${H}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${sheets.map((s,i)=>`<sheet name="${x(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`],
   ["xl/_rels/workbook.xml.rels",`${H}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${R}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
   ["xl/styles.xml",`${H}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="49" applyNumberFormat="1"/></cellXfs></styleSheet>`]];
  sheets.forEach((s,i)=>{const n=s.rows[0].length;files.push([`xl/worksheets/sheet${i+1}.xml`,`${H}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${n}" width="${n>20?6:20}" style="2" customWidth="1"/>${""}</cols><sheetData>${s.rows.map((r,y)=>`<row r="${y+1}">${r.map((c,k)=>`<c r="${col(k)}${y+1}" t="inlineStr" s="${y?2:1}"><is><t xml:space="preserve">${x(c)}</t></is></c>`).join("")}</row>`).join("")}</sheetData></worksheet>`])});
  return zip(files)}
async function read(buf){
  const u=new Uint8Array(buf),v=new DataView(buf);let e=u.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw new Error("File bukan .xlsx yang valid");
  const dir={};let p=v.getUint32(e+16,true);
  for(let i=0,n=v.getUint16(e+10,true);i<n;i++){const m=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),lo=v.getUint32(p+42,true);
    dir[dec.decode(u.subarray(p+46,p+46+nl))]={m,cs,lo};p+=46+nl+v.getUint16(p+30,true)+v.getUint16(p+32,true)}
  const xml=async name=>{const f=dir[name];if(!f)return null;const s=f.lo+30+v.getUint16(f.lo+26,true)+v.getUint16(f.lo+28,true);let d=u.subarray(s,s+f.cs);
    if(f.m===8)d=new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    return new DOMParser().parseFromString(dec.decode(d),"application/xml")};
  const all=(n,t)=>[...n.getElementsByTagNameNS("*",t)],text=n=>all(n,"t").filter(t=>t.parentNode.localName!=="rPh").map(t=>t.textContent).join("");
  const wb=await xml("xl/workbook.xml"),rl=await xml("xl/_rels/workbook.xml.rels");if(!wb||!rl)throw new Error("File bukan .xlsx yang valid");
  const ss=await xml("xl/sharedStrings.xml"),str=ss?all(ss,"si").map(text):[];
  const target=Object.fromEntries(all(rl,"Relationship").map(r=>[r.getAttribute("Id"),r.getAttribute("Target")]));
  const out=[];
  for(const s of all(wb,"sheet")){let t=target[s.getAttribute("r:id")];t=t.startsWith("/")?t.slice(1):"xl/"+t;const doc=await xml(t),rows=[];
    for(const row of all(doc,"row")){const r=[];let k=0;
      for(const c of all(row,"c")){const ref=c.getAttribute("r");if(ref)k=[...ref.replace(/\d+/g,"")].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
        const ty=c.getAttribute("t"),val=all(c,"v")[0]?.textContent??"";
        r[k++]=ty==="s"?str[+val]??"":ty==="inlineStr"?text(c):ty==="n"||!ty?(val===""?"":+val):val}
      rows[(+row.getAttribute("r")||rows.length+1)-1]=Array.from(r,c=>c??"")}
    out.push({name:s.getAttribute("name"),rows:Array.from(rows,r=>r||[])})}
  return out}
window.XL={write,read};
})();
