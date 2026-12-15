import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { Session } from '@supabase/supabase-js';
import { client, readRecords } from './api';
import { type Card, type Row, type RecordSource, comparePriority, csvCell, currentControls, dateOnly, dayInFactory, groupCards, isActive, normalize, overdue, statusLabel, executing, isRework, latestCompleted, productionLabel, prdOf, emptyPrd, restorePrd, matchesPrd, metrics } from './domain';
import {PrdFilter} from './PrdFilter';
import {PcpPlanningView} from './PcpPlanningView';
import './styles.css';

const brand = import.meta.env.BASE_URL + 'brand/';
const sources = ['SOFAS','CONTROLE_OPERACOES','OPERACOES','SETORES','OPERADORES'];
const historySources = ['APONTAMENTOS','TERMINAL_APONTAMENTO'];
const modeNames = ['Kanban','Lista','Tabela','Dashboard','Reunião','Programação PCP','TV'] as const;
type Mode = typeof modeNames[number];
const initial = {search:'', portfolio:'default', operation:'', status:'', due:'', from:'', to:'', rework:false, sector:'', operator:'', sort:'priority',prd:emptyPrd,parallel:''};
const text = (value: unknown) => String(value ?? '');
const shortDate = (value: unknown) => dateOnly(value).split('-').reverse().join('/') || '—';

