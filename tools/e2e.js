'use strict';
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=path.resolve('.qa');
fs.mkdirSync(qa,{recursive:true});
const temp=fs.mkdtempSync(path.join(qa,'dist-e2e-'));
const folder=fs.mkdtempSync(path.join(qa,'demo-'));
const env={...process.env};
delete env.ELECTRON_RUN_AS_NODE;
async function run(){
  const el=await _electron.launch({executablePath:path.resolve('dist/DuoAgent/DuoAgent.exe'),args:['--user-data-dir='+temp],env,timeout:25000});
  const page=await el.firstWindow();
  try{
    const dir=await el.evaluate(({app})=>app.getPath('userData'));
    assert.equal(path.resolve(dir),temp);
    await el.evaluate(({dialog},[folder,logo])=>{
      dialog.showOpenDialog=async(_,opts)=>({canceled:false,filePaths:[opts.properties.includes('openDirectory')?folder:logo]});
    },[folder,path.resolve('tools/logo.png')]);
    page.on('pageerror',e=>console.error(e.message));
    await page.locator('#folder').click();
    await page.locator('#addimage').click();
    await page.waitForSelector('#att button');
    await page.locator('#mode').click();
    await page.locator('[data-key=blind]').click();
    await page.locator('textarea').fill('根据附图的图标，用一句中文描述它的颜色和形状，写入当前目录的 icon.txt。仅写这一个文件，不运行命令，无需生成图片。');
    await page.locator('#send').click();
    await page.waitForSelector('.row.me',{timeout:8000});
    await page.waitForSelector('.sys.result',{timeout:235000});
    const state=await page.evaluate(()=>window.duo.call('get'));
    console.log('Result:',state.chat.state,state.chat.models,state.chat.messages.map(m=>[m.who,m.tag,m.text.slice(0,375)]));
    await page.screenshot({path:path.join(qa,'verified.png'),scale:'css'});
    assert.ok(fs.statSync(path.join(folder,'icon.txt')).size>5);
    assert.equal(state.chat.state,'审核通过');
    assert.equal(state.version,require('../package.json').version);
    const coverage=state.chat.coverage;
    assert.equal(coverage.references,1);
    assert.equal(coverage.delivery,'answered');
    assert.equal(coverage.complete,true);
    assert.ok(coverage.entries.some(e=>e.file==='icon.txt'&&e.status==='已送审'));
    await page.reload();await page.waitForSelector('.row.gem',{timeout:6000});
    await page.click('#info');
    await page.waitForSelector('#coverage');
    assert.match(await page.innerText('#coverage'),/icon\.txt/);
    assert.match(await page.innerText('#coverage'),/1 张手动参考图/);
    await page.click('#modal [data-act=dismiss]');
    await page.click('.hist.active .room-more');
    await page.click('#roomMenu [data-act=rename]');
    await page.fill('#roomTitle','图标配色测试');
    await page.click('[data-act=saveTitle]');
    await page.click('.hist.active .room-more');
    await page.click('#roomMenu [data-act=archive]');
    await page.click('[data-act=archives]');
    await page.click('#history [data-act=select]');
    await page.waitForSelector('#archivedNote');
    assert.equal(await page.locator('textarea').isVisible(),false);
    await page.click('#archivedNote button');
    await page.waitForSelector('textarea:visible');
    assert.equal(await page.locator('.hist.active .cut').innerText(),'图标配色测试');
    await page.click('.hist.active .room-more');
    await page.screenshot({path:path.join(qa,'verified-room.png'),scale:'css'});
    console.log('PACKAGED E2E PASS',state.version,coverage.entries);
  }finally{
    await page.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await page.waitForTimeout(500).catch(()=>{});
    await el.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
