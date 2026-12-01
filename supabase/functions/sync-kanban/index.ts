const tables = new Set(['SOFAS','CONTROLE_OPERACOES','APONTAMENTOS','TERMINAL_APONTAMENTO','OPERACOES','OPERADORES','SETORES','MOTIVOS','TURNOS','CAD_TURNOS','TURNOS_INTERVALOS','CALENDARIO_EXCECOES']);
const encoder = new TextEncoder();
const limit = 512 * 1024;
Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null,{status:405});
  const secret = Deno.env.get('KANBAN_SYNC_HMAC');
  const roleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const url = Deno.env.get('SUPABASE_URL');
  if (!secret || !roleKey || !url) return new Response(null,{status:503});
  const timestamp = request.headers.get('x-sp-time') ?? '';
  const signature = request.headers.get('x-sp-signature') ?? '';
  if (!/^\d{13}$/.test(timestamp) || Math.abs(Date.now()-Number(timestamp))>180000 || !/^[a-f0-9]{64}$/.test(signature)) return new Response(null,{status:401});
  const reader = request.body?.getReader();
  if (!reader) return new Response(null,{status:400});
  const decoder = new TextDecoder('utf-8',{fatal:true});
  let body = '';
  let bytes = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes+=value.byteLength;
      if (bytes>limit) {await reader.cancel();return new Response(null,{status:413});}
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
  } catch {return new Response(null,{status:400});}
  const key = await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const mac = Uint8Array.from(signature.match(/../g)!, byte=>parseInt(byte,16));
  if (!await crypto.subtle.verify('HMAC',key,mac,encoder.encode(timestamp+'.'+body))) return new Response(null,{status:401});
  try {
    const {action,source,bucket,rows,observed} = JSON.parse(body);
    const headers={apikey:roleKey,Authorization:'Bearer '+roleKey,'Content-Type':'application/json'};
    if (action==='snapshot') {
      const response=await fetch(url+'/rest/v1/rpc/sp_registrar_kpi',{method:'POST',headers,body:'{}'});
      return response.ok ? Response.json({captured:await response.json()}) : new Response(null,{status:502});
    }
    if (!tables.has(source) || !(bucket===null && action==='manifest') && (!Number.isInteger(bucket) || bucket<0 || bucket>63)) return new Response(null,{status:400});

    if (action==='manifest') {
      const manifest: {id: string; hash: string}[] = [];
      for (let offset=0;;offset+=500) {
        const resp=await fetch(url+'/rest/v1/sp_espelho?select=id,hash&source=eq.'+source+(bucket===null?'':'&bucket=eq.'+bucket)+'&order=id&limit=500&offset='+offset,{headers});
        if (!resp.ok) return new Response(null,{status:502});
        const page=await resp.json();
        manifest.push(...page);
        if (page.length<500) return Response.json(manifest);
      }
    }
    if (action!=='commit' || !Number.isSafeInteger(observed) || observed>Number(timestamp)+30000 || observed<Number(timestamp)-86400000 ||
        !Array.isArray(rows) || !rows.length || rows.length>100 ||
        rows.some(r=>typeof r?.id!=='string'||!r.id||r.id.length>240||!/^[a-f0-9]{64}$/.test(r.hash)||!r.data||Array.isArray(r.data)||typeof r.data!=='object') ||
        new Set(rows.map(r=>r.id)).size!==rows.length) return new Response(null,{status:400});
    const response=await fetch(url+'/rest/v1/rpc/sp_receber_lote',{method:'POST',headers,
      body:JSON.stringify({origem:source,observado:new Date(observed).toISOString(),entrada:rows.map(({id,data,hash})=>({id,data,hash,bucket}))})});
    if (!response.ok) return new Response(null,{status:502});
    return Response.json({changed:await response.json()});
  } catch {return new Response(null,{status:400});}
});
