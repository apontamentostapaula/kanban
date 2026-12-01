const KANBAN_SOURCES = [
  ['SOFAS','N_SERIE',1],['CONTROLE_OPERACOES','ID_CONTROLE',1],['APONTAMENTOS','ID_APONTAMENTO',1],
  ['TERMINAL_APONTAMENTO','ID_TERMINAL',5],['OPERACOES','ID_OPERACAO',30],['OPERADORES','ID_OPERADOR',30],
  ['SETORES','ID_SETOR',30],['MOTIVOS','ID_MOTIVO',30],['TURNOS','ID_TURNO_DIA',30],
  ['CAD_TURNOS','ID_TURNO',30],['TURNOS_INTERVALOS','ID_INTERVALO',30],['CALENDARIO_EXCECOES','DATA',30],
];
const KANBAN_TZ = 'America/Sao_Paulo';

function instalarKanban() {
  const props = PropertiesService.getScriptProperties();
  const settings = props.getProperties();
  if (!settings.SPREADSHEET_ID || !settings.EDGE_URL || !settings.KANBAN_SYNC_HMAC) throw new Error('Configure as propriedades do sincronizador.');
  const exists = ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'sincronizarKanban');
  if (!exists) ScriptApp.newTrigger('sincronizarKanban').timeBased().everyMinutes(1).create();
}

function sincronizarKanban() { executarKanban(false); }
function reconciliarKanban() { executarKanban(true); }

function executarKanban(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  const started = Date.now();
  const props = PropertiesService.getScriptProperties();
  const settings = props.getProperties();
  const now = new Date(started);
  const day = Number(Utilities.formatDate(now,KANBAN_TZ,'u'));
  const hour = Number(Utilities.formatDate(now,KANBAN_TZ,'H'));
  const today = Utilities.formatDate(now,KANBAN_TZ,'yyyy-MM-dd');
  const cadence = day > 5 ? 30 : hour >= 7 && hour < (day === 5 ? 16 : 17) ? 1 : 15;
  const summary = {event:'kanban_sync',sources:0,changed:0,missing:0,errors:0};
  try {
    const due = KANBAN_SOURCES.filter(([source,,minutes]) => {
      if (force) return true;
      if (Number(settings['retry.'+source] || 0) > started) return false;
      return settings['daily.'+source] !== today || started - Number(settings['last.'+source] || 0) >= Math.max(cadence,minutes)*60000;
    });
    if (!due.length) return;
    if (!settings.EDGE_URL?.startsWith('https://') || !settings.KANBAN_SYNC_HMAC || !settings.SPREADSHEET_ID) throw new Error('Configuração inválida.');
    const book = SpreadsheetApp.openById(settings.SPREADSHEET_ID);
    for (const [source,key] of due) {
      if (Date.now()-started>210000) break;
      try {
        const daily = force || settings['daily.'+source] !== today;
        const sheet = book.getSheetByName(source);
        if (!sheet) throw new Error('Aba ausente');
        const groups = lerKanban(sheet,key);
        const changes = {};
        const dailyManifest = daily ? new Map(chamarKanban(settings,{action:'manifest',source,bucket:null}).map(row=>[row.id,row.hash])) : null;
        for (let bucket=0;bucket<64;bucket++) {
          const rows = groups.get(bucket) || [];
          const checkpoint = 'digest.'+source+'.'+bucket;
          const digest = hashKanban(JSON.stringify(rows.map(row=>[row.id,row.hash])));
          if (!daily && (settings[checkpoint] === digest || !rows.length && !settings[checkpoint])) continue;
          const remote = dailyManifest || new Map(chamarKanban(settings,{action:'manifest',source,bucket}).map(row=>[row.id,row.hash]));
          const pending = rows.filter(row=>remote.get(row.id)!==row.hash);
          if (daily) {
            for (const row of rows) dailyManifest.delete(row.id);
          }
          for (let index=0;index<pending.length;index+=50) {
            const result=chamarKanban(settings,{action:'commit',source,bucket,rows:pending.slice(index,index+50),observed:started});
            summary.changed+=result.changed;
          }
          changes[checkpoint]=digest;
          if (Date.now()-started>240000) throw new Error('Tempo do ciclo');
        }
        changes['last.'+source]=String(started);
        if (daily) {
          changes['daily.'+source]=today;
          summary.missing+=dailyManifest.size;
        }
        changes['fail.'+source]='0';
        props.setProperties(changes);
        props.deleteProperty('retry.'+source);
        summary.sources++;
      } catch {
        const failures=Number(settings['fail.'+source]||0)+1;
        props.setProperty('fail.'+source,String(failures));
        props.setProperty('retry.'+source,String(Date.now()+[1,2,5,15][Math.min(failures-1,3)]*60000));
        summary.errors++;
      }
    }
    const snapshotDue = !force && day <= 5 && hour >= (day === 5 ? 16 : 17) && settings['kpi.day'] !== today;
    if (snapshotDue && summary.errors === 0) {
      const fresh = props.getProperties();
      if (KANBAN_SOURCES.slice(0,3).every(([source]) => started - Number(fresh['last.'+source]||0) <= 20*60000)) {
        try {
          chamarKanban(settings,{action:'snapshot'});
          props.setProperty('kpi.day',today);
        } catch {summary.errors++;}
      }
    }
  } finally {
    lock.releaseLock();
    if (summary.sources||summary.errors) console.log(JSON.stringify({...summary,duration_ms:Date.now()-started}));
  }
}

