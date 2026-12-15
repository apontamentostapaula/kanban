import {useMemo,useState} from 'react';
import {type Card, dateOnly, isRework, normalize, overdue, prdOf, productionLabel} from './domain';

export function PcpPlanningView({cards,today,onOpen,onBoard}:{cards:Card[];today:string;onOpen:(id:string)=>void;onBoard:(prd:string)=>void}){
  const [limits,setLimits]=useState<Record<string,number>>({});
  const groups=useMemo(()=>{
    const grouped=new Map<string,Card[]>();
    for(const card of cards){
      const prd=prdOf(card);
      const group=grouped.get(prd)??[];
      group.push(card);
      grouped.set(prd,group);
    }
    return [...grouped].sort(([a],[b])=>a.localeCompare(b,'pt-BR'));
  },[cards]);
  return <section className="panel"><h2>Programação PCP</h2>
    <p className="muted">Total elegível exclui cancelados. A conclusão integral é indeterminável enquanto o roteiro por modelo não estiver validado. Prazo comercial e PRD são campos distintos.</p>
    {!groups.length&&<p>Nenhum sofá no recorte.</p>}
    {groups.map(([prd,group])=>{
      const classes=new Map<string,number>();
      for(const card of group){
        const origin=normalize(card.sofa.STATUS_ORIGEM);
        const label=({entregue:'Entregues',cancelado:'Cancelados',nao_localizado:'Não localizados'} as Record<string,string>)[origin]??productionLabel(card);
        classes.set(label,(classes.get(label)??0)+1);
      }
      const eligible=group.length-(classes.get('Cancelados')??0);
      const limit=limits[prd]??25;
      return <details className="planning-group" key={prd}><summary>{prd||'Sem PRD'} · {group.length} sofás · {eligible} elegíveis</summary>
        <div className="panel"><div className="tags">{[...classes].map(([label,count])=><span className="tag" key={label}>{label} · {count}</span>)}</div>
          <p>{group.filter(c=>c.positions.some(isRework)).length} em retrabalho aberto · {group.filter(c=>overdue(c,today)).length} com atraso comercial</p>
          <p>Conclusão integral {eligible?'indeterminável · 0 com roteiro validado':'não aplicável'}</p>
          <div><button onClick={()=>onBoard(prd)}>Abrir no Kanban</button></div>
          <div className="table-wrap"><table><thead><tr><th>Série</th><th>Modelo</th><th>Prazo comercial</th></tr></thead><tbody>{group.slice(0,limit).map(c=><tr key={c.id}><td><button className="link" onClick={()=>onOpen(c.id)}>#{c.id}</button></td><td>{c.sofa.MODELO}</td><td>{dateOnly(c.sofa.DATA_ENTREGA)||'—'}</td></tr>)}</tbody></table></div>
          {group.length>limit&&<button onClick={()=>setLimits({...limits,[prd]:limit+25})}>Carregar mais</button>}
        </div></details>;
    })}
  </section>;
}
