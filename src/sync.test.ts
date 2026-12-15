import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

test('Edge handler rejects unsigned batches and forwards valid commits', async () => {
  let handler: (request: Request) => Promise<Response>;
  const oldFetch = globalThis.fetch;
  const key = 'local-test-secret';
  const environment: Record<string,string> = {KANBAN_SYNC_HMAC:key,SUPABASE_URL:'https://integration.invalid',SUPABASE_SERVICE_ROLE_KEY:'test-key'};
  Object.assign(globalThis,{Deno:{env:{get:(name:string)=>environment[name]},serve:(fn: typeof handler)=>{handler=fn;}}});
  let commits = 0;
  globalThis.fetch = async (input,init) => {
    assert.equal(input,'https://integration.invalid/rest/v1/rpc/sp_receber_lote');
    const json = JSON.parse(String(init?.body));
    assert.equal(json.origem,'SOFAS');
    assert.equal(json.entrada[0].id,'0001');
    assert.equal(json.entrada[0].bucket,4);
    commits++;
    return Response.json(1);
  };
  try {
    await import('../supabase/functions/sync-kanban/index.ts');
    const timestamp=String(Date.now());
    const payload=JSON.stringify({action:'commit',source:'SOFAS',observed:Number(timestamp),bucket:4,rows:[{id:'0001',hash:'a'.repeat(64),data:{N_SERIE:'0001'}}]});
    const signature=createHmac('sha256',key).update(timestamp+'.'+payload).digest('hex');
    const send=(body:string,mac:string,time=timestamp)=>handler(new Request('https://edge.invalid',{method:'POST',body,headers:{'x-sp-time':time,'x-sp-signature':mac}}));
    assert.equal((await send(payload,'a'.repeat(64))).status,401);
    assert.equal((await send(payload+' ',signature)).status,401);
    const expired=String(Number(timestamp)-181000);
    const expiredSignature=createHmac('sha256',key).update(expired+'.'+payload).digest('hex');
    assert.equal((await send(payload,expiredSignature,expired)).status,401);
    assert.deepEqual(await (await send(payload,signature)).json(),{changed:1});
    assert.equal(commits,1);
  } finally {
    Reflect.deleteProperty(globalThis,'Deno');
    globalThis.fetch=oldFetch;
  }
});