function lerKanban(sheet,key) {
  const range = sheet.getDataRange();
  const values = range.getValues();
  const display = range.getDisplayValues();
  const headers = values[0].map(value=>String(value).trim());
  const keyIndex = headers.indexOf(key);
  if (keyIndex < 0 || new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) throw new Error('Cabeçalho inválido');
  const ids=new Set();
  const groups=new Map();
  for (let index=1;index<values.length;index++) {
    const row=values[index];
    if (!headers.some((header,i)=>header&&row[i]!=='')) continue;
    const data={};
    for (let col=0;col<headers.length;col++) {
      const header=headers[col];
      if (!header || header==='DATA_ULTIMA_SINCRONIZACAO') continue;
      const value=row[col];
      if (value instanceof Date) {
        if (['INICIO','FIM','TEMPO_BRUTO','TEMPO_INTERVALOS','TEMPO_LIQUIDO'].includes(header)) data[header]=display[index][col];
        else data[header]=Utilities.formatDate(value,KANBAN_TZ,header==='DATA'||header==='DATA_ENTREGA'?'yyyy-MM-dd':"yyyy-MM-dd'T'HH:mm:ss");
      } else if (['N_SERIE','PV'].includes(header)) data[header]=display[index][col].trim() || null;
      else data[header]=value===''?null:value;
    }
    const id=String(data[key]??'').trim();
    if (!id || ids.has(id)) throw new Error('Chave ausente ou duplicada');
    ids.add(id);
    const bucket=parseInt(hashKanban(id).slice(0,2),16)%64;
    const rows=groups.get(bucket)||[];
    const canonical=Object.keys(data).sort().map(header=>[header,data[header]]);
    rows.push({id,data,hash:hashKanban(JSON.stringify(canonical))});
    groups.set(bucket,rows);
  }
  for (const rows of groups.values()) rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  return groups;
}

function hashKanban(text) {
  return hexKanban(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8));
}
function hexKanban(bytes) {
  return bytes.map(byte=>(byte&255).toString(16).padStart(2,'0')).join('');
}
function chamarKanban(settings,input) {
  const timestamp=String(Date.now());
  const payload=JSON.stringify(input);
  const signature=hexKanban(Utilities.computeHmacSha256Signature(timestamp+'.'+payload,settings.KANBAN_SYNC_HMAC,Utilities.Charset.UTF_8));
  const response=UrlFetchApp.fetch(settings.EDGE_URL,{method:'post',contentType:'application/json',payload,
    headers:{'x-sp-time':timestamp,'x-sp-signature':signature},muteHttpExceptions:true,followRedirects:false});
  if (response.getResponseCode()!==200) throw new Error('Falha na integração');
  return JSON.parse(response.getContentText());
}
