import { zipSync, strToU8 } from 'fflate';
import { cashBalance, excelDate } from './cash-import.js';

export const LEDGER_HEADERS = ['Tanggal','Jenis','Keterangan','Kategori','Nominal (Rp)','Anggota','Periode Iuran','Pencatat','Catatan','ID Transaksi'];
const text = v => String(v ?? '').trim();
const norm = v => text(v).toLocaleLowerCase('id-ID');
const identity = t => JSON.stringify([t.date,t.type,t.title,t.category,t.amount,t.memberId||'',t.duesPeriod||t.duesMonth||'',t.recordedBy||'',t.note||'']);
const col = n => { let s=''; for(n++;n;n=Math.floor((n-1)/26)) s=String.fromCharCode(65+(n-1)%26)+s; return s; };
export function ledgerRows(state) {
 return [...state.transactions].sort((a,b)=>a.date.localeCompare(b.date)).map(t=>[t.date,t.type==='income'?'Pemasukan':'Pengeluaran',t.title,t.category,t.amount,state.members.find(m=>m.id===t.memberId)?.name||'',t.duesPeriod||t.duesMonth||'',t.recordedBy||'',t.note||'',t.id]);
}
function parseDate(value) {
 if(typeof value==='number'||/^\d+(\.\d+)?$/.test(text(value))) return excelDate(value);
 const s=text(value);
 if(!/^20\d{2}-\d{2}-\d{2}$|^2100-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s) throw Error('Tanggal harus tanggal Excel atau YYYY-MM-DD yang valid (2000–2100).');
 return s;
}
// New imports append to the current wallet; existing transactions/settings stay intact.
export function previewLedgerImport(sheet, state, {formulaCells=[], makeId=()=>crypto.randomUUID()}={}) {
 const required=LEDGER_HEADERS.slice(0,5), map={}; let headerRow=0;
 for(let r=1;r<=10;r++) {
  const found={};for(let c=0;c<20;c++){const v=text(sheet[col(c)+r]);if(LEDGER_HEADERS.includes(v)){if(found[v])throw Error(`Header ${v} berulang.`);found[v]=col(c);}}
  if(required.every(h=>found[h])) {Object.assign(map,found);headerRow=r;break;}
 }
 if(!headerRow) throw Error('Tab Transaksi harus memuat header Tanggal, Jenis, Keterangan, Kategori, dan Nominal (Rp). Gunakan template FlexKas.');
 const rows=[...new Set(Object.keys(sheet).map(k=>Number(k.match(/\d+$/)?.[0])).filter(r=>r>headerRow))].sort((a,b)=>a-b);
 if(rows.length>10000)throw Error('Maksimal 10.000 baris per impor.');
 const formulas=new Set(formulaCells), known=new Map(state.transactions.map(t=>[t.id,t])), fingerprints=new Set(state.transactions.map(identity)), fileIds=new Set(), newTransactions=[], issues=[];
 let duplicates=0;
 for(const row of rows){
  const get=h=>sheet[(map[h]||'!')+row];
  if(!LEDGER_HEADERS.some(h=>text(get(h))))continue;
  try{
   if(Object.values(map).some(c=>formulas.has(c+row)))throw Error('Isi transaksi dengan nilai biasa, bukan rumus. Salin lalu Paste Values.');
   const type=norm(get('Jenis'))==='pemasukan'?'income':norm(get('Jenis'))==='pengeluaran'?'expense':'';
   if(!type)throw Error('Jenis harus Pemasukan atau Pengeluaran.');
   const raw=text(get('Nominal (Rp)')),amount=Number(raw);
   if(!/^\d+$/.test(raw)||!Number.isSafeInteger(amount)||amount<1||amount>100000000000)throw Error('Nominal harus angka rupiah bulat positif, contoh 10000 (tanpa Rp atau pemisah ribuan).');
   const title=text(get('Keterangan')),category=norm(get('Kategori'))==='iuran'?'Iuran':text(get('Kategori')),note=text(get('Catatan'));
   if(!title||title.length>1000)throw Error('Keterangan wajib diisi, maksimal 1.000 karakter.');
   if(!category||category.length>100)throw Error('Kategori wajib diisi, maksimal 100 karakter.');
   if(note.length>5000)throw Error('Catatan maksimal 5.000 karakter.');
   const t={id:text(get('ID Transaksi')),date:parseDate(get('Tanggal')),type,title,category,amount,note};
   const name=text(get('Anggota')),member=state.members.find(m=>norm(m.name)===norm(name)),period=text(get('Periode Iuran')),recorder=text(get('Pencatat'));
   if(name&&!member)throw Error('Anggota tidak dikenali. Pilih nama dari tab Anggota.');
   if(member)t.memberId=member.id;
   if(type==='income'&&category==='Iuran'){
    if(!member)throw Error('Pemasukan Iuran wajib memiliki Anggota.');
    if(state.duesFrequency==='weekly'){
     if(!state.duesPeriods?.some(p=>p.id===period))throw Error('Kode periode iuran tidak dikenali. Salin dari tab Periode Iuran.');
     t.duesPeriod=period;
    }else{if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(period))throw Error('Periode iuran bulanan harus YYYY-MM.');t.duesMonth=period;}
   }else if(period)throw Error('Periode Iuran hanya diisi untuk Pemasukan dengan kategori Iuran.');
   if(recorder){if(recorder.length>100)throw Error('Pencatat maksimal 100 karakter.');t.recordedBy=recorder;}
   if(t.id&&!/^[A-Za-z0-9_-]{1,100}$/.test(t.id))throw Error('ID Transaksi tidak valid. Untuk catatan baru, kosongkan kolom ID.');
   const fp=identity(t);
   if(t.id&&fileIds.has(t.id))throw Error('ID Transaksi berulang dalam file.');
   if(t.id)fileIds.add(t.id);
   if(t.id&&known.has(t.id)){
    if(identity(known.get(t.id))!==fp)throw Error('ID sudah ada tetapi isinya berubah. Edit transaksi melalui FlexKas, atau periksa file asal.');
    duplicates++;continue;
   }
   if(!t.id&&fingerprints.has(fp)){duplicates++;continue;}
   if(!t.id)t.id=makeId();
   if(known.has(t.id))throw Error('ID transaksi baru berulang. Pilih ulang file.');
   newTransactions.push(t);known.set(t.id,t);fingerprints.add(fp);
  }catch(error){issues.push(`Baris ${row}: ${error.message}`);}
 }
 if(issues.length)throw Error(`Impor belum bisa dilanjutkan. ${issues.slice(0,8).join('\n')}${issues.length>8?`\nDan ${issues.length-8} baris lain.`:''}`);
 if(!newTransactions.length&&!duplicates)throw Error('Tab Transaksi masih kosong. Isi catatan mulai di bawah header. Contoh di tab Petunjuk tidak ikut diimpor.');
 const next={...state,transactions:[...state.transactions,...newTransactions]};
 if(next.transactions.length>20000||new TextEncoder().encode(JSON.stringify(next)).length>2000000)throw Error('Data kas melewati kapasitas server. Kurangi jumlah atau panjang catatan.');
 if(cashBalance(next)<0)throw Error('Saldo akhir akan negatif. Periksa pemasukan dan pengeluaran sebelum impor.');
 const income=newTransactions.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),expense=newTransactions.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
 return {next,newTransactions,duplicates,income,expense,balance:cashBalance(next)};
}

