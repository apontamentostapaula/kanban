export type Row = Record<string, string | number | boolean | null>;
export type RecordSource = { source: string; id: string; data: Row };
export type Card = { id: string; sofa: Row; controls: Row[]; consolidated: Row[]; positions: Row[]; issues: string[] };
export const normalize = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
export const isActive = (row: Row) => ['true', 'sim', '1'].includes(normalize(row.ATIVO));
export const dayInFactory = (date = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(date);
export const dateOnly = (value: unknown) => String(value ?? '').match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? '';
export function groupCards(records: RecordSource[]): Card[] {
  const controls = new Map<string, {id:string;row:Row}[]>();
  const sofas = new Map<string,Row>();
  for (const {source, id, data} of records) {
    if (source === 'SOFAS') sofas.set(id,data);
    if (source !== 'CONTROLE_OPERACOES') continue;
    const serial = String(data.N_SERIE);
    const rows = controls.get(serial) ?? [];
    rows.push({id,row:data});
    controls.set(serial, rows);
  }
  return [...sofas].map(([id,sofa])=>{
    const entries=controls.get(id)??[];
    const issues=new Set<string>();
    const consolidated=new Map<string,{id:string;row:Row;state:string}>();
    const unresolved=new Set<string>();
    for(const {id:controlId,row} of entries){
      const op=String(row.OPERACAO??'');
      if(!op){issues.add('Controle sem operação');continue;}
      const state=controlState(row);
      if(!openStates.has(state)&&state!=='concluido') issues.add(`Situação desconhecida em ${op}`);
      const previous=consolidated.get(op);
      if(previous){
        issues.add(`Mais de um controle em ${op}`);
        const date=controlDate(row);
        const previousDate=controlDate(previous.row);
        const order=date===previousDate?0:date>previousDate?1:-1;
        if(order===0 && (state!==previous.state||isRework(row)!==isRework(previous.row))){
          unresolved.add(op);
        }
        if(order>0) unresolved.delete(op);
        if(order<0 || order===0 && controlId<=previous.id) continue;
      }
      consolidated.set(op,{id:controlId,row,state});
    }
    for(const op of unresolved) issues.add(`Conflito sem ordem temporal em ${op}`);
    const current:Row[]=[];
    const positions:Row[]=[];
    for(const [op,{row,state}] of consolidated){
      if(unresolved.has(op))continue;
      current.push(row);
      if(openStates.has(state))positions.push(row);
    }
    if(positions.length && ['entregue','cancelado'].includes(normalize(sofa.STATUS_ORIGEM))) issues.add('Carteira encerrada com operação aberta');
    return {id,sofa,controls:entries.map(entry=>entry.row),consolidated:current,positions,issues:[...issues]};
  });
}
const openStates=new Set(['em_execucao','pausado','parcial','pendente']);
const sourceStates=new Map([
  ['EM_EXECUCAO','em_execucao'],['PAUSADO','pausado'],['PARCIAL','parcial'],
  ['PENDENTE','pendente'],['CONCLUIDO','concluido'],
]);
const controlState=(row:Row)=>sourceStates.get(String(row.SITUACAO))??normalize(row.SITUACAO);
const controlDate=(row:Row)=>String(row.DATA_HORA_ULTIMA_ACAO??row.DATA_HORA_CONCLUSAO??row.DATA_HORA_PRIMEIRO_INICIO??'');
export const currentControls=(card:Card)=>card.positions;
export const executing=(rows:Row[])=>rows.filter(row=>controlState(row)==='em_execucao');
export const isRework=(row:Row)=>normalize(row.TIPO_PROCESSO)==='retrabalho';
export const latestCompleted=(card:Card)=>card.controls.filter(r=>normalize(r.SITUACAO)==='concluido').sort((a,b)=>controlDate(b).localeCompare(controlDate(a)))[0];
export function productionCompleted(card:Card, approvedRoute?:readonly string[]){
  if(!approvedRoute?.includes('OPER_010')||card.positions.some(isRework)||
    card.issues.some(issue=>issue.startsWith('Conflito sem ordem temporal'))) return false;
  const latest=new Map(card.consolidated.map(row=>[String(row.OPERACAO),row]));
  return approvedRoute.every(op=>normalize(latest.get(op)?.SITUACAO)==='concluido');
}
export const productionLabel=(card:Card)=>card.positions.length?'Em andamento':card.issues.length||!latestCompleted(card)?'Informação insuficiente':'Aguardando próxima operação';
export const prdOf=(card:Card)=>String(card.sofa.PRD??'').trim();
export type PrdFilter={values:string[];includeUnassigned:boolean};
export const emptyPrd:PrdFilter={values:[],includeUnassigned:false};
export function restorePrd(value:unknown):PrdFilter {
  if(!value || typeof value!=='object')return emptyPrd;
  const {values,includeUnassigned}=value as Partial<PrdFilter>;
  return {values:Array.isArray(values)?[...new Set(values.filter(item=>typeof item==='string'&&item.length))]:[],
    includeUnassigned:includeUnassigned===true};
}
export function matchesPrd(prd:string,filter:PrdFilter){
  return !filter.values.length&&!filter.includeUnassigned || (prd ? filter.values.includes(prd) : filter.includeUnassigned);
}
export function metrics(cards:Card[], positions:Map<string,Row[]>) {
  const result={active:0,executingSofas:0,executingOps:0,openSofas:0,openOps:0,parallel:0,simultaneous:0,paused:0,rework:0};
  for(const card of cards){
    const rows=positions.get(card.id)??[];
    const running=executing(rows).length;
    result.active+=Number(isActive(card.sofa));
    result.executingSofas+=Number(running>0);
    result.executingOps+=running;
    result.openSofas+=Number(rows.length>0);
    result.openOps+=rows.length;
    result.parallel+=Number(card.positions.length>1);
    result.simultaneous+=Number(executing(card.positions).length>1);
    result.paused+=Number(rows.some(row=>normalize(row.SITUACAO)==='pausado'));
    result.rework+=Number(rows.some(isRework));
  }
  return result;
}
export function overdue(card: Card, today = dayInFactory()) {
  const due = dateOnly(card.sofa.DATA_ENTREGA);
  return isActive(card.sofa) && !!due && due < today;
}
export function comparePriority(a: Card, b: Card) {
  return Number(isActive(b.sofa)) - Number(isActive(a.sofa)) ||
    (dateOnly(a.sofa.DATA_ENTREGA) || '9999').localeCompare(dateOnly(b.sofa.DATA_ENTREGA) || '9999') ||
    a.id.localeCompare(b.id, 'pt-BR', {numeric:true});
}
export const statusLabel = (value: unknown) => ({
  em_execucao: 'Em execução', pausado: 'Pausado', concluido: 'Concluído',
  parcial: 'Parcial', pendente: 'Pendente',
}[normalize(value)] ?? String(value || 'Aguardando'));
export function csvCell(value: unknown) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
