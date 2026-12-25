const {_electron}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..');
const qa=path.join(root,'.qa');
const staged=process.argv.includes('--stage');
const packaged=staged||process.argv.includes('--dist');
const errors=[];
async function test() {
  fs.mkdirSync(qa,{recursive:true});
  const temp=fs.mkdtempSync(path.join(qa,'test-'));
  const env={...process.env,DUO_TEST_DIR:temp};
  delete env.ELECTRON_RUN_AS_NODE;
  const exe=packaged?path.resolve(staged?'.qa/release':'dist','DuoAgent','DuoAgent.exe'):require('electron');
  const el=await _electron.launch({executablePath:exe,args:packaged?['--user-data-dir='+temp]:[root],env,timeout:25000});
  try{
    const page=await el.firstWindow();
    if(process.argv.includes('--hidden')){
      // Keep a diagnostic run separate from whichever app the user is using.
      await el.evaluate(({BrowserWindow})=>{
        const [win]=BrowserWindow.getAllWindows();
        win.webContents.setBackgroundThrottling(false);
        win.setOpacity(0);
        win.setSkipTaskbar(true);
        win.setIgnoreMouseEvents(true);
        win.setFocusable(false);
      });
    }
    page.setDefaultTimeout(15000);
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    const btn=(a)=>page.locator('[data-act="'+a+'"]').first();
    await page.waitForSelector('#art svg');
    const capture=async n=>page.screenshot({scale:'css',path:path.join(qa,(packaged?'dist-':'')+n+'.png')});
    // Reproduce opening settings while the startup login checks are in flight.
    await page.locator('#user button').evaluate(button=>button.click());
    assert.doesNotMatch(await page.locator('#modal').innerText(),/未找到/);
    assert.ok((await page.innerText('#modal h2')).includes('v'+require('../package.json').version));
    await page.fill('#myname','还没保存的昵称');
    await page.fill('#gemModel','custom-test');
    await page.waitForFunction(()=>['gpt','gem'].every(w=>document.querySelector('#cli-'+w)?.textContent.includes('已登录')),null,{timeout:28000});
    assert.match(await page.innerText('#path-gem'),/agy\.exe$/i);
    assert.match(await page.innerText('#path-gpt'),/codex\.exe$/i);
    assert.equal(await page.inputValue('#myname'),'还没保存的昵称');
    assert.equal(await page.inputValue('#gemModel'),'custom-test');
    await capture('connected');
    const phases=await page.evaluate(()=>{
      const current=data;
      const gem=state=>paint({...current,links:{...current.links,gem:state}});
      gem({checking:true});
      const pending=document.querySelector('#path-gem').textContent;
      gem({ok:false,file:'',label:'未找到 agy.exe'});
      const missing=document.querySelector('#path-gem').textContent;
      gem({ok:false,file:"C:\\It's here\\agy.exe",label:'请使用订阅登录'});
      const login=document.querySelector('#login-gem').textContent;
      paint(current);
      return {pending,missing,login};
    });
    assert.doesNotMatch(phases.pending,/未找到/);
    assert.match(phases.missing,/%LOCALAPPDATA%\\agy\\bin\\agy\.exe/);
    assert.match(phases.login,/& 'C:\\It''s here\\agy\.exe' login/);
    assert.equal(await page.inputValue('#gemModel'),'custom-test');
    // The settings dialog and picker reuse the same native dialog element.
    // Let Chromium finish dispatching the first close before showing it again.
    await page.evaluate(()=>{
      window.settingsClosed=new Promise(resolve=>document.querySelector('#modal')
        .addEventListener('close',()=>resolve(true),{once:true}));
    });
    await btn('dismiss').click();
    await page.evaluate(()=>window.settingsClosed);
    await page.locator('#models').click();
    await page.waitForSelector('#modal[open] #pick-gem');
    await page.waitForFunction(()=>data.models.gpt.length>0&&data.models.gem.length>0,null,{timeout:45000});
    // A closed dialog keeps its old controls in the DOM. Only test a live picker.
    assert.ok(await page.locator('#modal[open] #pick-gem').isVisible(),'Model picker closed before the catalog arrived');
    for(const w of ['gpt','gem']){
      const count=await page.evaluate(w=>data.models[w].length,w);
      assert.equal(await page.locator('#pick-'+w+' option').count(),count+1);
      assert.match(await page.innerText('#hint-'+w),/已从客户端/);
    }
    await page.selectOption('#pick-gem',{index:1});
    const picked=await page.inputValue('#pick-gem');
    const adjustable=await page.evaluate(()=>data.models.gpt.find(m=>m.efforts.length>1));
    if(adjustable){
      await page.selectOption('#pick-gpt',adjustable.id);
      assert.equal(await page.locator('#steps button').count(),adjustable.efforts.length);
      await page.press('#effort','End');
      assert.equal(await page.inputValue('#effort'),String(adjustable.efforts.length-1));
      await capture('slider');
    }
    await btn('refreshModels').click();
    await page.waitForFunction(()=>Object.values(data.links).some(l=>l.checking||l.loading));
    await page.waitForFunction(()=>Object.values(data.links).every(l=>l.ok&&!l.loading),null,{timeout:55000});
    assert.equal(await page.inputValue('#pick-gem'),picked);
    if(adjustable)assert.equal(await page.inputValue('#effort'),String(adjustable.efforts.length-1));
    assert.equal(await page.locator('#modal').isVisible(),true);
    await btn('dismiss').click();
    console.log('Live status, model catalog refresh and unsaved edits PASS');
    await capture('home');
    await page.locator('[data-key="group"]').click();
    await page.waitForSelector('body.social');
    await capture('group');
    await btn('models').click();
    await page.locator('#pick-gpt').selectOption({index:1});await page.locator('#pick-gem').selectOption({index:2});
    await btn('saveModels').click();await page.waitForFunction(()=>data.settings.gptModel && data.settings.gemModel);
    await page.locator('[data-key="work"]').click();await page.waitForSelector('body:not(.social)');
    console.log('catalog',await page.evaluate(()=>[data.models.gpt.length,data.models.gem.length]));
    console.log('home',await page.locator('body').innerText());
    await page.evaluate(()=>{const svg=document.querySelector('#logo svg');svg.setAttribute('width',256);svg.setAttribute('height',256);Object.assign(svg.style,{position:'fixed',top:'80px',left:'350px',zIndex:300});document.body.style.background='transparent';document.querySelector('main').style.visibility='hidden'});
    await page.locator('#logo svg').screenshot({path:path.join(qa,'logo.png'),scale:'css',omitBackground:true});
    await page.reload();await page.waitForSelector('#art svg');
    await btn('fun').click();
    await page.waitForSelector('.plain');
    assert.equal(await page.locator('.av:visible').count(),0);
    await btn('fun').click();
    await btn('modes').click();
    await page.locator('[data-act=choose][data-key=gem]').click();
    assert.match(await page.locator('#mode').innerText(),/Gemini/);
    await btn('settings').click();await page.locator('#myname').fill('Moon');
    await btn('save').click();
    await page.getByText('Moon',{exact:true}).waitFor();
    await btn('modes').click();await page.locator('[data-act=choose][data-key=duo]').click();
    await btn('preferences').click();await page.locator('#rounds').selectOption('2');
    await page.locator('#share').uncheck();await btn('savePrefs').click();
    await page.reload();
    await page.waitForSelector('#user button');
    const prefs=await page.evaluate(async()=> (await window.duo.call('get')).settings);
    assert.equal(prefs.retries,2);assert.equal(prefs.share,false);assert.equal(prefs.name,'Moon');
    await page.setViewportSize({width:920,height:650});
    await page.waitForTimeout(200);await capture('small');
    const r=await page.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      return [rect('#suggest').bottom,rect('#bottom').top,rect('#composer').right,innerWidth];
    });
    assert.ok(r[0]<r[1] && r[2]<r[3],JSON.stringify(r));
    await page.setViewportSize({width:1250,height:840});
    await page.evaluate(()=>{
      const c=data.chat;c.state='审核通过';c.messages=[
      {who:'me',tag:'双人协作',text:'请做一个夜间阅读界面，保留我的书签位置。'},
      {who:'gem',tag:'独立创意',text:'建议在切换夜间模式后锁定首行的位置，减少页面跳动。'},
      {who:'gpt',tag:'实现',text:'已经更新 **阅读器**，保存当前可见段落的位置。\\n<img src=x onerror="throw 1">'},
      {who:'gem',tag:'独立盲审',text:'已核对截图，切换前后首行一致。\\n审核结果：通过'}
      ].map(m=>({...m,at:Date.now()}));paint(data);
    });
    await capture('conversation');
    assert.equal(await page.locator('#suggest:visible').count(),0);
    assert.equal(await page.locator('.bubble img').count(),0);
    await btn('info').click();await page.waitForSelector('dialog[open]');await btn('dismiss').click();
    assert.deepEqual(errors,[]);
    console.log('UI PASS',packaged?'dist':'dev',r);
  }finally{await el.close()}
}
test().catch(e=>{console.error(e,errors);process.exitCode=1});
