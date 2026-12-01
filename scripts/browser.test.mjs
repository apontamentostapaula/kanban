import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';

test('filters old active sofas, preserves simultaneous positions and exports XLSX', {timeout:30000}, async () => {
  const port = 4371;
  const url = 'http://127.0.0.1:' + port;
  await mkdir('private',{recursive:true});
  const probeDir = await mkdtemp(join('private','browser-test-'));
  const probe = join(probeDir,'snapshot.json');
  const server = spawn(process.execPath,['node_modules/vite/bin/vite.js','--mode','test','--port',String(port),'--strictPort'],{
    env:{...process.env,VITE_SUPABASE_URL:'',VITE_SUPABASE_PUBLISHABLE_KEY:''},stdio:'ignore',
  });
  let browser;
  try {
    await writeFile(probe,JSON.stringify({marker:'kanban-private-test'}));
    for (let i=0; i<50; i++) {
      if (await fetch(url).then(r=>r.ok).catch(()=>false)) break;
      await wait(200);
    }
    browser = await chromium.launch({channel:process.env.KANBAN_BROWSER_CHANNEL || undefined});
    const page = await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:800}});
    await page.goto(url);
    const fixture = [
      {source:'SOFAS',id:'0001',data:{N_SERIE:'0001',MODELO:'Modelo teste',ATIVO:true,DATA_ENTREGA:'2020-01-01'}},
      {source:'SOFAS',id:'0002',data:{N_SERIE:'0002',MODELO:'Outro',ATIVO:true}},
      {source:'OPERACOES',id:'a',data:{OPERACAO:'Armação',SEQUENCIA:1}},
      {source:'OPERACOES',id:'b',data:{OPERACAO:'Costura',SEQUENCIA:2}},
      {source:'CONTROLE_OPERACOES',id:'1',data:{N_SERIE:'0001',OPERACAO:'a',SITUACAO:'PAUSADO'}},
      {source:'CONTROLE_OPERACOES',id:'2',data:{N_SERIE:'0001',OPERACAO:'b',SITUACAO:'EM_EXECUCAO'}},
      {source:'APONTAMENTOS',id:'3',data:{N_SERIE:'0001',OPERACAO:'a',TIPO_ENCERRAMENTO:'PAUSA_MANUAL'}},
    ];
    await page.locator('input[type=file]').setInputFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture))});
    await page.getByText('#0001',{exact:true}).first().waitFor();
    assert.equal(await page.getByText('#0001',{exact:true}).count(),2);
    await page.keyboard.press('Control+k');
    await page.locator('#search').fill('armacao');
    assert.equal(await page.getByText('#0002',{exact:true}).count(),0);
    await page.getByRole('button',{name:'Ver detalhes'}).first().click();
    await page.getByText('PAUSA_MANUAL').waitFor();
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Tabela',exact:true}).click();
    assert.equal(await page.locator('#search').inputValue(),'armacao');
    const pending = page.waitForEvent('download');
    await page.getByRole('button',{name:'Excel',exact:true}).click();
    assert.equal((await pending).suggestedFilename(),'santa-paula-kanban.xlsx');
    const response = await fetch(url+'/'+probe.replaceAll('\\','/'),{headers:{Accept:'application/json'}});
    assert.equal(response.status,403);
    assert.doesNotMatch(await response.text(),/kanban-private-test/);
  } finally {
    await browser?.close();
    server.kill();
    await rm(probe,{force:true});
    await rmdir(probeDir);
  }
});
