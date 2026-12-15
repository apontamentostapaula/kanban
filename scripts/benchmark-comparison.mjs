import {execFileSync} from 'node:child_process';import {stripTypeScriptTypes} from 'node:module';import {performance} from 'node:perf_hooks';
const baseline=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(execFileSync('git',['show','origin/main:src/domain.ts'],{encoding:'utf8'}))).toString('base64'));
const candidate=await import('../src/domain.ts');
for(const sofas of [500,2500,10000]){
  const data=Array.from({length:sofas},(_,i)=>({source:'SOFAS',id:String(i),data:{PRD:'P'+i%12,ATIVO:true}}));
  const positions=sofas===500?6:sofas===2500?10:11;
  for(let k=0;k<positions;k++)for(let i=0;i<sofas;i++)data.push({source:'CONTROLE_OPERACOES',id:k+':'+i,data:{N_SERIE:String(i),OPERACAO:'O'+k,SITUACAO:'EM_EXECUCAO'}});
  const times=[[],[]];const versions=[baseline,candidate];
  for(let j=0;j<33;j++)for(const index of j%2?[0,1]:[1,0]){
    const {groupCards,currentControls}=versions[index];
    const start=performance.now();
    const total=groupCards(data).filter(card=>card.sofa.PRD==='P2').reduce((sum,card)=>sum+currentControls(card).length,0);
    if(total!==Math.ceil((sofas-2)/12)*positions)throw Error('Contagens divergentes');
    if(j>=3)times[index].push(performance.now()-start);
  }
  console.log(JSON.stringify({sofas,controls:sofas*positions,p95V1:times[0].sort((a,b)=>a-b)[28],p95V2:times[1].sort((a,b)=>a-b)[28]}));
}
