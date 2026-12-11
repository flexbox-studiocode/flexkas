import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {initialTeam} from '../src/team.js';
import {LEDGER_HEADERS,previewLedgerImport,createLedgerWorkbook,ledgerRows} from '../src/excel-ledger.js';
function sheet(rows){const cells={};[LEDGER_HEADERS,...rows].forEach((r,i)=>r.forEach((v,c)=>{cells[String.fromCharCode(65+c)+(i+1)]=v;}));return cells;}
const donation=(amount=10000,id='')=>['2026-12-11','Pemasukan','Donasi tim','Donasi',amount,'','','Fakhri','',id];
const spend=(amount=2000)=>['2026-12-11','Pengeluaran','Beli alat','Operasional',amount,'','','Fakhri','Nota disimpan',''];
test('append preserves history, roster, periods and balances; repeated import is a no-op',()=>{
 const s=initialTeam(),original=structuredClone(s);let counter=0;
 const p=previewLedgerImport(sheet([donation(),spend()]),s,{makeId:()=>`new-${++counter}`});
 assert.equal(p.income,10000);assert.equal(p.expense,2000);assert.equal(p.balance,8000);assert.deepEqual(s,original);
 assert.equal(p.next.members,s.members);assert.equal(p.next.duesPeriods,s.duesPeriods);
 const repeat=previewLedgerImport(sheet([donation(),spend()]),p.next);
 assert.equal(repeat.duplicates,2);assert.equal(repeat.newTransactions.length,0);assert.equal(repeat.balance,8000);
});
test('round trip retains IDs and allocations, ID edits fail instead of overwriting',()=>{
 const s=initialTeam();const r=donation(5000,'original');r[2]='Iuran Adit';r[3]='Iuran';r[5]='Adit';r[6]='2026-W01';
 const p=previewLedgerImport(sheet([r]),s);
 assert.equal(p.newTransactions[0].duesPeriod,'2026-W01');assert.equal(p.newTransactions[0].memberId,s.members[0].id);
 assert.equal(previewLedgerImport(sheet(ledgerRows(p.next)),p.next).duplicates,1);
 r[4]=6000;assert.throws(()=>previewLedgerImport(sheet([r]),p.next),/isinya berubah/);
});
test('all invalid rows abort; reject ambiguous currency, impossible dates, formulas, unknown member/period and negative closing',()=>{
 const s=initialTeam();
 for(const [index,value] of [[0,'2026-02-30'],[1,'Transfer'],[2,''],[4,'Rp10.000'],[4,-1],[4,1.5],[5,'Orang asing'],[6,'2026-W01']]){const r=donation();r[index]=value;assert.throws(()=>previewLedgerImport(sheet([donation(),r]),s),/Baris 3/);}
 assert.throws(()=>previewLedgerImport(sheet([donation()]),s,{formulaCells:['E2']}),/bukan rumus/);
 assert.throws(()=>previewLedgerImport(sheet([spend()]),s),/negatif/);
 const i=donation();i[3]='Iuran';assert.throws(()=>previewLedgerImport(sheet([i]),s),/wajib memiliki Anggota/);
 i[5]='Adit';i[6]='2026-W99';assert.throws(()=>previewLedgerImport(sheet([i]),s),/periode iuran tidak dikenali/);
 assert.deepEqual(s.transactions,[]);
});
test('Excel serial dates, blank rows and header offsets are accepted; required headings are enforced',()=>{
 const r=donation();r[0]=46367;const s=initialTeam();
 assert.match(previewLedgerImport(sheet([r,[]]),s).newTransactions[0].date,/^2026-/);
 const shifted=Object.fromEntries(Object.entries(sheet([r])).map(([k,v])=>[k.replace(/\d+/,n=>Number(n)+4),v]));
 assert.equal(previewLedgerImport(shifted,s).newTransactions.length,1);
 assert.throws(()=>previewLedgerImport({},s),/header/);assert.throws(()=>previewLedgerImport(sheet([]),s),/masih kosong/);
});
test('unique explicit IDs allow distinct identical payments; duplicate IDs in the same file fail',()=>{
 const s=initialTeam();assert.equal(previewLedgerImport(sheet([donation(5000,'a'),donation(5000,'b')]),s).newTransactions.length,2);
 assert.throws(()=>previewLedgerImport(sheet([donation(5000,'a'),donation(5000,'a')]),s),/berulang/);
 assert.equal(previewLedgerImport(sheet([donation(),donation()]),s).duplicates,1);
});
test('xlsx uses numeric money and dates, safe text cells, formulas with cached totals, and a blank import template',()=>{
 const s=previewLedgerImport(sheet([donation(10000,'a'),spend()]),initialTeam()).next;s.transactions[0].title='=HYPERLINK("bad")';
 const files=unzipSync(createLedgerWorkbook(s)),xml=Object.fromEntries(Object.entries(files).map(([k,v])=>[k,strFromU8(v)]));
 assert.match(xml['xl/worksheets/sheet1.xml'],/r="E2" s="2"><v>10000<\/v>/);
 assert.match(xml['xl/worksheets/sheet1.xml'],/t="inlineStr"><is><t xml:space="preserve">=HYPERLINK/);
 assert.match(xml['xl/worksheets/sheet5.xml'],/<v>8000<\/v>/);
 assert.match(xml['xl/workbook.xml'],/name="Rekap Bulanan"/);
 const template=unzipSync(createLedgerWorkbook(s,{template:true}));assert.doesNotMatch(strFromU8(template['xl/worksheets/sheet1.xml']),/r="A2"/);
});
