'use strict';
// Real desktop, IPC and file store with deterministic providers and a fixture
// created underneath .qa. Never accesses a user's projects or credentials.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fresh}=require('../app/history');
const qa=path.resolve('.qa');fs.mkdirSync(qa,{recursive:true});
const temp=fs.mkdtempSync(path.join(qa,'room-ui-')),root=path.join(temp,'mini-workspace');
const env={...process.env,DUO_TEST_DIR:temp};delete env.ELECTRON_RUN_AS_NODE;
const save=(file,x)=>fs.writeFileSync(path.join(temp,file),JSON.stringify(x));
const read=()=>JSON.parse(fs.readFileSync(path.join(temp,'desk.json'),'utf8'));
const room=fresh(root),other=fresh('',true);
room.title='角色属性 · 复活次数';other.title='灵感草稿 · 猫与狗';
const sample=['## 角色调整','- 场景切换时保留进度','- 补给点重置次数','',
  '|角色|调整前|调整后|','|---|---|---|','|小龙|1|3|','|小猫|1|3|',
  '\x60\x60\x60js','const lives = 3; // 出生时初始化','\x60\x60\x60',
  '[设计说明](https://example.org/game)'].join('\n');
room.messages=Array.from({length:208},(_,i)=>({id:'row-'+i,at:Date.now(),who:i%2?'gpt':'me',
  text:i===207?sample:i===206?'帮我对照一下这次改动。':'msg-'+i}));