const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const money=n=>({value:n,style:2});
const formula=(f,value)=>({formula:f,value,style:2});
const dateValue=s=>({value:Math.round((Date.parse(s)-Date.UTC(1899,11,30))/86400000),style:3});
// Small browser-native OOXML writer: no hosted service, macros, or executable formulas from user text.
export function createLedgerWorkbook(state,{template=false}={}){
 const transactions=template?[]:[...state.transactions].sort((a,b)=>a.date.localeCompare(b.date));
 const txRows=ledgerRows({...state,transactions}).map(r=>r.map((v,c)=>c===0?dateValue(v):c===4?money(v):v));
 const count=Math.max(10001,txRows.length+1), last=col(LEDGER_HEADERS.length-1);
 const sheets=[
  {name:'Transaksi',rows:[LEDGER_HEADERS,...txRows],widths:[15,18,35,20,20,18,20,18,45,40],filter:true,entry:true},
  {name:'Petunjuk',rows:[['Kolom / langkah','Ketentuan'],['1. Isi Transaksi','Satu baris = satu transaksi. Jangan ubah header. Tab ini dan contoh tidak diimpor.'],['Tanggal','Tanggal Excel atau YYYY-MM-DD. Contoh 2026-12-11.'],['Jenis','Pemasukan atau Pengeluaran.'],['Keterangan','Wajib: untuk apa atau dari mana uangnya.'],['Kategori','Wajib: Iuran, Donasi, Operasional, Konsumsi, atau kategori lain.'],['Nominal (Rp)','Wajib: rupiah bulat positif. Ketik 10000, bukan Rp10.000.'],['Anggota','Wajib untuk Iuran. Salin nama dari tab Anggota.'],['Periode Iuran','Wajib untuk Iuran. Salin kode dari tab Periode Iuran. Ini minggu tujuan, bukan selalu tanggal bayar.'],['Pencatat / Catatan','Opsional. Isi penanggung jawab dan rincian tambahan.'],['ID Transaksi','Kosongkan untuk transaksi baru. Jangan ubah ID pada hasil ekspor.'],['2. Simpan .xlsx','Maksimal 5 MB, 10.000 baris per impor. Rumus pada tab Transaksi harus dijadikan nilai biasa.'],['3. Tinjau dan simpan','Impor menambah transaksi. Data lama, anggota dan pengaturan iuran tetap. Duplikat identik dilewati.'],['Catatan yang mirip','Tanpa ID, semua rincian yang identik dianggap duplikat. Untuk dua pembayaran yang benar-benar berbeda, bedakan Catatan atau ID.'],['Rekap','Ringkasan dan Rekap Bulanan mengikuti nominal Transaksi. Saldo Awal pada Ringkasan adalah posisi awal ekspor, tidak diimpor.'],['Contoh (salin ke Transaksi)','Baris contoh ini tidak diimpor. Sesuaikan tanggal, nama, periode, dan nominal sebelum digunakan.'],...LEDGER_HEADERS.map((h,i)=>[h,['2026-12-11','Pemasukan',`Iuran ${state.members[0]?.name||'anggota'}`,'Iuran',5000,state.members[0]?.name||'',state.duesPeriods?.[0]?.id||'2026-12','','Bayar iuran minggu tujuan',''][i]])],widths:[26,100]},
  {name:'Anggota',rows:[['Nama anggota','Peran'],...state.members.map(m=>[m.name,m.role])],widths:[26,28]},
  {name:'Periode Iuran',rows:[['Kode periode','Mulai','Selesai'],...(state.duesPeriods||[]).map(p=>[p.id,dateValue(p.start),dateValue(p.end)])],widths:[24,18,18]},
 ];
 const inc=transactions.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),exp=transactions.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0),opening=template?0:state.openingBalance||0;
 sheets.push({name:'Ringkasan',rows:[['Rekap kas','Nominal (Rp)'],['Saldo awal',money(opening)],['Pemasukan',formula(`SUMIF(Transaksi!B2:B${count},"Pemasukan",Transaksi!E2:E${count})`,inc)],['Pengeluaran',formula(`SUMIF(Transaksi!B2:B${count},"Pengeluaran",Transaksi!E2:E${count})`,exp)],['Saldo akhir',formula('B2+B3-B4',opening+inc-exp)],['Jumlah transaksi',{formula:`COUNTA(Transaksi!A2:A${count})`,value:transactions.length}],['Cakupan',template?'Template kosong. Ringkasan menghitung sampai baris '+count:'Semua transaksi kas, tidak mengikuti filter layar.']],widths:[32,55]});
 const years=[...new Set([new Date().getFullYear(),...(state.duesPeriods||[]).map(p=>p.year),...transactions.map(t=>Number(t.date.slice(0,4)))])].filter(y=>y>=2000&&y<=2100).sort();
 const months=years.flatMap(y=>Array.from({length:12},(_,i)=>`${y}-${String(i+1).padStart(2,'0')}`));
 let rolling=opening;
 sheets.push({name:'Rekap Bulanan',rows:[['Bulan','Saldo awal','Pemasukan','Pengeluaran','Saldo akhir'],...months.map((m,i)=>{const input=transactions.filter(t=>t.date.startsWith(m)&&t.type==='income').reduce((s,t)=>s+t.amount,0),output=transactions.filter(t=>t.date.startsWith(m)&&t.type==='expense').reduce((s,t)=>s+t.amount,0);const r=i+2,begin=rolling;rolling+=input-output;const serial=Math.round((Date.parse(m+'-01')-Date.UTC(1899,11,30))/86400000),f=kind=>`SUMIFS(Transaksi!E2:E${count},Transaksi!B2:B${count},"${kind}",Transaksi!A2:A${count},">="&A${r},Transaksi!A2:A${count},"<"&EDATE(A${r},1))+SUMIFS(Transaksi!E2:E${count},Transaksi!B2:B${count},"${kind}",Transaksi!A2:A${count},TEXT(A${r},"yyyy-mm")&"*")`;return [{value:serial,style:4},i?formula(`E${r-1}`,begin):formula('Ringkasan!B2',begin),formula(f('Pemasukan'),input),formula(f('Pengeluaran'),output),formula(`B${r}+C${r}-D${r}`,rolling)];})],widths:[18,23,23,23,23]});
 const files={},put=(name,body)=>files[name]=strToU8(body),ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 put('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
 put('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
 put('xl/workbook.xml',`<workbook xmlns="${ns}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets><calcPr calcMode="autoNoTable" fullCalcOnLoad="1" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>`);
 put('xl/_rels/workbook.xml.rels',`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rStyle" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
 put('xl/styles.xml',`<styleSheet xmlns="${ns}"><numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;Rp&quot; #,##0"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd"/><numFmt numFmtId="166" formatCode="yyyy-mm"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Helvetica Neue"/><color rgb="FF233B50"/></font><font><b/><sz val="10"/><name val="Helvetica Neue"/><color rgb="FFFFFFFF"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF233B50"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="5"><xf fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center" wrapText="1"/></xf><xf fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" horizontal="center" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="center" horizontal="right"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="center"/></xf><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
 for(const [i,s] of sheets.entries()){
  const rows=s.rows.map((row,r)=>`<row r="${r+1}" ht="${r? (s.name==='Petunjuk'?42:22):30}" customHeight="1">${row.map((value,c)=>{const obj=value&&typeof value==='object'?value:{value},v=obj.value,style=r===0?1:obj.style||0,ref=col(c)+(r+1);return obj.formula?`<c r="${ref}" s="${style}"><f>${xml(obj.formula)}</f><v>${v}</v></c>`:typeof v==='number'?`<c r="${ref}" s="${style}"><v>${v}</v></c>`:`<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;}).join('')}</row>`).join('');
  put(`xl/worksheets/sheet${i+1}.xml`,`<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="22"/><cols>${s.widths.map((w,c)=>`<col min="${c+1}" max="${c+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${s.filter?`<autoFilter ref="A1:${last}${Math.max(2,s.rows.length)}"/>`:''}${s.entry?`<dataValidations count="2"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Jenis transaksi" error="Pilih Pemasukan atau Pengeluaran." sqref="B2:B${count}"><formula1>&quot;Pemasukan,Pengeluaran&quot;</formula1></dataValidation><dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" error="Isi angka rupiah bulat positif." sqref="E2:E${count}"><formula1>1</formula1><formula2>100000000000</formula2></dataValidation></dataValidations>`:''}<pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0" footer="0"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`);
 }
 return zipSync(files,{level:6});
}
