import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createHash} from 'node:crypto';

test('PRD-01, SYN-08: Apps Script preserves displayed identifiers before date conversion',()=>{
  const code=readFileSync(new URL('../apps-script/Code.gs',import.meta.url),'utf8');
  const utilities={DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},
    computeDigest:(_:string,value:string)=>Array.from(createHash('sha256').update(value).digest())};
  const {lerKanban}=runInNewContext(code+'\n;({lerKanban})',{Utilities:utilities,Date});
  const headings=['N_SERIE','PV','PRD'];
  const rows=[[new Date(),new Date(),new Date()],['x','','25-JAN_17-REP']];
  const displayed=[['00001','00100',' 18.12 '],['x','','25-JAN_17-REP']];
  const sheet=(duplicate=false)=>({getDataRange:()=>({
    getValues:()=>[headings,...rows],
    getDisplayValues:()=>[headings,displayed[0],duplicate?['00001','','']:displayed[1]],
  })});
  const results=[...lerKanban(sheet(),'N_SERIE').values()].flat();
  const first=results.find(row=>row.id==='00001');
  assert.equal(first.data.PV,'00100');
  assert.equal(first.data.PRD,'18.12');
  assert.equal(results.find(row=>row.id==='x').data.PRD,'25-JAN_17-REP');
  assert.throws(()=>lerKanban(sheet(true),'N_SERIE'),/duplicada/);
});
