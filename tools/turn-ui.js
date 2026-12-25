'use strict';
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=path.resolve('.qa');
fs.mkdirSync(qa,{recursive:true});
const input='来场友好辩论，猫和狗谁更适合当程序员的搭档？Gemini你先选一个吧';
const demo=[
  {who:'gem',messages:['我先站猫这边。','它能陪你安静写代码。'],next:'peer'},
  {who:'gpt',messages:['可你家猫踩到键盘上怎么办？'],next:'peer'},
  {who:'gem',messages:['给它一个纸箱就好了。','你平时喜欢安静还是想有人叫你出门走走？'],next:'player'}
];
function recording(){
  if(!fs.existsSync(path.join(qa,'debate.json')))return demo;
  const {chat}=JSON.parse(fs.readFileSync(path.join(qa,'debate.json'),'utf8'));
  const turns=[];
  for(const row of chat.messages)if(row.part){
    if(row.part===1)turns.push({who:row.who,messages:[]});
    const t=turns.at(-1);t.messages.push(row.text);
    if(row.delivery)t.next=row.delivery.decision;
  }
  return turns.at(-1)?.next==='player'?turns:demo;
}
async function run(){
  fs.mkdirSync(qa,{recursive:true});
  const temp=fs.mkdtempSync(path.join(qa,'room-ui-'));
  const record=recording();
  fs.writeFileSync(path.join(temp,'turns.json'),JSON.stringify(record));
  const env={...process.env,DUO_TEST_DIR:temp};delete env.ELECTRON_RUN_AS_NODE;
  const el=await _electron.launch({executablePath:require('electron'),args:[path.resolve('tools/room-harness.js')],env,timeout:25000});
  const page=await el.firstWindow(),errors=[];
  try{
    if(process.argv.includes('--hidden'))await el.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0];
      win.webContents.setBackgroundThrottling(false);
      win.setOpacity(0);win.setSkipTaskbar(true);win.setIgnoreMouseEvents(true);win.setFocusable(false);
    });
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(8000);
    assert.equal(await el.evaluate(({app})=>app.getPath('userData')),temp);
    await page.click('[data-key="group"]');
    await page.waitForSelector('body.social');
    await page.click('[data-act="chatSettings"]');
    assert.equal(await page.inputValue('#chatLimit'),'8');
    await page.selectOption('#chatLimit','12');
    await page.click('[data-act=saveChat]');
    await page.waitForFunction(()=>data.settings.chatLimit===12);
    await page.fill('textarea',input);
    await page.click('#send');
    await page.waitForSelector('.row.gem');
    await page.waitForSelector('.row.gpt');
    const capture=name=>page.screenshot({scale:'css',path:path.join(qa,name+'.png')});
    await capture('room-running');
    await page.waitForFunction(()=>!data.running&&data.chat.group?.reason==='player',null,{timeout:65000});
    await page.waitForTimeout(300);
    await capture('room-result');
    let c=await page.evaluate(()=>data.chat);
    assert.equal(c.group.turns,record.length);
    assert.equal(c.messages.length,record.flatMap(x=>x.messages).length+1);
    assert.deepEqual(c.messages.slice(1).map(m=>m.text),record.flatMap(x=>x.messages));
    assert.equal(await page.locator('.row.joint').count(),record.flatMap(x=>x.messages).length-record.length);
    assert.match(await page.innerText('#live'),/轮到你了/);
    assert.doesNotMatch(await page.innerText('#log'),/DO_NOT_PUBLISH|结束了|"messages"/);
    const atBottom=()=>page.evaluate(()=>{const box=document.querySelector('#scroll');return box.scrollHeight-box.clientHeight-box.scrollTop});
    assert.ok(await atBottom()<6,'follow newest replies');
    await page.setViewportSize({width:906,height:641});
    await page.reload();
    await page.waitForSelector('[data-act=continue]');
    assert.equal(await page.evaluate(()=>data.settings.chatLimit),12);
    await page.click('[data-act=continue]');
    await page.waitForSelector('[data-act=floor]');
    await page.click('[data-act=floor]');
    await page.waitForSelector('[data-act=floor][aria-pressed=true]');
    await capture('room-pause');
    await page.waitForFunction(()=>!data.running&&data.chat.group?.reason==='player');
    assert.equal(await page.locator('.row.me').count(),1);
    assert.equal(await page.evaluate(()=>data.chat.group.turns),1);
    await page.click('[data-act=continue]');
    await page.waitForFunction(()=>data.running&&data.chat.messages.at(-1)?.part===1);
    await page.click('#stop');
    await page.waitForFunction(()=>!data.running&&data.chat.group?.reason==='stopped');
    const stopped=await page.locator('.row').count();
    await page.waitForTimeout(900);
    assert.equal(await page.locator('.row').count(),stopped);
    await page.click('[data-act=continue]');
    await page.waitForSelector('[data-act=floor]');
    await page.fill('textarea','@Gemini 我想问另一个问题');
    await page.press('textarea','Enter');
    await page.waitForFunction(()=>data.chat.group?.queued===1);
    await page.waitForFunction(()=>!data.running&&data.chat.group?.reason==='done');
    assert.equal(await page.evaluate(()=>data.chat.messages.at(-1).who),'gem');
    await page.click('#fun');
    await page.waitForSelector('.plain');
    assert.equal(await page.locator('.av:visible').count(),0);
    await page.click('#info');
    await page.waitForSelector('dialog[open]');
    await capture('room-info');
    await page.click('[data-act=dismiss]');
    await page.reload();
    await page.waitForSelector('.row.me');
    assert.equal(await page.locator('.row.me').count(),2);
    assert.deepEqual(errors,[]);
    console.log('ROOM UI PASS',record.length,'speaker turns,',c.messages.length-1,'agent bubbles, pause/stop/interject/reload OK');
  }finally{
    await page.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await page.waitForTimeout(300).catch(()=>{});
    await el.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
