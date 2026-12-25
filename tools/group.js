const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=path.resolve('.qa');
fs.mkdirSync(qa,{recursive:true});
const staged=process.argv.includes('--stage');
const relay=process.argv.includes('--relay');
async function run(){
  const temp=fs.mkdtempSync(path.join(qa,'group-'));
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const el=await _electron.launch({executablePath:path.resolve(staged?'.qa/release':'dist','DuoAgent','DuoAgent.exe'),args:['--user-data-dir='+temp],env,timeout:25000});
  const p=await el.firstWindow();
  try{
    if(process.argv.includes('--hidden'))await el.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0];
      win.webContents.setBackgroundThrottling(false);
      win.setOpacity(0);win.setSkipTaskbar(true);win.setIgnoreMouseEvents(true);win.setFocusable(false);
    });
    assert.equal(path.resolve(await el.evaluate(({app})=>app.getPath('userData'))),temp);
    p.setDefaultTimeout(26000);
    await p.waitForFunction(()=>data.models.gpt.length&&data.models.gem.length);
    await p.locator('[data-key=group]').click();
    await p.waitForSelector('body.social');
    await p.locator('#models').click();
    await p.selectOption('#pick-gpt','gpt-6.3-astra');
    await p.selectOption('#pick-gem','gemini-4-neon-medium');
    await p.locator('#steps button').filter({hasText:/^低$/}).click();
    await p.locator('[data-act=saveModels]').click();
    await p.waitForFunction(()=>data.settings.gemModel==='gemini-4-neon-medium');
    const request=relay?'来玩甜品店起名接龙。Gemini 你先来，只用一句选一种水果。接着 GPT 分两条独立消息发送，一条取甜品名，第二条给甜品写广告词。最后 Gemini 接着用一句话问我会不会买刚才那款甜品，等我来答。':'大家好！这是群聊功能测试。第一位请说一个水果名字，第二位请把刚才那种水果做成一道甜品。每人只说一句。';
    await p.fill('textarea',request);
    await p.click('#send');
    await p.waitForFunction(()=>data.chat.state && !data.running,null,{timeout:170000});
    const c=await p.evaluate(()=>data.chat);
    console.log(c.state,c.models,c.messages.map(m=>m.text));
    await p.waitForTimeout(350);
    await p.screenshot({path:path.join(qa,relay?'group-relay.png':'group-real.png'),scale:'css'});
    if(relay){
      const turns=c.messages.filter(m=>m.delivery);
      console.log(c.group,turns.map(m=>[m.who,m.part,m.delivery]));
      assert.deepEqual(turns.map(m=>m.who),['gem','gpt','gem']);
      assert.deepEqual(turns.map(m=>m.part),[1,2,1]);
      assert.equal(c.group.reason,'player');
      assert.match(await p.innerText('#live'),/轮到你了/);
      assert.equal(await p.locator('.row.joint').count(),1);
      assert.equal(await p.locator('#log .row').count(),5);
      await p.reload();await p.waitForSelector('[data-act=continue]');
      assert.equal(await p.locator('#log .row').count(),5);
    }
    assert.equal(c.state,'已回复');assert.equal(c.models.gem,'gemini-4-neon-medium');
    assert.equal(c.gptEffort,'low');assert.equal(c.effortFallback,false);
    assert.ok(c.messages.some(m=>m.who==='gpt')&&c.messages.some(m=>m.who==='gem'));
    assert.ok(!c.folder);console.log('GROUP PASS');
  }finally{
    await p.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await p.waitForTimeout(500).catch(()=>{});
    await el.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