function App() {
  const [session,setSession] = useState<Session|null>();
  const [role,setRole] = useState('');
  const [records,setRecords] = useState<RecordSource[]>([]);
  const [history,setHistory] = useState({serial:'',rows:[] as RecordSource[]});
  const [selected,setSelected] = useState('');
  const [filters,setFilters] = useState(initial);
  const [mode,setMode] = useState<Mode>('Kanban');
  const [exportMode,setExportMode]=useState('sofa');
  const [compact,setCompact] = useState(false);
  const [dark,setDark] = useState(localStorage.getItem('sp.theme') === 'dark');
  const [collapsed,setCollapsed] = useState<string[]>([]);
  const [limits,setLimits] = useState<Record<string,number>>({});
  const [updated,setUpdated] = useState('');
  const [error,setError] = useState('');
  const [printReport,setPrintReport] = useState(false);
  const [busy,setBusy] = useState(false);
  const [revision,setRevision] = useState({board:'',history:''});
  const [manualRefresh,setManualRefresh] = useState(0);
  const [favorites,setFavorites] = useState<Record<string,typeof initial>>({});
  const [favoriteName,setFavoriteName] = useState('');
  const [fields,setFields] = useState({commercial:true,operator:false,time:false});
  const [trend,setTrend] = useState<{data_referencia:string;carteira_ativa:number;wip:number;atrasados:number;concluidos:number}[]>([]);
  const [analytics,setAnalytics] = useState<{tipo:string;motivo:string|null;total:number;media:number|null}[]>([]);
  const [analyticsStatus,setAnalyticsStatus]=useState('');
  const [historyStatus,setHistoryStatus]=useState('');
  const [weekView,setWeekView] = useState(0);
  const tv = mode === 'TV' || role === 'TV';
  const [pageSize,setPageSize]=useState(100);
  useEffect(()=>{
    if(role!=='TV')return;
    try{
      const saved=JSON.parse(localStorage.getItem('sp.tv.prd')??'null');
      if(Array.isArray(saved?.values)&&saved.values.every((value:unknown)=>typeof value==='string')){
        setFilters(old=>({...old,prd:{values:saved.values,includeUnassigned:saved.includeUnassigned===true}}));
      }
    }catch{ /* Invalid local preference falls back to all PRDs. */ }
  },[role]);

  useEffect(() => {
    if (!client) return;
    void client.auth.getSession().then(({data}) => setSession(data.session));
    const {data} = client.auth.onAuthStateChange((_, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  },[]);
  const userId = session?.user.id;
  useEffect(() => {
    setRecords([]); setHistory({serial:'',rows:[]}); setSelected(''); setRole(''); setUpdated('');
    if (!client || !userId) return;
    let live = true;
    const database = client;
    void database.from('sp_usuarios').select('perfil').eq('user_id',userId).eq('ativo',true).maybeSingle().then(({data,error}) => {
      if (!live) return;
      if (!data || error) setError('Usuário sem acesso ativo à Central de Produção.');
      else setRole(data.perfil);
    });
    return () => {live=false;};
  },[userId]);
  useEffect(() => {
    setFavorites({}); setFields({commercial:true,operator:false,time:false});
    if (!client || !userId || !role || role==='TV') return;
    let live = true;
    void client.from('sp_preferencias_usuario').select('settings').eq('user_id',userId).maybeSingle().then(({data}) => {
      if (!live || !data?.settings) return;
      const settings = data.settings;
      if (settings.favorites && typeof settings.favorites==='object' && !Array.isArray(settings.favorites)) setFavorites(settings.favorites);
      if (settings.fields) setFields(settings.fields);
    });
    return () => {live=false;};
  },[userId,role]);
  useEffect(() => {
    if ((mode!=='Dashboard' && mode!=='Reunião') || tv || !role || !client) return;
    let live = true;
    void client.from('sp_kpi_diario').select('data_referencia,carteira_ativa,wip,atrasados,concluidos').eq('operacao_id','').order('data_referencia',{ascending:false}).limit(14).then(({data})=>{if(live&&data)setTrend(data);});
    return () => {live=false;};
  },[mode,role,tv,revision.history,manualRefresh]);
  useEffect(() => {
    if (!client || !role) return;
    const database = client;
    const receive = (data: Record<string,unknown>) => {
      const board = [data.revisao_sofas,data.revisao_operacoes,data.revisao_cadastros].map(text).join(':');
      const history = text(data.revisao_apontamentos);
      setRevision(old => old.board===board && old.history===history ? old : {board,history});
    };
    const channel = database.channel('sp-revisao').on('postgres_changes',{event:'UPDATE',schema:'public',table:'sp_revisao_dados'},event => receive(event.new)).subscribe();
    const check = () => void database.from('sp_revisao_dados').select('revisao_sofas,revisao_operacoes,revisao_cadastros,revisao_apontamentos').eq('id',1).maybeSingle().then(({data,error}) => {
      if (data) receive(data);
      else if (!error) {
        setRecords([]);setAnalytics([]);setHistory({serial:'',rows:[]});setRole('');
        setError('Usuário sem acesso ativo à Central de Produção.');
      }
    });
    check();
    const interval = window.setInterval(check,60000);
    return () => {window.clearInterval(interval); void database.removeChannel(channel);};
  },[role,userId]);
  useEffect(() => {
    if (!role || !revision.board) return;
    let live = true;
    const abort=new AbortController();
    setBusy(true);
    void readRecords(sources,undefined,abort.signal).then(data => {if(live) {setRecords(data);setUpdated(new Date().toLocaleTimeString('pt-BR'));setError('');}}).catch(() => {if(live) setError('Consulta indisponível. Exibindo a última leitura válida.');}).finally(() => {if(live) setBusy(false);});
    return () => {live=false;abort.abort();};
  },[role,userId,revision.board,manualRefresh]);
  useEffect(() => {
    if (!selected || tv || !role) return;
    let live = true;
    const abort=new AbortController();
    setHistoryStatus('Carregando histórico…');
    void readRecords(historySources,selected,abort.signal).then(rows => {if (live){setHistory({serial:selected,rows});setHistoryStatus(rows.length?'':'Sem sessões ou eventos registrados.');}}).catch(() => {if(live) setHistoryStatus('Histórico indisponível.');});
    return () => {live=false;abort.abort();};
  },[selected,revision.history,tv,role,manualRefresh]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==='k') {
        event.preventDefault(); document.getElementById('search')?.focus();
      }
      if (event.key==='Escape') setSelected('');
    };
    window.addEventListener('keydown',shortcut);
    return () => window.removeEventListener('keydown',shortcut);
  },[]);
  useEffect(() => {document.documentElement.dataset.theme=dark?'dark':'light';localStorage.setItem('sp.theme',dark?'dark':'light');},[dark]);

  const cards = useMemo(() => groupCards(records).sort(comparePriority),[records]);
  const operations = useMemo(() => records.filter(r=>r.source==='OPERACOES').sort((a,b)=>Number(a.data.SEQUENCIA)-Number(b.data.SEQUENCIA)),[records]);
  const opNames = useMemo(() => new Map(operations.map(o=>[o.id,text(o.data.OPERACAO)])),[operations]);
  const operators = useMemo(() => new Map(records.filter(r=>r.source==='OPERADORES').map(o=>[o.id,text(o.data.NOME)])),[records]);
  const today = dayInFactory();
  const operationSectors = useMemo(()=>new Map(operations.map(o=>[o.id,text(o.data.SETOR)])),[operations]);
  const sectors = records.filter(r=>r.source==='SETORES');
  const daysAhead = (days: number) => {
    const date = new Date(today+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()+days);
    return date.toISOString().slice(0,10);
  };
  const matchControl = (row: Row) => (!filters.operation || row.OPERACAO===filters.operation) &&
    (!filters.sector || operationSectors.get(text(row.OPERACAO))===filters.sector) &&
    (!filters.operator || row.ULTIMO_OPERADOR===filters.operator) &&
    (!filters.status || normalize(row.SITUACAO)===filters.status) &&
    (!filters.rework || isRework(row));
  const scope=filters.portfolio==='default'?(mode==='Programação PCP'?'all':'active'):filters.portfolio;
  const terms=normalize(filters.search).split(/\s+/).filter(Boolean);
  const {visible,positions,prdCounts}=useMemo(()=>{
  const historical = filters.status==='concluido';
  const faceted = cards.filter(card => {
    const current = historical ? card.consolidated : currentControls(card);
    const sofa = card.sofa;
    const due = dateOnly(sofa.DATA_ENTREGA);
    const lookup = terms.length ? [card.id,prdOf(card),...(!tv?[sofa.PV,sofa.CLIENTE,sofa.TECIDO]:[]),sofa.MODELO,...current.flatMap(r=>[opNames.get(text(r.OPERACAO)),...(!tv?[operators.get(text(r.ULTIMO_OPERADOR))]:[])])].map(normalize).join(' ') : '';
    return (scope==='all' || (scope==='active' ? isActive(sofa) : scope==='inactive' ? !isActive(sofa) : normalize(sofa.STATUS_ORIGEM)===scope)) &&
      terms.every(term=>lookup.includes(term)) && (!filters.parallel || (filters.parallel==='open'?card.positions.length>1:executing(card.positions).length>1)) &&
      (filters.status==='aguardando' ? !current.length && !filters.operation && !filters.sector && !filters.operator && !filters.rework :
        !(filters.operation || filters.status || filters.sector || filters.operator || filters.rework) || current.some(matchControl)) &&
      (!filters.from || !!due && due>=filters.from) && (!filters.to || !!due && due<=filters.to) &&
      (!filters.due || (filters.due==='late' ? overdue(card,today) : filters.due==='today' ? due===today :
        filters.due==='none' ? !due : due>today && due<=daysAhead(Number(filters.due))));
  }).sort((a,b) => filters.sort==='serial' ? a.id.localeCompare(b.id,'pt-BR',{numeric:true}) :
    filters.sort==='model' ? text(a.sofa.MODELO).localeCompare(text(b.sofa.MODELO),'pt-BR') : comparePriority(a,b));
  const prdCounts=new Map<string,number>();
  for(const card of faceted){const prd=prdOf(card);prdCounts.set(prd,(prdCounts.get(prd)??0)+1);}
  const visible=faceted.filter(card=>matchesPrd(prdOf(card),filters.prd));
  const positions=new Map(visible.map(card=>[card.id,card.positions.filter(matchControl)]));
  return {visible,positions,prdCounts};
  },[cards,filters,scope,today,tv,opNames,operators,operationSectors]);
  const chosen = tv ? undefined : cards.find(c=>c.id===selected);
  const active=visible.filter(card=>isActive(card.sofa));
  const counts=metrics(visible,positions);
  const kpis=[
    ['Sofás no recorte',visible.length,{}],['Carteira ativa',counts.active,{portfolio:'active'}],
    ['Sofás em execução',counts.executingSofas,{status:'em_execucao'}],['Operações em execução',counts.executingOps,{status:'em_execucao'}],
    ['Sofás com operações abertas',counts.openSofas,{}],['Operações abertas',counts.openOps,{}],
    ['Paralelo aberto na série',counts.parallel,{parallel:'open'}],['Execução simultânea na série',counts.simultaneous,{parallel:'executing'}],
    ['Pausados',counts.paused,{status:'pausado'}],['Retrabalho aberto',counts.rework,{rework:true}],
    ['Em atraso',active.filter(c=>overdue(c,today)).length,{due:'late'}],
    ['Entrega hoje',active.filter(c=>dateOnly(c.sofa.DATA_ENTREGA)===today).length,{due:'today'}],
  ] as const;
  const columns=[{id:'',label:'Aguardando / sem posição aberta'},...operations.map(o=>({id:o.id,label:text(o.data.OPERACAO)}))];
  const byColumn=new Map<string,Card[]>();
  const catalog=new Set(columns.map(column=>column.id));
  for(const card of visible){
    const rows=positions.get(card.id)??[];
    for(const id of rows.length?rows.map(row=>text(row.OPERACAO)):['']){
      if(!catalog.has(id)){columns.push({id,label:'Operação '+id});catalog.add(id);}
      const group=byColumn.get(id)??[];group.push(card);byColumn.set(id,group);
    }
  }
  const update = <K extends keyof typeof initial,>(key: K,value: typeof initial[K]) => setFilters(old=>({...old,[key]:value}));
  const meeting = [
    {title:'Entregas de hoje',items:active.filter(c=>dateOnly(c.sofa.DATA_ENTREGA)===today)},
    {title:'Sofás atrasados',items:active.filter(c=>overdue(c,today))},
    {title:'Operações pausadas',items:visible.filter(c=>positions.get(c.id)?.some(r=>normalize(r.SITUACAO)==='pausado'))},
    {title:'Retrabalhos',items:visible.filter(c=>positions.get(c.id)?.some(isRework))},
    {title:'Paralelos',items:visible.filter(c=>c.positions.length>1)},
    {title:'Sem operação aberta',items:visible.filter(c=>!c.positions.length)},
    {title:'Sem PRD',items:visible.filter(c=>!prdOf(c))},
  ];
  async function savePreferences(nextFavorites: typeof favorites, nextFields = fields) {
    if (client && userId) {
      const {error} = await client.from('sp_preferencias_usuario').upsert({user_id:userId,settings:{favorites:nextFavorites,fields:nextFields}});
      if(error) {setError('Não foi possível salvar as preferências.');return;}
    }
    setFavorites(nextFavorites);setFields(nextFields);
  }
  const analyticsScope=JSON.stringify(visible.map(c=>c.id).sort());
  useEffect(()=>{
    if(!client||mode!=='Dashboard'||tv||!role)return;
    const abort=new AbortController();
    let live=true;
    setAnalyticsStatus('Consultando sessões…');setAnalytics([]);
    void client.rpc('sp_analise_sessoes',{series:JSON.parse(analyticsScope)}).abortSignal(abort.signal).then(({data,error})=>{
      if(!live)return;
      if(error){setAnalyticsStatus('Análise de sessões indisponível.');return;}
      setAnalytics(data??[]);setAnalyticsStatus('');
    });
    return ()=>{live=false;abort.abort();};
  },[analyticsScope,mode,role,tv,revision.history,manualRefresh]);
  const visibleIds = new Set(visible.map(c=>c.id));
  const sessions = (client?[]:records.filter(r=>r.source==='APONTAMENTOS')).filter(r=>visibleIds.has(text(r.data.N_SERIE))).map(r=>r.data);
  const productiveMinutes = sessions.filter(row=>normalize(row.TIPO_APONTAMENTO)==='producao' && normalize(row.STATUS_SESSAO)==='encerrada' && row.TEMPO_LIQUIDO_MIN!=null && row.TEMPO_LIQUIDO_MIN!=='').map(row=>Number(row.TEMPO_LIQUIDO_MIN)).filter(value=>Number.isFinite(value)&&value>=0);
  const priorDay = trend.find(day=>day.data_referencia===daysAhead(-1));
  const aging = (row: Row) => {
    const last = dateOnly(row.DATA_HORA_ULTIMA_ACAO);
    if (!last || last>today) return null;
    return Math.round((Date.parse(today)-Date.parse(last))/86400000);
  };
  const average=client?analytics.find(row=>row.tipo==='tempo'):{total:productiveMinutes.length,media:productiveMinutes.length?productiveMinutes.reduce((a,b)=>a+b,0)/productiveMinutes.length:null};
  const pareto = (type:string,predicate: (row: Row)=>boolean) => {
    if(client)return analytics.filter(row=>row.tipo===type&&row.motivo).map(row=>[row.motivo!,row.total] as [string,number]).sort((a,b)=>b[1]-a[1]);
    const counts = new Map<string,number>();
    for (const row of sessions.filter(predicate)) {
      const reason = text(row.MOTIVO);
      if (reason) counts.set(reason,(counts.get(reason)??0)+1);
    }
    return [...counts].sort((a,b)=>b[1]-a[1]);
  };
  function exportRows() {
    return [['Série','PV','Modelo','Cliente','Tecido','PRD','Prazo comercial','Operação','Situação','Abertas na série','Executando na série'],...visible.flatMap(card=>{
      const rows=positions.get(card.id)??[];
      return (exportMode==='operation'?rows.map(row=>[row]):[rows]).map(selection=>[card.id,card.sofa.PV,card.sofa.MODELO,card.sofa.CLIENTE,card.sofa.TECIDO,prdOf(card),dateOnly(card.sofa.DATA_ENTREGA),
        selection.map(row=>opNames.get(text(row.OPERACAO))??row.OPERACAO).join(', '),selection.map(row=>statusLabel(row.SITUACAO)).join(', ')||productionLabel(card),
        card.positions.length,executing(card.positions).length]);
    })];
  }
  async function exportData(format: 'csv' | 'xlsx') {
    const rows = exportRows();
    try {
      const blob = format === 'xlsx'
        ? new Blob([(await import('./excel')).makeExcel(rows).slice().buffer as ArrayBuffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})
        : new Blob(['\uFEFF',rows.map(row=>row.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download = 'santa-paula-kanban.' + format;
      link.click();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
    } catch {setError('Não foi possível gerar o relatório.');}
  }
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const values=new FormData(event.currentTarget);
    setBusy(true);setError('');
    const result=await client.auth.signInWithPassword({email:text(values.get('email')),password:text(values.get('password'))});
    setBusy(false);
    if(result.error) setError('Não foi possível entrar. Verifique o e-mail e a senha.');
  }
  if (client && !session) return <main className="login"><form onSubmit={login}><img src={brand+'logo-horizontal-light.png'} alt="Santa Paula Estofados"/><h1>Central de Produção</h1><label>E-mail<input name="email" type="email" autoComplete="username" required/></label><label>Senha<input name="password" type="password" autoComplete="current-password" required/></label><button className="primary" disabled={busy}>Entrar</button>{error&&<p role="alert">{error}</p>}</form></main>;
  if (client && !role) return <main className="login"><div><h1>Central de Produção</h1><p role="status">{error || 'Verificando permissões…'}</p><button onClick={()=>void client?.auth.signOut()}>Sair</button></div></main>;

  function cardView(card: Card, selection = positions.get(card.id)??[]) {
    return <article key={JSON.stringify([card.id,selection.length===1?selection[0].OPERACAO:null])} className={`card ${overdue(card,today)?'overdue':''}`}>
      <div className="card-head"><strong>#{card.id}</strong>{overdue(card,today)&&<span className="tag red">Atrasado</span>}</div>
      <div className="model">{text(card.sofa.MODELO)||'Modelo sem registro'}</div>
      <div className="tags">{selection.length ? selection.map((r,i)=><span key={i} className={`tag ${normalize(r.SITUACAO)}`}>{statusLabel(r.SITUACAO)}{isRework(r)?' · Retrabalho':''}</span>) : <span className="tag">{productionLabel(card)}</span>}</div>
      {(!compact&&!tv&&fields.commercial)&&<p className="muted">{[card.sofa.PV && `PV ${card.sofa.PV}`,card.sofa.CLIENTE,card.sofa.TECIDO].filter(Boolean).join(' · ') || '—'}</p>}
      {!compact&&!tv&&fields.operator&&selection.some(r=>r.ULTIMO_OPERADOR)&&<p className="muted">Operador · {selection.map(r=>operators.get(text(r.ULTIMO_OPERADOR))).filter(Boolean).join(', ')}</p>}
      {!compact&&!tv&&fields.time&&selection.some(r=>r.TEMPO_TOTAL_MIN!=null)&&<p className="muted">Tempo registrado · {selection.map(r=>r.TEMPO_TOTAL_MIN).filter(value=>value!=null).join(' / ')} min</p>}
      <p className="muted">PRD {prdOf(card)||"—"}</p>
      {card.positions.length>1&&<p className="muted">{card.positions.length} abertas · {executing(card.positions).length} executando</p>}
      {card.issues.length>0&&<p className="muted">Revisar apontamentos</p>}
      <footer><span>{shortDate(card.sofa.DATA_ENTREGA)}</span>{!tv&&<button className="link" onClick={()=>setSelected(card.id)}>Ver detalhes</button>}</footer>
    </article>;
  }

  return <>{printReport&&!tv&&<section className="print-report"><img src={brand+'logo-horizontal-light.png'} alt="Santa Paula Estofados"/><h1>Carteira de produção</h1><table><thead><tr>{exportRows()[0].map((column,index)=><th key={index}>{column}</th>)}</tr></thead><tbody>{exportRows().slice(1).map((row,index)=><tr key={index}>{row.map((value,col)=><td key={col}>{value}</td>)}</tr>)}</tbody></table></section>}<div className={`shell ${tv?'tv':''}`}>
    <aside className="sidebar"><div className="brand"><img src={brand+(dark?'logo-horizontal-dark.png':'logo-horizontal-light.png')} alt="Santa Paula Estofados"/></div><nav aria-label="Visualizações">{(role==='TV'?['TV'] as const:modeNames).map(name=><button key={name} aria-current={mode===name || role==='TV' ?'page':undefined} onClick={()=>{setMode(name);setSelected('');}}>{name}</button>)}</nav><div className="side-bottom"><button onClick={()=>setDark(!dark)}>{dark?'Tema claro':'Tema escuro'}</button>{session&&<button onClick={()=>void client?.auth.signOut()}>Sair</button>}</div></aside>
    <main className="workspace">
      <header className="top"><div><p className="eyebrow">SANTA PAULA MÓVEIS</p><h1>{tv?'Produção em tempo real':mode==='Dashboard'?'Dashboard executivo':mode==='Reunião'?'Reunião diária de produção':'Central de Produção'}</h1></div><div className="top-actions"><span role="status" className="connection">{busy?'Consultando…':updated?`Leitura às ${updated}`:'Sem leitura ao vivo'}</span>{role&&<button onClick={()=>setManualRefresh(value=>value+1)}>Atualizar</button>}{tv&&<button onClick={()=>{if(document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.();}}>Tela cheia</button>}</div></header>
      {error&&<p className="notice" role="alert">{error}</p>}
      {!client&&import.meta.env.DEV&&<label className="notice">Abrir snapshot local<input type="file" accept=".json" onChange={async event=>{try{const file=event.currentTarget.files?.[0];if(file){const rows=JSON.parse(await file.text());if(!Array.isArray(rows)) throw Error();setRecords(rows);setError('');}}catch{setError('Snapshot inválido.');}}}/></label>}
      {!client&&!import.meta.env.DEV&&<p className="notice">Configure a conexão com o Supabase.</p>}
      {(!client||updated)&&<section className="metrics" aria-label="Indicadores">{kpis.map(([label,n,filter])=><button key={label} onClick={()=>{if(Object.keys(filter).length){setFilters(old=>({...old,...filter}));if(mode==='Dashboard')setMode('Kanban');}}}><span>{label}</span><strong>{n}</strong></button>)}</section>}
      {<div className="toolbar"><label className="search"><span>Buscar</span><input id="search" value={filters.search} onChange={e=>update('search',e.target.value)} placeholder={tv?'Série ou modelo':'Série, PV, cliente, modelo…'}/></label>
      <label>Carteira<select value={filters.portfolio} onChange={e=>update('portfolio',e.target.value)}><option value="default">{mode==="Programação PCP"?"Todas (padrão PCP)":"Ativos (padrão)"}</option><option value="active">Ativos</option><option value="inactive">Inativos</option><option value="all">Todos</option><option value="entregue">Entregues</option><option value="cancelado">Cancelados</option><option value="nao_localizado">Não localizados</option></select></label>
      <label>Operação<select value={filters.operation} onChange={e=>update('operation',e.target.value)}><option value="">Todas</option>{operations.map(o=><option key={o.id} value={o.id}>{o.data.OPERACAO}</option>)}</select></label>
      <PrdFilter value={filters.prd} counts={prdCounts} onChange={value=>{
        update('prd',value);
        if(role==='TV')localStorage.setItem('sp.tv.prd',JSON.stringify(value));
      }}/>
      <details><summary>Mais filtros</summary><div className="filters"><label>Situação<select value={filters.status} onChange={e=>update('status',e.target.value)}>{['','aguardando','em_execucao','pausado','concluido','parcial','pendente'].map(s=><option key={s} value={s}>{s?statusLabel(s):'Todas'}</option>)}</select></label><label>Prazo<select value={filters.due} onChange={e=>update('due',e.target.value)}><option value="">Todos</option><option value="late">Atrasados</option><option value="today">Hoje</option><option value="3">Próximos 3 dias</option><option value="7">Próximos 7 dias</option><option value="30">Próximos 30 dias</option><option value="none">Sem prazo</option></select></label><label>Entrega a partir de<input type="date" value={filters.from} onChange={e=>update('from',e.target.value)}/></label><label>Entrega até<input type="date" value={filters.to} onChange={e=>update('to',e.target.value)}/></label><label className="check"><input type="checkbox" checked={filters.rework} onChange={e=>update('rework',e.target.checked)}/> Com retrabalho</label><label>Setor<select value={filters.sector} onChange={e=>update('sector',e.target.value)}><option value="">Todos</option>{sectors.map(r=><option key={r.id} value={r.id}>{r.data.SETOR}</option>)}</select></label>{!tv&&<label>Último operador<select value={filters.operator} onChange={e=>update('operator',e.target.value)}><option value="">Todos</option>{[...operators].map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}<label>Ordenação<select value={filters.sort} onChange={e=>update('sort',e.target.value)}><option value="priority">Prioridade e prazo</option><option value="serial">Número de série</option><option value="model">Modelo</option></select></label><label>Simultaneidade<select value={filters.parallel} onChange={e=>update("parallel",e.target.value)}><option value="">Todas</option><option value="open">Operações abertas em paralelo</option><option value="executing">Em execução simultânea</option></select></label><button onClick={()=>setFilters(initial)}>Limpar filtros</button></div></details>
      {!tv&&<details><summary>Preferências</summary><div className="filters"><label>Nome do filtro<input maxLength={64} value={favoriteName} onChange={e=>setFavoriteName(e.target.value)}/></label><button disabled={!favoriteName.trim()||Object.keys(favorites).length>=20&&!Object.hasOwn(favorites,favoriteName.trim())} onClick={()=>void savePreferences({...favorites,[favoriteName.trim()]:filters})}>Salvar filtro</button>{Object.entries(favorites).map(([name,value])=><div className="favorite" key={name}><button onClick={()=>{setFilters({...initial,...value,prd:restorePrd(value.prd)});setFavoriteName(name);}}>{name}</button><button aria-label={`Excluir ${name}`} onClick={()=>void savePreferences(Object.fromEntries(Object.entries(favorites).filter(([key])=>key!==name)))}>×</button></div>)}{Object.entries({commercial:'Dados comerciais',operator:'Operador',time:'Tempo'}).map(([field,label])=><label key={field} className="check"><input type="checkbox" checked={fields[field as keyof typeof fields]} onChange={e=>void savePreferences(favorites,{...fields,[field]:e.target.checked})}/>{label}</label>)}</div></details>}
      {!tv&&<div className="tools"><button aria-pressed={compact} onClick={()=>setCompact(!compact)}>Compacto</button><select aria-label="Formato do relatório" value={exportMode} onChange={e=>setExportMode(e.target.value)}><option value="sofa">Uma linha por sofá</option><option value="operation">Uma linha por operação</option></select><button onClick={()=>void exportData('csv')}>CSV</button><button onClick={()=>void exportData('xlsx')}>Excel</button><button onClick={()=>{flushSync(()=>setPrintReport(true));window.print();setPrintReport(false);}}>Imprimir / PDF</button></div>}</div>}
      {mode==="Programação PCP" && !tv ? <PcpPlanningView cards={visible} today={today} onOpen={setSelected} onBoard={prd=>{setFilters(old=>({...old,portfolio:scope,prd:prd?{values:[prd],includeUnassigned:false}:{values:[],includeUnassigned:true}}));setMode("Kanban");}}/> : mode==="Dashboard" ? <section className="panel"><h2>Trabalho em curso por operação</h2>{operations.map(o=>{const n=(byColumn.get(o.id)??[]).length;return <button className="bar" key={o.id} onClick={()=>{setFilters(old=>({...old,operation:o.id}));setMode('Kanban');}}><span>{o.data.OPERACAO}</span><meter min={0} max={Math.max(visible.length,1)} value={n}/><strong>{n}</strong></button>;})}<div className="grid">{[[ 'Motivos de pausa',pareto('pausa',r=>normalize(r.TIPO_ENCERRAMENTO)==='pausa_manual')],['Motivos de retrabalho',pareto('retrabalho',r=>normalize(r.TIPO_APONTAMENTO)==='retrabalho')]].map(([title,values])=><article className="card" key={String(title)}><h3>{String(title)}</h3>{(values as [string,number][]).length?(values as [string,number][]).map(([reason,n])=><p key={reason}>{reason} · {n}</p>):<p className="muted">Sem motivos registrados no recorte.</p>}</article>)}</div><h2>Tempo líquido registrado</h2><p>{analyticsStatus || (average?.total && average.media!=null ? `${Number(average.media).toLocaleString('pt-BR',{maximumFractionDigits:2})} min por sessão de produção encerrada (${average.total} sessões com tempo)` : 'Sem sessões de produção com tempo registrado.')}</p><h2>Evolução global da carteira</h2><p className="muted">Snapshots históricos sem segmentação por PRD.</p>{trend.length?<div className="table-wrap"><table><thead><tr><th>Data</th><th>Carteira ativa</th><th>WIP</th><th>Atrasos</th><th>Sofás com operação concluída no dia</th></tr></thead><tbody>{trend.map(day=><tr key={day.data_referencia}><td>{shortDate(day.data_referencia)}</td><td>{day.carteira_ativa}</td><td>{day.wip}</td><td>{day.atrasados}</td><td>{day.concluidos}</td></tr>)}</tbody></table></div>:<p className="muted">Aguardando a primeira captura diária.</p>}</section>
      : mode==='Reunião' ? <section className="panel"><div className="meeting-nav">{meeting.map((item,i)=><button key={item.title} aria-pressed={i===weekView} onClick={()=>setWeekView(i)}>{item.title} · {item.items.length}</button>)}</div><p className="muted">{priorDay?`Ontem: ${priorDay.concluidos} sofá(s) com operação concluída.`:'Sem captura consolidada de ontem.'}</p><h2>{meeting[weekView].title}</h2><div className="grid">{meeting[weekView].items.map(c=>cardView(c))}</div>{!meeting[weekView].items.length&&<p>Nenhum sofá nesta pauta.</p>}</section>
      : mode==='Tabela'&&!tv ? <div className="table-wrap"><table><thead><tr>{['Série','PV','Modelo','Cliente','PRD','Prazo','Situação'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{visible.slice(0,pageSize).map(c=><tr key={c.id}><td><button className="link" onClick={()=>setSelected(c.id)}>#{c.id}</button></td><td>{c.sofa.PV}</td><td>{c.sofa.MODELO}</td><td>{c.sofa.CLIENTE}</td><td>{prdOf(c)||"—"}</td><td>{shortDate(c.sofa.DATA_ENTREGA)}</td><td>{positions.get(c.id)?.map(r=>statusLabel(r.SITUACAO)).join(', ')||productionLabel(c)}</td></tr>)}</tbody></table>{visible.length>pageSize&&<button onClick={()=>setPageSize(n=>n+100)}>Carregar mais</button>}</div>
      : mode==='Lista'&&!tv ? <section className="grid">{visible.slice(0,pageSize).map(c=>cardView(c))}{visible.length>pageSize&&<button onClick={()=>setPageSize(n=>n+100)}>Carregar mais</button>}</section>
      : <section className="board" aria-label="Quadro por operação">{columns.filter(column=>!filters.operation||column.id===filters.operation).map(({id,label})=>{
        const items=byColumn.get(id)??[];
        const closed=collapsed.includes(id);
        const limit=limits[id]??25;
        return <section className="column" key={id}><header><button aria-expanded={!closed} onClick={()=>setCollapsed(previous=>closed?previous.filter(i=>i!==id):[...previous,id])}><span>{label}</span><span className="badge">{items.length}</span></button></header>{!closed&&<div className="column-body">{items.slice(0,limit).map(c=>cardView(c,positions.get(c.id)?.filter(r=>r.OPERACAO===id)))}{!items.length&&<p className="muted">Nenhum sofá</p>}{items.length>limit&&<button onClick={()=>setLimits(old=>({...old,[id]:limit+25}))}>Carregar mais</button>}</div>}</section>;
      })}</section>}
      {(!client||updated)&&!visible.length&&<p className='notice' role='status'>Nenhum sofá corresponde aos filtros atuais.</p>}
      {chosen&&<aside className="drawer" aria-label="Histórico do sofá"><div className="drawer-head"><div><p className="eyebrow">RASTREABILIDADE</p><h2>Sofá #{chosen.id}</h2></div><button onClick={()=>setSelected('')}>Fechar</button></div><p>{chosen.sofa.MODELO} · {chosen.sofa.CLIENTE}</p><p>Entrega prevista {shortDate(chosen.sofa.DATA_ENTREGA)}</p><p>PRD {prdOf(chosen)||"—"}</p>{chosen.issues.map(issue=><p key={issue} role="status">{issue}</p>)}{latestCompleted(chosen)&&<p>Última concluída · {opNames.get(text(latestCompleted(chosen).OPERACAO))??latestCompleted(chosen).OPERACAO}</p>}<h3>Operações registradas</h3>{chosen.controls.map((r,i)=><p key={i}>{opNames.get(text(r.OPERACAO))??r.OPERACAO} · {statusLabel(r.SITUACAO)} · {r.TEMPO_TOTAL_MIN??'—'} min{aging(r)!==null?` · ${aging(r)} dia(s) desde a última ação registrada`:''}</p>)}<h3>Sessões e eventos</h3>{client&&historyStatus&&<p role='status'>{historyStatus} {historyStatus==='Histórico indisponível.'&&<button onClick={()=>setManualRefresh(n=>n+1)}>Tentar novamente</button>}</p>}{(client?(history.serial===selected?history.rows:[]):records.filter(r=>historySources.includes(r.source)&&text(r.data.N_SERIE)===chosen.id)).slice().sort((a,b)=>text(b.data.DATA_HORA??b.data.DATA_HORA_INICIO).localeCompare(text(a.data.DATA_HORA??a.data.DATA_HORA_INICIO))).map(r=><div className="event" key={r.source+r.id}><strong>{text(r.data.ACAO_SISTEMA??r.data.TIPO_ENCERRAMENTO??r.data.STATUS_SESSAO)}</strong><p>{text(r.data.DATA_HORA??r.data.DATA_HORA_INICIO).replace('T',' ')} · {opNames.get(text(r.data.OPERACAO))??r.data.OPERACAO}</p>{r.data.MOTIVO&&<p>{r.data.MOTIVO}</p>}</div>)}</aside>}
    </main>
  </div></>;
}

createRoot(document.getElementById('root')!).render(<App/>);
