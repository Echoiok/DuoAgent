'use strict';
// Default: simulated providers. --dist: opt-in, two real public lookups
// against a packaged build with an isolated profile and fresh rooms.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fresh}=require('../app/history');
const real=process.argv.includes('--dist');
const qa=path.resolve('.qa');fs.mkdirSync(qa,{recursive:true});
// Test only. Gemini sometimes supplies a Google citation that redirects to
// the source. Verify the Location header, without opening an arbitrary URL.
const pythonPage=url=>/^https:\/\/(?:www\.)?python\.org\/downloads\/release\/python-3132\/?(?:[?#].*)?$/i.test(url);
async function hasOfficialSource(links){
  if(links.some(pythonPage))return true;
  const redirect=links.find(x=>/^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[a-zA-Z0-9_-]+={0,2}$/.test(x));
  if(!redirect)return false;
  const response=await fetch(redirect,{redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(20000)});
  await response.body?.cancel();
  const ok=[301,302,303,307,308].includes(response.status)&&pythonPage(response.headers.get('location')||'');
  console.log('Google citation HTTP',response.status,'Python release URL confirmed:',ok);
  return ok;
}
async function run(role){
  const temp=fs.mkdtempSync(path.join(qa,'room-ui-'));
  const env={...process.env,DUO_TEST_DIR:temp};delete env.ELECTRON_RUN_AS_NODE;
  const chat=fresh('',true);
  const settings={name:'小满',gptModel:real?env.DUO_WEB_TEST_GPT||'':'gpt-fixture-very-long-model',
    gemModel:real?env.DUO_WEB_TEST_GEM||'':'gemini-fixture-very-long-model'};
  const save=(file,x)=>fs.writeFileSync(path.join(temp,file),JSON.stringify(x));
  save('desk.json',{settings,chats:[chat],current:chat.id});
  if(!real)save('turns.json',[
    {who:'gem',next:'done',web:'done',messages:['已核对，发布日是 2 月 4 日。','来源 https://www.python.org/downloads/release/python-3132/。另见 [检索结果](https://vertexaisearch.cloud.google.com/grounding-api-redirect/sample)']},
    {who:'gpt',next:'done',start:true,messages:['我查过了。']},
    {who:'gem',next:'done',start:true,web:'failed',messages:['没搜到，等会再试。']},
    {who:'gpt',next:'done',start:true,messages:['我没有联网。']}
  ]);
  const el=await _electron.launch({executablePath:real?path.resolve('dist/DuoAgent/DuoAgent.exe'):require('electron'),
    args:real?['--user-data-dir='+temp]:[path.resolve('tools/room-harness.js')],env,timeout:30000});
  const page=await el.firstWindow(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  page.setDefaultTimeout(13000);
  const shot=async n=>{
    await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
    return page.screenshot({path:path.join(qa,(real?'dist-':'')+'web-'+n+'.png'),scale:'css'});
  };
  const choose=async key=>{
    await page.click('#webMode');
    await page.click('#menu [data-act="pickWeb"][data-key="'+key+'"]');
    await page.waitForSelector('#webMode[data-choice="'+key+'"]');
  };
  const submit=async(who,q,active=false)=>{
    const n=await page.locator('.row.me').count();
    await page.fill('textarea','@'+who+' '+q);
    await page.click('#send');
    if(active){
      await page.waitForFunction(()=>document.querySelector('#live').innerText.includes('正在搜索网页'));
      assert.equal(await page.locator('#webMode').isVisible(),false);
    }
    await page.waitForFunction(count=>!data.running&&data.chat.messages.filter(m=>m.who==='me').length>count,n,{timeout:real?200000:13000});
    const result=await page.evaluate(()=>({state:data.chat.state,models:data.chat.models,
      rows:data.chat.messages.filter(m=>m.who!=='me').map(m=>({who:m.who,text:m.text,web:m.web}))}));
    assert.equal(result.state,'已回复',result.rows.at(-1)?.text);
    return result;
  };
  const geometry=async()=>{
    const bad=await page.evaluate(()=>{
      const el=[...document.querySelectorAll('#models,#webMode,#mode,#send,#menu')].filter(x=>!x.hidden);
      const rect=el.map(x=>x.getBoundingClientRect());
      return el.filter((x,i)=>{
        const r=rect[i];
        return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight||r.width<20||
          (x.id!=='menu'&&rect.some((other,j)=>i!==j&&el[j].id!=='menu'&&r.left<other.right&&r.right>other.left));
      }).map(x=>x.id);
    });
    assert.deepEqual(bad,[]);
  };
  try{
    await el.evaluate(({BrowserWindow})=>{
      const [win]=BrowserWindow.getAllWindows();
      win.webContents.setBackgroundThrottling(false);
      win.setOpacity(0);win.setSkipTaskbar(true);win.setIgnoreMouseEvents(true);win.setFocusable(false);
    });
    assert.equal(await el.evaluate(({app})=>app.getPath('userData')),temp);
    await page.waitForSelector('#webMode[data-choice="auto"]');
    assert.equal(await page.evaluate(()=>data.version),require('../package.json').version);
    if(real){
      const query='请联网搜索 Python 官方 Python 3.13.2 发布页，核对发布日期，附一条官方网页链接。没有拿到搜索结果就直说，别凭记忆。';
      const who=role==='gem'?'Gemini':'GPT';
      const r=await submit(who,query);
      const answer=r.rows.filter(m=>m.who===role).map(m=>m.text).join('\n');
      const trace=r.rows.find(m=>m.who===role)?.web;
      console.log(JSON.stringify({who,model:r.models[role],trace,answer:answer.replace(/https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[\w=-]+/g,'[Google redirect]').slice(0,500)}));
      await shot(role);
      if(settings[role+'Model'])assert.equal(r.models[role],settings[role+'Model']);
      assert.ok(trace?.searches||trace?.pages,'No native web tool completion');
      assert.match(answer.replace(/\s/g,''),/2025(?:年|[-./])0?2(?:月|[-./])0?4|Feb(?:ruary)?\.?0?4,?2025/i);
      assert.equal(await page.locator('.row.'+role+' .web-badge:not(.pending)').count(),1);
      const links=await page.locator('.row.'+role+' .md-link').evaluateAll(list=>list.map(e=>e.dataset.key));
      assert.ok(await hasOfficialSource(links),'No verified link to the Python release page');
    }else{
      await el.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(900,640));
      await page.waitForFunction(()=>innerWidth<=902);
      await page.click('#webMode');await geometry();await shot('small');
      assert.equal(await page.locator('#menu [data-act=pickWeb]').count(),3);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#menu',{state:'hidden'});
      await choose('prefer');
      await page.click('#spaces [data-key=work]');
      await page.waitForSelector('#mode:visible');
      await page.click('#webMode');await geometry();await shot('work');
      await page.keyboard.press('Escape');
      await page.click('#spaces [data-key=group]');
      await page.waitForSelector('body.social #webMode[data-choice="prefer"]');
      await el.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1250,820));
      await submit('Gemini','查一下 Python 3.13.2 哪天发布的？',true);
      assert.equal(await page.locator('.row.gem .web-badge').count(),1);
      assert.match(await page.locator('.md-link').last().innerText(),/经 Google 跳转/);
      await page.locator('.md-link').last().click();
      assert.equal(fs.existsSync(path.join(temp,'opened.txt')),false);
      await choose('auto');
      await submit('GPT','请联网查证发布日期');
      await submit('Gemini','请联网再试一次');
      await choose('off');
      await submit('GPT','你刚刚联网了吗？');
      await page.evaluate(()=>window.duo.call('settings',{web:'invalid'}));
      assert.equal(await page.evaluate(async()=>(await window.duo.call('get')).settings.web),'off');
      assert.deepEqual(await page.locator('.web-badge').allTextContents(),['已搜索网页','未检测到搜索','搜索失败']);
      await shot('marks');await page.click('#webMode');await geometry();await shot('options');
      await page.reload();
      await page.waitForSelector('#webMode[data-choice="off"]');
      assert.deepEqual(await page.locator('.web-badge').allTextContents(),['已搜索网页','未检测到搜索','搜索失败']);
    }
    assert.deepEqual(errors,[]);
    console.log('Web UI PASS',real?'packaged '+role+', native search, date and link':'offline, small window, preference, live activity, status, persistence');
  }catch(e){
    await shot(real?role+'-error':'error').catch(()=>{});
    console.error('Renderer errors',errors);throw e;
  }finally{
    await page.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await page.waitForFunction(()=>!data.running,null,{timeout:4000}).catch(()=>{});
    await el.close();
  }
}
// Isolate each live lookup so a slow provider cannot block a different
// room or cause an exit confirmation when the timeout handler stops it.
async function main(){
  if(!real)return run();
  const only=process.argv.find(v=>v.startsWith('--only='))?.slice(7);
  if(only)assert.ok(['gpt','gem'].includes(only));
  for(const role of only?[only]:['gpt','gem']){
    try{await run(role)}catch(e){console.error(role,e);process.exitCode=1}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
