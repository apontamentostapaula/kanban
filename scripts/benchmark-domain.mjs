import {performance} from 'node:perf_hooks';
import {arch,cpus,release} from 'node:os';
import {groupCards,metrics,matchesPrd,prdOf} from '../src/domain.ts';

const percentile=(samples,p)=>samples.sort((a,b)=>a-b)[Math.ceil(samples.length*p)-1].toFixed(2);
const repetitions=30;
console.log(JSON.stringify({node:process.version,os:release(),arch:arch(),cpu:cpus()[0]?.model,repetitions}));
for(const [sofas,controls] of [[500,3000],[2500,25000],[10000,110000]]){
  const records=Array.from({length:sofas},(_,i)=>({source:'SOFAS',id:String(i),data:{PRD:'PRD-'+i%12,ATIVO:true}}));
  for(let i=0;i<controls;i++)records.push({source:'CONTROLE_OPERACOES',id:'C'+i,data:{
    N_SERIE:String(i%sofas),OPERACAO:'OPER_'+Math.floor(i/sofas),SITUACAO:i%4===0?'PAUSADO':'EM_EXECUCAO',
  }});
  const grouping=[],filtering=[];
  for(let i=0;i<repetitions+3;i++){
    const start=performance.now();
    const cards=groupCards(records);
    const grouped=performance.now();
    const selected=cards.filter(c=>matchesPrd(prdOf(c),{values:['PRD-2','PRD-7'],includeUnassigned:false}));
    metrics(selected,new Map(selected.map(c=>[c.id,c.positions.filter(r=>r.SITUACAO==='EM_EXECUCAO')])));
    if(i>=3){grouping.push(grouped-start);filtering.push(performance.now()-grouped);}
  }
  console.log(JSON.stringify({sofas,controls,groupP50:percentile(grouping,.50),groupP95:percentile(grouping,.95),
    filterP50:percentile(filtering,.50),filterP95:percentile(filtering,.95),rssMiB:Math.round(process.memoryUsage().rss/1048576)}));
}
