/* Unduh PDF satu lembar (A4) untuk Pengajuan SIMPER dan Roster, memakai warna aplikasi. */
(()=>{
const C={dark:"#064e3b",teal:"#0f766e",lime:"#84e22b",soft:"#effaf4",line:"#bfe6d3",ink:"#0f2a21",mu:"#5b7a6c",white:"#ffffff"};
const load=src=>new Promise((ok,no)=>{const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("Gagal memuat pembuat PDF"));document.head.appendChild(s)});
const img=async url=>{try{const b=await (await fetch(url)).blob();const data=await new Promise(ok=>{const f=new FileReader;f.onload=()=>ok(f.result);f.readAsDataURL(b)});
  const el=new Image;el.src=data;await el.decode();return{data,r:el.width/el.height}}catch{return null}};
/* font bawaan PDF hanya mengenal Latin-1 */
const clean=s=>String(s??"").replace(/≥/g,">=").replace(/≤/g,"<=").replace(/[^\x20-\xff–—•]/g,"");

async function start(orientation){if(!window.jspdf)await load("/vendor/jspdf.umd.min.js");
  const d=new jspdf.jsPDF({orientation,unit:"mm",format:"a4",compress:true});
  const W=d.internal.pageSize.getWidth(),H=d.internal.pageSize.getHeight();
  const box=(x,y,w,h,fill,r=0,stroke)=>{d.setFillColor(fill);if(stroke){d.setDrawColor(stroke);d.setLineWidth(.2)}r?d.roundedRect(x,y,w,h,r,r,stroke?"FD":"F"):d.rect(x,y,w,h,stroke?"FD":"F")};
  /* teks satu baris: huruf mengecil, lalu dipotong, agar tidak keluar kolom */
  const text=(s,x,y,{size=8,color=C.ink,bold=false,align="left",max=0}={})=>{s=clean(s);d.setFont("helvetica",bold?"bold":"normal");d.setFontSize(size);d.setTextColor(color);
    if(max){while(size>5&&d.getTextWidth(s)>max)d.setFontSize(size-=.25);if(d.getTextWidth(s)>max){while(s&&d.getTextWidth(s+"…")>max)s=s.slice(0,-1);s+="…"}}
    d.text(s,x,y,{align,baseline:"middle"})};
  const header=async(title,sub)=>{box(0,0,W,24,C.dark);box(0,24,W,1.4,C.lime);
    const [kpp,ciss]=await Promise.all([img("/roster/logo-kpp.jpg"),img("/roster/logo-ciss.jpg")]);
    const logo=(im,x,right)=>{if(!im)return;const h=13,w=h*im.r,px=right?x-w-4:x;box(px,4.5,w+4,h+2,C.white,2);d.addImage(im.data,"JPEG",px+2,5.5,w,h)};
    logo(kpp,8,false);logo(ciss,W-8,true);
    text(title,W/2,9.5,{size:15,color:C.white,bold:true,align:"center"});text(sub,W/2,17,{size:8.5,color:C.lime,bold:true,align:"center"})};
  const footer=()=>{box(0,H-7,W,7,C.dark);text("KPP Mining · Integrated People Dashboard",8,H-3.5,{size:7,color:C.white});
    text("Dicetak "+new Date().toLocaleString("id-ID",{dateStyle:"long",timeStyle:"short"}),W-8,H-3.5,{size:7,color:C.white,align:"right"})};
  return{d,W,H,box,text,header,footer}}

const ST={"Belum test":["#fecaca","#7f1d1d"],"Belum ada keterangan":["#fde68a","#713f12"],"Terjadwal test":["#fed7aa","#7c2d12"],"Lulus, belum terbit":["#fed7aa","#7c2d12"],"Lulus & terbit":["#bbf7d0","#14532d"],"Tidak lulus":["#fecaca","#7f1d1d"]};

/* rows: daftar pengajuan; note: keterangan filter */
async function simper(rows,note,statuses,name){
  const p=await start("portrait"),{d,W,H,box,text,header,footer}=p;
  await header("PENGAJUAN TEST PRAKTEK SIMPER","DAFTAR PESERTA"+(note?" · "+note.toUpperCase():""));
  const M=8,CW=W-M*2,n=rows.length;
  const kpis=[["TOTAL PENGAJUAN",n,C.teal],...[["Belum test","#dc2626"],["Belum ada keterangan","#f59e0b"],["Lulus, belum terbit","#ea580c"]].map(([s,c])=>[s.toUpperCase(),rows.filter(x=>x.status===s).length,c])];
  const kw=(CW-3*(kpis.length-1))/kpis.length;
  kpis.forEach(([lb,v,c],i)=>{const x=M+i*(kw+3);box(x,29,kw,15,C.soft,1.5,C.line);box(x,29,1.4,15,c);
    text(lb,x+4,33,{size:6.5,color:C.mu,bold:true,max:kw-6});text(v,x+4,39.5,{size:14,bold:true});
    if(i)text((n?(v/n*100).toFixed(1).replace(".",","):"0,0")+"%",x+kw-3,39.5,{size:8,color:C.mu,align:"right"})});
  const other=statuses.map(s=>[s,rows.filter(x=>x.status===s).length]).filter(([s,v])=>v&&!["Belum test","Belum ada keterangan","Lulus, belum terbit"].includes(s));
  if(other.length)text("Status lain: "+other.map(([s,v])=>s+" "+v).join(" · "),M,47,{size:7,color:C.mu,max:CW});

  const notes=rows.map((x,i)=>x.cat?`${i+1}. ${x.nama}: ${x.cat}`:"").filter(Boolean);
  const two=n>80, shownNotes=notes.slice(0,8), noteH=notes.length?6+shownNotes.length*3.3+(notes.length>8?3.3:0):0;
  const top=50,bottom=H-10-noteH,per=two?Math.ceil(n/2):n,rh=Math.min(6,(bottom-top-6)/Math.max(per,1)),fs=Math.max(4.5,Math.min(7.5,rh*2));
  const gap=4,tw=two?(CW-gap)/2:CW,cols=[["NO",.04],["NAMA",.26],["NRP",.13],["JABATAN",.1],["UNIT DIAJUKAN",.3],["STATUS",.17]];
  for(let t=0;t<(two?2:1);t++){const x0=M+t*(tw+gap),part=rows.slice(t*per,(t+1)*per);
    box(x0,top,tw,6,C.teal,1);let x=x0;for(const [h,f] of cols){text(h,x+1.2,top+3,{size:6.3,color:C.white,bold:true,max:f*tw-2});x+=f*tw}
    part.forEach((r,i)=>{const y=top+6+i*rh,no=t*per+i+1,cy=y+rh/2;if(i%2)box(x0,y,tw,rh,C.soft);box(x0,y+rh-.1,tw,.1,C.line);
      let cx=x0;const cell=(v,f,o={})=>{text(v,cx+1.2,cy,{size:fs,max:f*tw-2,...o});cx+=f*tw};
      cell(no+(r.cat?"*":""),.04,{color:C.mu});cell(r.nama,.26,{bold:true});cell(r.nrp,.13);cell(r.jab,.1);cell(r.unit.join(", "),.3);
      const [bg,fg]=ST[r.status]||[C.soft,C.ink];box(cx+.6,y+rh*.12,.17*tw-1.2,rh*.76,bg,Math.min(1.4,rh*.3));cell(r.status,.17,{color:fg,bold:true,size:fs-.5})})}
  if(notes.length){let y=top+6+per*rh+5;text("* CATATAN",M,y,{size:7,bold:true,color:C.teal});
    for(const s of shownNotes){y+=3.3;text(s,M,y,{size:6.5,max:CW})}
    if(notes.length>8)text(`+ ${notes.length-8} catatan lain (lihat aplikasi)`,M,y+3.3,{size:6.5,color:C.mu})}
  footer();d.save(name)}

const FILL={S1:["#cdebd3",C.ink],S2:["#d6dcea",C.ink],E:["#dc4c4c",C.white],I:["#f8c98f",C.ink],IN:["#0e9f8e",C.white]};
/* r: {bulan, days:[{n,huruf,minggu}], ops:[{nama,cells:[{kode,in}]}]} */
async function roster(r,name){
  const p=await start("landscape"),{d,W,H,box,text,header,footer}=p;
  await header("ROSTER OPERATOR FORKLIFT & MERLO","PERIODE "+r.bulan.toUpperCase());
  const M=8,CW=W-M*2,n=r.days.length,k=r.ops.length,noW=7,nmW=46,totW=9,dw=(CW-noW-nmW-totW*2)/n;
  const rows=k*2+10, rh=Math.min(7,(H-25.4-40)/rows),fs=Math.max(4.5,Math.min(8,rh*1.3));let y=30;
  const cell=(x,w,v,bg,fg,{bold=true,left=false,size=fs,h=rh}={})=>{box(x,y,w,h,bg,0,C.line);text(v,left?x+1.5:x+w/2,y+h/2,{size,color:fg,bold,align:left?"left":"center",max:w-1})};
  const dx=i=>M+noW+nmW+i*dw, navy="#1b2a49";
  cell(M,noW,"NO",navy,"#c8a24a",{h:rh*2});cell(M+noW,nmW,"NAMA OPERATOR",navy,"#c8a24a",{h:rh*2,left:true});
  r.days.forEach((t,i)=>cell(dx(i),dw,t.huruf,t.minggu?"#a8323e":navy,C.white));cell(dx(n),totW*2,"TOTAL",navy,C.white);y+=rh;
  r.days.forEach((t,i)=>cell(dx(i),dw,t.n,t.minggu?"#a8323e":navy,C.white));cell(dx(n),totW,"S1",navy,C.white);cell(dx(n)+totW,totW,"S2",navy,C.white);y+=rh;
  const line=(no,label,values,bg,fg,totals=["",""])=>{cell(M,noW,no,bg,fg,{bold:false});cell(M+noW,nmW,label,bg,fg,{left:true});
    values.forEach(([v,b,f],i)=>cell(dx(i),dw,v,b||bg,f||fg));totals.forEach((v,j)=>cell(dx(n)+j*totW,totW,v,bg,fg));y+=rh};
  r.ops.forEach((o,i)=>line(i+1,o.nama,o.cells.map(c=>{const f=FILL[c.in?"IN":c.kode];return[c.in?"IN":c.kode,...(f||[])]}),C.white,C.ink,[o.cells.filter(c=>c.kode==="S1").length,o.cells.filter(c=>c.kode==="S2").length]));
  const sum=(label,fn,bg,fg)=>line("",label,r.days.map((_,i)=>[r.ops.filter(o=>fn(o.cells[i])).length||"–"]),bg,fg);
  sum("SHIFT I",c=>c.kode==="S1",...FILL.S1);sum("SHIFT II",c=>c.kode==="S2",...FILL.S2);sum("CUTI",c=>c.kode==="I",...FILL.I);sum("OFF",c=>c.kode==="E",...FILL.E);
  sum("TOTAL",c=>c.kode,navy,C.white);sum("INDUKSI (IN)",c=>c.in,...FILL.IN);
  cell(M,CW,"PENANDA INDUKSI (OTOMATIS) — IN muncul di hari kerja pertama (bukan OFF) setelah rangkaian cuti berakhir",FILL.IN[0],C.white,{left:true});y+=rh;
  r.ops.forEach((o,i)=>line(i+1,o.nama,o.cells.map(c=>c.in?["IN",...FILL.IN]:[""]),C.white,C.ink));
  y+=4;let x=M;text("KETERANGAN WARNA",x,y+2,{size:7,bold:true});x+=31;
  for(const [c,l] of [["S1","SHIFT I"],["S2","SHIFT II"],["E","OFF"],["I","CUTI"],["IN","INDUKSI SETELAH CUTI"]]){box(x,y,8,4,FILL[c][0],1);text(c,x+4,y+2,{size:6.5,color:FILL[c][1],bold:true,align:"center"});text(l,x+10,y+2,{size:7});x+=14+d.getTextWidth(l)}
  y+=8;const room=Math.min(30,H-10-y);
  if(room>12){const pics=(await Promise.all([1,2,3].map(i=>img(`/roster/poster-${i}.jpg`)))).filter(Boolean);
    let h=room;const total=pics.reduce((a,q)=>a+q.r,0);if(total*h+8>CW)h=(CW-8)/total;let px=(W-(total*h+4*(pics.length-1)))/2;
    for(const q of pics){d.addImage(q.data,"JPEG",px,y,q.r*h,h);px+=q.r*h+4}}
  footer();d.save(name)}
window.CETAK={simper,roster};
})();
