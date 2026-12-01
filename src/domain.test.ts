import test from 'node:test';
import assert from 'node:assert/strict';
import {currentControls, groupCards, overdue, normalize, csvCell} from './domain.ts';
test('keeps old active sofas and concurrent operation controls', () => {
  const [card] = groupCards([
    {source:'SOFAS',id:'001',data:{ATIVO:true,DATA_ENTREGA:'2020-01-01'}},
    {source:'CONTROLE_OPERACOES',id:'a',data:{N_SERIE:'001',SITUACAO:'PAUSADO'}},
    {source:'CONTROLE_OPERACOES',id:'b',data:{N_SERIE:'001',SITUACAO:'EM_EXECUCAO'}},
    {source:'CONTROLE_OPERACOES',id:'c',data:{N_SERIE:'001',SITUACAO:'CONCLUIDO'}},
  ]);
  assert.equal(currentControls(card).length,2);
  assert.equal(overdue(card,'2026-12-01'),true);
});
test('matches accents and escapes spreadsheet formulas', () => {
  assert.equal(normalize('Armação'),'armacao');
  assert.equal(csvCell(' =1+2'), '"\' =1+2"');
});
