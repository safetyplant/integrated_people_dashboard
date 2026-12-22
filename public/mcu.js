/* Baca scan MCU (PDF / foto) -> pratinjau untuk validasi -> simpan. Seluruh pembacaan terjadi di browser. */
(()=>{
const num=s=>parseFloat(String(s).replace(",","."));
const MON={jan:1,feb:2,mar:3,apr:4,mei:5,may:5,jun:6,jul:7,agu:8,agt:8,aug:8,sep:9,okt:10,oct:10,nov:11,des:12,dec:12};
function toDate(d,m,y){const mm=/^\d+$/.test(m)?+m:MON[m.slice(0,3).toLowerCase()];let yy=+y;if(yy<100)yy+=2000;
  const t=new Date(Date.UTC(yy,mm-1,+d));return mm&&t.getUTCMonth()===mm-1?t.toISOString().slice(0,10):""}
const STOP="(?=\\s{3,}|\\s+(?:NRP|Nama|Jabatan|Departemen|Dept|Perusahaan|Lokasi|Lama|Status|No\\.|Tgl|Tanggal|Red Star|Mes)\\b|$)";

/* Teks -> data terstruktur. Temuan dari kesimpulan dokter dicentang; yang hanya ada di lembar lab tidak dicentang. */
function parse(text){
  const T=String(text).replace(/\r/g,"").replace(/[ \t]+/g," ");
  const g=(re,i=1)=>{const m=re.exec(T);return m?m[i].trim():""};
  const field=label=>g(new RegExp("(?:^|[^A-Za-z])(?:"+label+")\\s*:\\s*([^\\n:]+?)"+STOP,"im"));
  const o={warn:[],tem:[]};
  o.id=g(/\bNRP\s*:\s*([A-Z]{0,4}[-.]?[A-Z]{0,4}\d[A-Z0-9.\-]*)/i).toUpperCase();
  o.nama=field("Nama Karyawan|Nama Lengkap|Nama").replace(/^\(|\)$/g,"");
  o.jab=field("Jabatan"); o.dept=field("Departemen"); o.lok=field("Lokasi Kerja");
  o.umur=g(/Umur[^:\n]*:\s*(?:[LP]\s*[\/(]\s*\(?\s*)?(\d{2})\b/i)||g(/\b(\d{2})\s*Th(?:n)?\b/i);
  const tm=/(?:Tanggal|Tgl\.?)\s*MCU\s*:?\s*(\d{1,2})\s*[-\/ ]\s*(\d{1,2}|[A-Za-z]{3,9})\s*[-\/ ]\s*(\d{2,4})/i.exec(T);
  o.tgl=tm?toDate(tm[1],tm[2],tm[3]):"";
  o.kl=g(/(Klinik[^,\n]{0,30}?Medi[ck]a)/i)||g(/\b((?:Klinik|RS|Rumah Sakit) [A-Z][^,\n:]{3,40})/);

  const st=g(/STATUS\s*(?:FITNESS|KELAIKAN)\s*:\s*([^\n]+)/i).toUpperCase();
  o.statusAsli=st;
  o.kes=!st?"":/TEMPORAR|SEMENTARA|UNFIT|TIDAK FIT/.test(st)?"Tidak fit sementara":/RESTRI|PEMBATASAN/.test(st)?"Fit dengan pembatasan":/NOTE|CATATAN/.test(st)?"Fit dengan catatan":/\bFIT\b/.test(st)?"Fit":"";
  o.saran=g(/Saran\s*:\s*([\s\S]+?)(?=\n\s*RUJUKAN|\n\s*USIA|\n\s*Klinik|$)/i).replace(/TINDAKAN DIREKOMENDASIKAN\s*:?/i,"").replace(/\s*\n\s*/g," ").replace(/ {2,}/g," ").trim().slice(0,400);

  // blok kesimpulan pada resume
  // label "KESIMPULAN POKOK" tercetak di tengah blok, sehingga baris "Fisik:/Lab:" bisa berada di atasnya
  const k=g(/((?:Fisik\s*:|KESIMPULAN POKOK)[\s\S]+?)(?=TINDAKAN|STATUS FITNESS|\n\s*Saran\s*:|$)/,1).replace(/KESIMPULAN POKOK\s*:?/,"").replace(/\s*\n\s*/g," ");
  const found=new Map();
  const add=(name,cat,sev,val,sure=true)=>{const x=found.get(name);
    if(x){if(val&&!x.vals.includes(val))x.vals.push(val);if(["Ringan","Sedang","Berat"].indexOf(sev)>["Ringan","Sedang","Berat"].indexOf(x.sev))x.sev=sev;x.on=x.on||sure}
    else found.set(name,{name,cat,sev,vals:val?[val]:[],on:sure})};

  /* ambang tingkat mengikuti tabel KKR yang tercetak pada laporan MCU (indikator sedang / berat) */
  const lab=(key,v,sure)=>{const n=num(v);if(!isFinite(n))return false;const K=key.toUpperCase();
    const lv=(mid,hi)=>n>hi?"Berat":n>mid?"Sedang":"Ringan";
    if(/BSN|GDP|PUASA/.test(K))add("Gula darah tinggi","Metabolik",lv(100,126),"GDP "+v,sure);
    else if(/SGOT|\bAST\b/.test(K))add("Fungsi hati (SGOT) meningkat","Hati",lv(40,85),"SGOT "+v,sure);
    else if(/SGPT|\bALT\b/.test(K))add("Fungsi hati (SGPT) meningkat","Hati",lv(41,85),"SGPT "+v,sure);
    else if(/LDL/.test(K))add("Kolesterol / trigliserida tinggi","Metabolik",lv(100,200),"LDL "+v,sure);
    else if(/TRIG|\bTG\b/.test(K))add("Kolesterol / trigliserida tinggi","Metabolik",lv(150,200),"TG "+v,sure);
    else if(/CHOL|KOLESTEROL|\bCT\b/.test(K))add("Kolesterol / trigliserida tinggi","Metabolik",lv(200,250),"Kol "+v,sure);
    else if(/URAT|\bUA\b/.test(K))add("Asam urat tinggi","Metabolik",lv(8,8.5),"AU "+v,sure);
    else if(/CREAT|KREAT/.test(K))add("Ureum / kreatinin tinggi","Ginjal",lv(1.2,1.49),"Kreatinin "+v,sure);
    else if(/UREUM|BUN/.test(K))add("Ureum / kreatinin tinggi","Ginjal","Sedang","Ureum "+v,sure);
    else return false;
    return true};

  for(const m of k.matchAll(/([A-Za-z][A-Za-z0-9 \-\/]{0,28}?)\s+(Meningkat|Menurun)\s*:?\s*([\d]+(?:[.,]\d+)?)/gi)){
    const key=m[1].trim(),up=/meningkat/i.test(m[2]);
    if(!(up&&lab(key,m[3],true)))add(key+" "+m[2].toLowerCase(),"Laboratorium","Sedang",m[3],true)}

  const bmi=g(/BMI\s*[=:]?\s*(\d{2}[.,]\d+)/i);
  const fisik=g(/KESIMPULAN FISIK\s*:\s*([^\n]+)/i)||g(/Fisik\s*:\s*([^\n]+?)(?=\s*Lab\s*:|\n|$)/i);
  if(/OBES/i.test(fisik)||num(bmi)>=30)add("Obesitas (IMT ≥ 30)","Metabolik","Sedang",bmi&&"IMT "+bmi,true);
  else if(/OVER ?WEIGHT/i.test(fisik))add("Kelebihan berat badan (overweight)","Metabolik","Ringan",bmi&&"IMT "+bmi,true);
  const rest=fisik.replace(/OVER ?WEIGHT|OBESITAS|OBES\w*( (I+|[12]))?/gi,"").replace(/^[\s,;+&\/-]+|[\s,;+&\/-]+$/g,"");
  if(/[A-Za-z]{3}/.test(rest)&&!/^(normal|dbn|dalam batas normal|fit)\b/i.test(rest))add("Pemeriksaan fisik: "+rest.slice(0,80),"Fisik","Ringan","",true);

  const tn=/Tensi\s*:?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i.exec(T);
  if(tn&&(+tn[1]>=140||+tn[2]>=90))add("Tekanan darah tinggi","Kardiovaskular",+tn[1]>=160||+tn[2]>=100?"Berat":"Sedang",tn[1]+"/"+tn[2],true);

  const exam=(re,name,cat)=>{const m=re.exec(k);if(m){const v=m[1].trim();if(v&&!/^(normal|no ?test|n\/?a|negatif|dbn|-)/i.test(v))add(name,cat,"Sedang",v.slice(0,70),true)}};
  exam(/\bRO\s*:\s*([^,]+)/,"Kelainan rontgen thorax","Respirasi");
  exam(/\bEKG\s*:\s*([^,]+)/i,"Kelainan EKG","Kardiovaskular");
  exam(/\bAudio\w*\s*:\s*([^,]+)/i,"Gangguan pendengaran","Sensorik");
  exam(/\bSpiro\w*\s*:\s*([^,]+)/i,"Gangguan fungsi paru","Respirasi");
  if(/Drugs\s*:\s*Positi/i.test(k))add("Tes narkoba positif","Narkoba","Berat","",true);

  // lembar laboratorium (pembanding)
  const row=(re,key,limit)=>{const m=re.exec(T);if(m&&num(m[1])>limit)lab(key,m[1],false)};
  row(/Glukosa Darah Puasa\s*:?[ +*]*([\d.,]+)/i,"GDP",100);
  row(/\(SGOT\)\s*:?[ +*]*([\d.,]+)/i,"SGOT",40);
  row(/\(SGPT\)\s*:?[ +*]*([\d.,]+)/i,"SGPT",45);
  row(/Kolesterol Total\s*:?[ +*]*([\d.,]+)/i,"CHOL",200);
  row(/Trigliserida\s*:[ +*]*([\d.,]+)/i,"TRIG",150);
  row(/Asam Urat\s*:[ +*]*([\d.,]+)/i,"URAT",7);
  row(/Kreatinin\s*:[ +*]*([\d.,]+)/i,"KREAT",1.5);
  const ur=/Glu[ck]osa Urine?\s*:[ +*]*Positi[fv] ?(\d)?/i.exec(T);
  if(ur){add("Glukosa urine positif","Metabolik","Sedang",ur[1]?"+"+ur[1]:"",false);
    if(/Redu\s*:\s*Negati/i.test(k))o.warn.push("Data tidak konsisten: resume menulis Redu Negatif, tetapi lembar laboratorium menulis Glukosa Urine Positif"+(ur[1]?" "+ur[1]:"")+". Konfirmasi ke klinik.")}

  o.tem=[...found.values()].map(x=>({f:(x.name+(x.vals.length?" – "+x.vals.join(", "):"")).slice(0,160),cat:x.cat,sev:x.sev,on:x.on}));
  for(const [key,label] of [["id","NRP"],["nama","Nama"],["jab","Jabatan"],["tgl","Tanggal MCU"],["kes","Status fitness"]])if(!o[key])o.warn.push(label+" tidak terbaca. Isi manual.");
  return o}
globalThis.MCU={parse};
if(typeof document==="undefined")return;

/* ---------- pembacaan file ---------- */
let S=null,msg="",busy="",doc=null,pageNo=1,pageImg="";
const paint=()=>{const el=document.getElementById("scan");if(el)el.innerHTML=html()};
const script=src=>new Promise((ok,no)=>{if(window.Tesseract)return ok();const s=document.createElement("script");s.src=src;s.onload=ok;s.onerror=()=>no(new Error("Gagal memuat OCR"));document.head.appendChild(s)});
async function ocrWorker(){await script("/vendor/ocr/tesseract.min.js");
  return Tesseract.createWorker(["ind","eng"],1,{workerPath:"/vendor/ocr/worker.min.js",corePath:"/vendor/ocr",langPath:"/vendor/ocr",workerBlobURL:false})}
function lines(items){const rows=[];
  for(const it of items){if(!it.str.trim())continue;const x=it.transform[4],y=it.transform[5];let r=rows.find(r=>Math.abs(r.y-y)<3.5);if(!r)rows.push(r={y,c:[]});r.c.push({x,w:it.width,s:it.str})}
  return rows.sort((a,b)=>b.y-a.y).map(r=>{let out="",end=null;for(const c of r.c.sort((a,b)=>a.x-b.x)){if(end!==null){const gap=c.x-end;out+=gap>18?"   ":gap>1?" ":""}out+=c.s;end=c.x+c.w}return out}).join("\n")}
async function render(page,width){const v0=page.getViewport({scale:1}),v=page.getViewport({scale:width/v0.width}),c=document.createElement("canvas");c.width=v.width;c.height=v.height;
  await page.render({canvasContext:c.getContext("2d"),viewport:v}).promise;return c}
async function show(n){if(!doc)return;pageNo=Math.min(Math.max(1,n),doc.numPages);pageImg=(await render(await doc.getPage(pageNo),900)).toDataURL("image/jpeg",.85);paint()}
const OCR_MAX=8;
async function readFile(f){
  if(f.size>25e6)throw new Error("Ukuran file maksimal 25 MB");
  if(/^image\//.test(f.type)){busy="Membaca foto dengan OCR…";paint();const w=await ocrWorker();try{const r=await w.recognize(f);
      pageImg=await new Promise(ok=>{const fr=new FileReader;fr.onload=()=>ok(fr.result);fr.readAsDataURL(f)});return{text:r.data.text,note:"Dibaca dengan OCR. Periksa setiap angka."}}finally{await w.terminate()}}
  const pdfjs=await import("/vendor/pdf.min.mjs");pdfjs.GlobalWorkerOptions.workerSrc="/vendor/pdf.worker.min.mjs";
  doc=await pdfjs.getDocument({data:new Uint8Array(await f.arrayBuffer()),standardFontDataUrl:"/vendor/fonts/",isEvalSupported:false}).promise;
  const parts=[],scan=[];
  for(let i=1;i<=doc.numPages;i++){busy=`Membaca halaman ${i} dari ${doc.numPages}…`;paint();const p=await doc.getPage(i),t=lines((await p.getTextContent()).items);parts[i-1]=t;if(t.replace(/\s/g,"").length<40)scan.push(i)}
  const todo=scan.slice(0,OCR_MAX);
  const read=[];
  if(todo.length){const w=await ocrWorker();try{for(const i of todo){busy=`OCR halaman scan ${i} dari ${doc.numPages}…`;paint();const t=(await w.recognize(await render(await doc.getPage(i),1800))).data.text;parts[i-1]=t;if(t.replace(/\s/g,"").length>=40)read.push(i)}}finally{await w.terminate()}}
  let note=read.length?`Halaman ${read.join(", ")} berupa gambar dan dibaca dengan OCR. Periksa angkanya.`:"";
  if(scan.length>OCR_MAX)note+=` Halaman ${scan.slice(OCR_MAX).join(", ")} tidak dibaca.`;
  await show(parts.findIndex(t=>/KESIMPULAN POKOK|STATUS FITNESS/i.test(t||""))+1||1);
  return{text:parts.join("\n"),note}}

window.scanFile=async input=>{const f=input.files[0];if(!f||busy)return;S=null;msg="";doc=null;pageImg="";busy="Menyiapkan…";paint();
  try{const r=await readFile(f);const o=parse(r.text);if(r.note)o.warn.unshift(r.note);
    const j=JOBS.find(j=>j.toLowerCase()===o.jab.toLowerCase());o.jab=j||o.jab.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
    if(o.kl)o.kl=o.kl.replace(/\s+/g," ");
    S={...o,file:f.name,text:r.text,kasus:"",dx:"",kond:"Terkontrol"}}
  catch(e){msg="Gagal membaca file: "+e.message}
  busy="";paint()};
window.scanSet=(k,v)=>{S[k]=v;if(k==="id"||k==="kasus"||k==="tgl")paint()};
window.scanTem=(i,k,v)=>{S.tem[i][k]=v};
window.scanAdd=()=>{S.tem.push({f:"",cat:"",sev:"Ringan",on:true});paint()};
window.scanPage=d=>show(pageNo+d);
window.scanCancel=()=>{S=null;msg="";doc=null;pageImg="";paint()};
window.scanSave=async()=>{if(busy||!S)return;
  const id=S.id.trim().toUpperCase(),tem=S.tem.filter(t=>t.on&&t.f.trim());
  if(!id||!S.nama.trim()||!S.jab.trim()||!S.tgl||!S.kes){msg="Lengkapi NRP, Nama, Jabatan, Tanggal MCU, dan Kesimpulan sebelum menyimpan.";return paint()}
  busy="Menyimpan…";msg="";paint();
  try{await api("POST","/api/health/mcu-scan",{karyawan:{id,nama:S.nama,jab:S.jab,umur:S.umur,lok:S.lok},mcu:{id,st:"Sudah",d:S.tgl,kl:S.kl,kes:S.kes},
      temuan:tem.map(t=>({id,f:t.f,cat:t.cat,sev:t.sev,d:S.tgl})),kasus:S.kasus?{id,kat:S.kasus,dx:S.dx,kond:S.kond}:null});
    msg=`Tersimpan: ${S.nama} (${id}), MCU ${S.kes}, ${tem.length} temuan. Sudah tampil di Dashboard, Pelaksanaan MCU, dan Temuan MCU.`;S=null;doc=null;pageImg="";await reload()}
  catch(e){if(e.message!=="auth")msg="Gagal menyimpan: "+e.message}
  busy="";paint()};

function html(){
  const inp=(k,lb,type="text")=>`<div><label>${lb}</label><input type="${type}" value="${esc(S[k])}" onchange="scanSet('${k}',this.value)"${!S[k]&&["id","nama","jab","tgl"].includes(k)?' style="border-color:#dc2626"':""}></div>`;
  const head=`<div class="card"><h3>Unggah scan MCU</h3><p style="color:var(--mu);margin:0 0 8px">PDF atau foto (JPG/PNG) hasil MCU satu karyawan. File dibaca di perangkat ini dan tidak diunggah ke server. Data baru disimpan setelah Anda memeriksa pratinjau.</p>
  <label class="bt" style="display:inline-block;color:#fff;margin:0">Pilih file<input type="file" accept="application/pdf,image/png,image/jpeg" hidden onchange="scanFile(this)"></label> <span class="ms" role="status">${esc(busy)}</span>${msg?`<p role="status"><b>${esc(msg)}</b></p>`:""}</div>`;
  if(!S)return head;
  const old=E.find(e=>e.id===S.id.trim().toUpperCase());
  const notes=[...S.warn];
  if(old&&old.mcu.d&&S.tgl&&iso(old.mcu.d)>S.tgl)notes.push("Karyawan ini sudah punya MCU yang lebih baru ("+fd(old.mcu.d)+"). Status MCU tidak akan ditimpa, hanya temuan yang ditambahkan.");
  return head+`<div class="card"><h3>Pratinjau & validasi: ${esc(S.file)}</h3>
  ${notes.map(w=>`<p class="warn">⚠ ${esc(w)}</p>`).join("")}
  <div class="scg"><div>
   <p><b>Data karyawan</b> ${old?'<span class="pl pl-y">sudah terdaftar, akan diperbarui</span>':'<span class="pl pl-g">karyawan baru</span>'}</p>
   <div class="fm">${inp("id","NRP / ID")}${inp("nama","Nama")}${inp("jab","Jabatan")}${inp("umur","Umur","number")}${inp("lok","Lokasi kerja")}</div>
   <p><b>Pelaksanaan MCU</b> ${S.statusAsli?`<span style="color:var(--mu)">— tertulis di laporan: ${esc(S.statusAsli)}</span>`:""}</p>
   <div class="fm">${inp("tgl","Tanggal MCU","date")}${inp("kl","Penyedia")}<div><label>Kesimpulan</label><select onchange="scanSet('kes',this.value)">${S.kes?"":"<option value=''>— pilih —</option>"}${opts(KES,S.kes)}</select></div></div>
   <p><b>Temuan MCU</b> <span style="color:var(--mu)">— yang dicentang akan disimpan</span></p>
   <div class="tw"><table class="plain" style="min-width:420px"><tr><th>Simpan</th><th>Temuan</th><th>Kategori</th><th>Tingkat</th></tr>${S.tem.map((t,i)=>`<tr><td><input type="checkbox" style="width:auto"${t.on?" checked":""} onchange="scanTem(${i},'on',this.checked)" aria-label="Simpan temuan"></td><td><input value="${esc(t.f)}" onchange="scanTem(${i},'f',this.value)"></td><td><input value="${esc(t.cat)}" onchange="scanTem(${i},'cat',this.value)" style="min-width:100px"></td><td><select onchange="scanTem(${i},'sev',this.value)" style="min-width:90px">${opts(["Ringan","Sedang","Berat"],t.sev)}</select></td></tr>`).join("")||'<tr><td colspan="4">Tidak ada temuan terbaca</td></tr>'}</table></div>
   <p><button class="bt w" onclick="scanAdd()">+ Tambah temuan</button></p>
   ${S.saran?`<p style="color:var(--mu)"><b>Saran dokter:</b> ${esc(S.saran)}</p>`:""}
   <div class="fm"><div><label>Daftarkan sebagai kasus sakit</label><select onchange="scanSet('kasus',this.value)"><option value="">Tidak</option>${opts(["Kronis","Kritis"],S.kasus)}</select></div>${S.kasus?inp("dx","Diagnosis (dari dokter)")+`<div><label>Kondisi</label><select onchange="scanSet('kond',this.value)">${opts(KOND,S.kond)}</select></div>`:""}</div>
   <p><button class="bt" onclick="scanSave()"${busy?" disabled":""}>Simpan ke database</button> <button class="bt w" onclick="scanCancel()">Batal</button></p>
  </div><div>${pageImg?`${doc?`<p><button class="bt w" onclick="scanPage(-1)">‹</button> Halaman ${pageNo} / ${doc.numPages} <button class="bt w" onclick="scanPage(1)">›</button></p>`:""}<img src="${pageImg}" alt="Halaman dokumen MCU" style="width:100%;border:1px solid var(--bd);border-radius:8px;background:#fff">`:""}
   <details><summary>Lihat teks yang terbaca</summary><pre style="white-space:pre-wrap;font-size:11px;max-height:300px;overflow:auto">${esc(S.text)}</pre></details></div></div></div>`}
globalThis.MCU.html=html;
})();
