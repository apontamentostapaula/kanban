import test from 'node:test';
import assert from 'node:assert/strict';
import {currentControls, groupCards, overdue, normalize, csvCell, metrics, matchesPrd, prdOf, productionCompleted, type RecordSource} from './domain.ts';
test('keeps old active sofas and concurrent operation controls', () => {
  const [card] = groupCards([
    {source:'SOFAS',id:'001',data:{ATIVO:true,DATA_ENTREGA:'2020-01-01'}},
    {source:'CONTROLE_OPERACOES',id:'a',data:{N_SERIE:'001',OPERACAO:'A',SITUACAO:'PAUSADO'}},
    {source:'CONTROLE_OPERACOES',id:'b',data:{N_SERIE:'001',OPERACAO:'B',SITUACAO:'EM_EXECUCAO'}},
    {source:'CONTROLE_OPERACOES',id:'c',data:{N_SERIE:'001',OPERACAO:'C',SITUACAO:'CONCLUIDO'}},
  ]);
  assert.equal(currentControls(card).length,2);
  assert.equal(overdue(card,'2026-12-01'),true);
});

const sofa=(id:string,prd:string|null):RecordSource=>({source:'SOFAS',id,data:{N_SERIE:id,PRD:prd,ATIVO:true}});
const control=(serial:string,op:string,state:string,stamp='2026-12-15T09:00:00',process='PRODUCAO'):RecordSource=>({
  source:'CONTROLE_OPERACOES',id:[serial,op,state,stamp].join('/'),data:{
    N_SERIE:serial,OPERACAO:op,SITUACAO:state,DATA_HORA_ULTIMA_ACAO:stamp,TIPO_PROCESSO:process,
  },
});

test('PRD-02/03 KPI-01/02: literal, ausência e carteira oficial de simultaneidade',()=>{
  const records=[...['10001','10002','10003','10004'].map(id=>sofa(id,'18.12')),sofa('10005','22.12'),
    control('10001','A','EM_EXECUCAO'),control('10001','B','EM_EXECUCAO'),
    control('10002','A','EM_EXECUCAO'),control('10002','B','CONCLUIDO'),control('10002','C','EM_EXECUCAO'),
    control('10003','A','PAUSADO'),control('10003','C','EM_EXECUCAO'),
    ...['A','B','C'].map(op=>control('10004',op,'CONCLUIDO')),control('10005','A','EM_EXECUCAO')];
  const cards=groupCards(records).filter(c=>matchesPrd(prdOf(c),{values:['18.12'],includeUnassigned:false}));
  assert.deepEqual(metrics(cards,new Map(cards.map(c=>[c.id,c.positions]))),{
    active:4,executingSofas:3,executingOps:5,openSofas:3,openOps:6,parallel:3,simultaneous:2,paused:1,rework:0,
  });
  assert.equal(cards.some(c=>productionCompleted(c)),false);
  assert.equal(matchesPrd('Sem PRD',{values:[],includeUnassigned:true}),false);
  assert.equal(matchesPrd('',{values:['Sem PRD','0012'],includeUnassigned:false}),false);
  assert.equal(matchesPrd('0012',{values:['Sem PRD','0012'],includeUnassigned:false}),true);
});

test('SIM-08/09/10/11/12 e KPI-08/09/10: transições e evidência de roteiro',()=>{
  const records=[sofa('1','18.12'),control('1','A','EM_EXECUCAO'),control('1','OPER_010','EM_EXECUCAO')];
  records.push(control('1','A','CONCLUIDO','2026-12-15T10:00:00'));
  assert.deepEqual(groupCards(records)[0].positions.map(r=>r.OPERACAO),['OPER_010']);
  records.push(control('1','OPER_010','CONCLUIDO','2026-12-15T10:05:00'));
  assert.equal(groupCards(records)[0].positions.length,0);
  assert.equal(productionCompleted(groupCards(records)[0]),false);
  assert.equal(productionCompleted(groupCards(records)[0],['A','OPER_010']),true);
  records.push(control('1','A','EM_EXECUCAO','2026-12-15T10:10:00','RETRABALHO'));
  assert.equal(groupCards(records)[0].positions.length,1);
  assert.equal(productionCompleted(groupCards(records)[0],['A','OPER_010']),false);
  records.push(control('1','A','PAUSADO','2026-12-15T10:10:00','RETRABALHO'));
  assert.equal(groupCards(records)[0].positions.length,0);
  assert.match(groupCards(records)[0].issues.join(' '),/Conflito/);
});
test('matches accents and escapes spreadsheet formulas', () => {
  assert.equal(normalize('Armação'),'armacao');
  assert.equal(csvCell(' =1+2'), '"\' =1+2"');
});