other.messages=[{id:'other',who:'me',at:Date.now(),text:'猫能听见鼠标的声音吗？'}];
fs.mkdirSync(root);
fs.writeFileSync(path.join(root,'player.js'),'const lives=1;\n');
save('desk.json',{settings:{name:'开发者'},chats:[room,other],current:room.id});
save('turns.json',[]);
async function session(test){
  const el=await _electron.launch({executablePath:require('electron'),args:[path.resolve('tools/room-harness.js')],env,timeout:25000});
  const p=await el.firstWindow(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.setDefaultTimeout(8500);
  try{
    await el.evaluate(({BrowserWindow,dialog})=>{
      const win=BrowserWindow.getAllWindows()[0];
      win.webContents.setBackgroundThrottling(false);
      win.setOpacity(0);win.setSkipTaskbar(true);win.setIgnoreMouseEvents(true);win.setFocusable(false);
      dialog.showMessageBox=async()=>({response:0});
    });
    assert.equal(await el.evaluate(({app})=>app.getPath('userData')),temp);
    await p.waitForSelector('#history .hist');
    await test(p,n=>p.screenshot({scale:'css',path:path.join(qa,'review-'+n+'.png')}));
    assert.deepEqual(errors,[]);
  }catch(e){
    await p.screenshot({path:path.join(qa,'review-error.png'),scale:'css'}).catch(()=>{});
    console.error('Renderer errors',errors);throw e;
  }finally{
    await p.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await p.waitForFunction(()=>!data.running,null,{timeout:2000}).catch(()=>{});
    await el.close();
  }
}
const act=(p,n)=>p.locator('[data-act="'+n+'"]:visible').first().click();
const pick=(p,n)=>p.locator('#roomMenu [data-act="'+n+'"]').click();
const hist=(p,key)=>p.locator('#history [data-act=select][data-key="'+key+'"]');
async function run(){
  let created;
  await session(async(p,shot)=>{
    assert.equal(await p.locator('#log .row').count(),100);
    await p.waitForSelector('.bubble table');
    assert.equal(await p.locator('.bubble li').count(),2);
    await p.click('.md-link');
    assert.equal(fs.existsSync(path.join(temp,'opened.txt')),false);
    await p.click('.hist.active .room-more');await p.waitForSelector('#roomMenu:visible');
    await shot('menu');
    await p.keyboard.press('Escape');await p.waitForSelector('#roomMenu[hidden]',{state:'attached'});
    await act(p,'earlier');assert.equal(await p.locator('#log .row').count(),200);
    await act(p,'earlier');assert.equal(await p.locator('#log .row').count(),208);
    assert.equal(await p.locator('#log .bubble').first().innerText(),'msg-0');
    await hist(p,other.id).click({button:'right'});
    await pick(p,'rename');
    await p.fill('#roomTitle','  ');await p.press('#roomTitle','Enter');
    await p.waitForFunction(()=>document.querySelector('#modalError').textContent.includes('名称'));
    await p.fill('#roomTitle','周末的灵感 <b>猫派</b>');await p.press('#roomTitle','Enter');
    await p.waitForFunction(()=>!modal.open);
    assert.equal(await hist(p,other.id).innerText(),'周末的灵感 <b>猫派</b>');
    assert.equal(await hist(p,other.id).locator('b').count(),0);
    assert.equal(await p.evaluate(()=>data.chat.id),room.id);
    await hist(p,other.id).click({button:'right'});await pick(p,'archive');
    await p.waitForFunction(()=>document.querySelector('#archCount').textContent==='1');
    assert.equal(await hist(p,other.id).count(),0);
    await act(p,'archives');await act(p,'search');await p.fill('#search','没有匹配');
    assert.equal(await p.locator('#history .hist').count(),0);
    await p.fill('#search','猫派');await hist(p,other.id).click();
    await p.waitForSelector('#archivedNote');await shot('archive');
    assert.equal(await p.locator('textarea').isVisible(),false);
    await assert.rejects(p.evaluate(()=>window.duo.call('send',{text:'should fail'})),/归档/);
    await p.click('#archivedNote button');await p.waitForSelector('textarea:visible');
    assert.equal(await p.locator('.bubble').first().innerText(),'猫能听见鼠标的声音吗？');
    await p.click('#new');await p.waitForSelector('body.empty');
    created=await p.evaluate(()=>data.chat.id);
    await p.fill('textarea','不要覆盖的输入草稿');
    await p.click('#new');await p.waitForFunction(k=>data.chat.id!==k,created);
    await hist(p,created).click();
    assert.equal(await p.inputValue('textarea'),'不要覆盖的输入草稿');
    await p.click('.hist.active .room-more');await pick(p,'rename');
    await p.fill('#roomTitle','新话题');await act(p,'saveTitle');
    await p.click('.hist.active .room-more');await pick(p,'archive');
    await act(p,'archives');await hist(p,created).click();await p.click('#archivedNote button');
    assert.equal(await p.inputValue('textarea'),'不要覆盖的输入草稿');
    await p.click('.hist.active .room-more');await pick(p,'archive');
    await act(p,'recent');await hist(p,room.id).click();
    await p.click('#pref');await p.check('#diagnostics');await act(p,'savePrefs');
    await p.click('#mode');await p.click('[data-act=choose][data-key=blind]');
    await p.evaluate(()=>{window.patches=0;window.duo.onAppend(()=>{window.patches++})});
    await p.fill('textarea','把复活次数改为 3 次');await p.click('#send');
    await p.waitForFunction(()=>document.querySelector('#log .row:last-child .bubble')?.textContent==='正在检查角色设置。');
    assert.ok(await p.evaluate(()=>window.patches>0));
    await p.click('.hist.active .room-more');
    for(const cmd of ['archive','remove']){
      assert.equal(await p.locator('#roomMenu [data-act='+cmd+']').isDisabled(),true);
      await assert.rejects(p.evaluate(cmd=>window.duo.call(cmd,{id:data.chat.id}),cmd),/请先停止/);
    }
    await p.keyboard.press('Escape');
    await p.click('#mode');await p.click('[data-act=choose][data-key=gpt]');
    await p.fill('textarea','私下检查一次');
    const task=await p.evaluate(()=>data.task);
    fs.writeFileSync(path.join(temp,'proceed'),'ready');
    await p.waitForFunction(()=>!data.running&&data.chat.state==='待确认');
    await assert.rejects(p.evaluate(task=>window.duo.call('send',{text:'late',to:'gpt',task}),task),/任务已结束/);
    assert.match(await p.innerText('#mode'),/仅 GPT/);
    assert.equal(await p.inputValue('textarea'),'私下检查一次');
    await p.click('#info');await p.waitForSelector('#coverage');
    assert.match(await p.innerText('#coverage'),/unreported\.txt/);
    assert.match(await p.innerText('#coverage'),/变更片段/);
    assert.match(await p.innerText('#coverage'),/审核范围不完整/);
    assert.doesNotMatch(await p.innerText('#coverage'),/材料完整/);
    assert.match(await p.innerText('#diagnosticLog'),/连接异常/);
    await shot('coverage');await act(p,'dismiss');
    await p.setViewportSize({width:900,height:640});
    assert.ok(await p.evaluate(()=>['#historyBar','#rail','body'].every(s=>document.querySelector(s).scrollWidth<=document.querySelector(s).clientWidth)));
    await shot('small');
    console.log('UI: markdown, pagination, context menu, archive, drafts, working-room guard, stream and coverage PASS');
  });
  const snapshot=read();
  assert.equal(snapshot.chats.find(c=>c.id===other.id).title,'周末的灵感 <b>猫派</b>');
  assert.ok(snapshot.chats.find(c=>c.id===created).archived);
  assert.ok(!JSON.stringify(snapshot).includes('连接异常'));
  await session(async p=>{
    await act(p,'archives');await hist(p,created).click();
    await p.click('.hist.active .room-more');await pick(p,'remove');
    assert.match(await p.innerText('#modal'),/新话题/);
    await p.keyboard.press('Escape');assert.equal(await hist(p,created).count(),1);
    await p.click('.hist.active .room-more');await pick(p,'remove');await act(p,'confirm');
    await p.waitForFunction(k=>data.list.every(c=>c.id!==k),created);
    await act(p,'recent');await hist(p,room.id).click();
    await p.click('#info');assert.doesNotMatch(await p.innerText('#diagnosticLog'),/连接异常/);
    await act(p,'dismiss');
    await p.click('.hist.active .room-more');await pick(p,'remove');await act(p,'confirm');
    await p.waitForFunction(k=>data.list.every(c=>c.id!==k),room.id);
  });
  const final=read();
  assert.equal(final.chats.some(c=>[created,room.id].includes(c.id)),false);
  assert.ok(final.chats.some(c=>c.id===other.id));
  assert.equal(fs.readFileSync(path.join(root,'player.js'),'utf8'),'const lives=3;\n');
  console.log('UI: full restart, offline diagnostics, cancel & confirm, project file untouched PASS');
}
run().catch(e=>{console.error(e);process.exitCode=1});
