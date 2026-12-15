import {useState} from 'react';
import {normalize,type PrdFilter as Selection} from './domain';

export function PrdFilter({value,counts,onChange}:{value:Selection;counts:Map<string,number>;onChange:(value:Selection)=>void}){
  const [search,setSearch]=useState('');
  const values=[...new Set([...counts.keys(),...value.values])].filter(Boolean).sort((a,b)=>a.localeCompare(b,'pt-BR'));
  const options=values.filter(prd=>normalize(prd).includes(normalize(search)));
  const toggle=(prd:string)=>onChange(prd ? {...value,values:value.values.includes(prd)?value.values.filter(item=>item!==prd):[...value.values,prd]} :
    {...value,includeUnassigned:!value.includeUnassigned});
  return <div className="prd-filter"><details><summary>PRD · {value.values.length+Number(value.includeUnassigned)||'Todos'}</summary>
    <div className="filters prd-options"><label>Pesquisar PRD<input value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <p className="muted">Sofás no recorte dos demais filtros</p>
      <div className="tools"><button onClick={()=>onChange({values:[...new Set([...value.values,...options])],includeUnassigned:value.includeUnassigned||!search})}>Selecionar todos {search?'da busca':''}</button>
      <button onClick={()=>onChange({values:[],includeUnassigned:false})}>Limpar PRD</button></div>
      {(!search||normalize('Sem PRD').includes(normalize(search)))&&<label className="check"><input type="checkbox" checked={value.includeUnassigned} onChange={()=>toggle('')}/>Sem PRD · {counts.get('')??0}</label>}
      {options.map(prd=><label className="check" key={prd}><input type="checkbox" checked={value.values.includes(prd)} onChange={()=>toggle(prd)}/>{prd==='Sem PRD'?'“Sem PRD” (código)':prd} · {counts.get(prd)??0}</label>)}
    </div></details>
    <div className="tags">{[...value.values,...(value.includeUnassigned?['']:[])].map(prd=><button key={prd} className="tag" aria-label={`Remover ${prd||'Sem PRD'} do filtro`} onClick={()=>toggle(prd)}>{prd||'Sem PRD'} ×</button>)}</div>
  </div>;
}
