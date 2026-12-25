'use strict';
// End-to-end renderer, IPC and persistence checks with two local provider stubs.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const qa=path.resolve('.qa');
fs.mkdirSync(qa,{recursive:true});
const temp=fs.mkdtempSync(path.join(qa,'room-ui-'));
const env={...process.env,DUO_TEST_DIR:temp};
delete env.ELECTRON_RUN_AS_NODE;
const save=(file,x)=>fs.writeFileSync(path.join(temp,file),JSON.stringify(x));
const models=[
  {name:'GPT · Astra',id:'gpt-astra',default:true,efforts:['low','medium','high','xhigh','max','ultra','persistent'],defaultEffort:'medium'},
  {name:'GPT · Luna',id:'gpt-luna',efforts:['low','medium','high'],defaultEffort:'low'},
  {name:'GPT · Basic',id:'gpt-basic'}
];
const ready={file:'C:\\Tools\\agy.exe',label:'已登录',ok:true};
function setClient(status){
  save('clients.json',{gpt:{catalog:models,status:{file:'C:\\Tools\\codex.exe',ok:true,label:'已登录'}},gem:{status,catalog:[{name:'Gemini',id:'gemini-test'}]}});
}
save('turns.json',[
  {who:'gem',messages:['对，我落了十二月。','一年是 360 元。'],next:'peer',reaction:{kind:'correction',to:1,emoji:'👍'}},
  {who:'gpt',start:true,messages:['按月付到十月就刚好 300。'],next:'peer'},
  {who:'gem',start:true,messages:['十月以后再用，年付就划算了。'],next:'done'}
]);
const app=()=>_electron.launch({executablePath:require('electron'),args:[path.resolve('tools/room-harness.js')],env,timeout:25000});
async function session(check){
  const el=await app(),p=await el.firstWindow(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  p.setDefaultTimeout(8500);
  try{
    await el.evaluate(({BrowserWindow})=>{
      const win=BrowserWindow.getAllWindows()[0];
      win.webContents.setBackgroundThrottling(false);
      win.setOpacity(0);win.setSkipTaskbar(true);win.setIgnoreMouseEvents(true);win.setFocusable(false);
    });
    assert.equal(await el.evaluate(({app})=>app.getPath('userData')),temp);
    await p.waitForFunction(()=>data?.links?.gem?.ok!==undefined&&data.models.gpt.length);
    await check(p,name=>p.screenshot({path:path.join(qa,'feature-'+name+'.png'),scale:'css'}));
    assert.deepEqual(errors,[]);
  }catch(e){
    await p.screenshot({path:path.join(qa,'feature-error.png'),scale:'css'}).catch(()=>{});
    console.error('Renderer errors',errors);throw e;
  }finally{
    await p.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await el.close();
  }
}

async function run(){
  setClient({file:'',ok:false,label:'未找到 agy.exe'});
  await session(async(p,capture)=>{
    const act=a=>p.locator('[data-act="'+a+'"]').first();
    await p.click('#gemHelp');
    await p.waitForSelector('#gemSetup');
    assert.ok((await p.innerText('#modal h2')).includes('v'+require('../package.json').version));
    await p.fill('#myname','未保存的名字');
    assert.match(await p.innerText('#gemSetup'),/antigravity.google\/cli\/install\.ps1/);
    await capture('missing');
    const copied=()=>fs.readFileSync(path.join(temp,'copied.txt'),'utf8');
    await p.click('[data-act=copyInstall]');
    await p.waitForFunction(()=>document.querySelector('#gemSetup .primary').textContent.includes('已复制'));
    assert.equal(copied(),await p.textContent('#gemSetup code'));
    await p.click('[data-act=agyGuide]');
    await p.evaluate(()=>window.duo.call('get'));
    assert.equal(fs.readFileSync(path.join(temp,'opened.txt'),'utf8'),'https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli');
    setClient({file:ready.file,ok:false,label:'尚未登录'});
    await p.click('#gemSetup .recheck');
    await p.waitForSelector('[data-act="copyLogin"]');
    assert.equal(await p.locator('[data-act=copyInstall]').count(),0);
    assert.match(await p.innerText('#login-gem'),/agy\.exe' login/);
    await capture('login');
    await p.click('[data-act=copyLogin]');
    await p.waitForFunction(()=>document.querySelector('#gemSetup .primary').textContent.includes('已复制'));
    assert.equal(copied(),"& '"+ready.file+"' login");
    setClient(ready);await p.click('#gemSetup .recheck');
    await p.waitForFunction(()=>data.links.gem.ok&&data.models.gem.length);
    assert.ok(await p.locator('#gemSetup').isHidden());
    assert.equal(await p.inputValue('#myname'),'未保存的名字');
    await act('dismiss').click();
    assert.ok(await p.locator('#gemHelp').isHidden());
    console.log('CLI setup: missing -> sign-in -> connected, unsaved fields intact');
    await p.click('#models');
    await p.waitForSelector('#effort');
    await p.press('#effort','ArrowRight');
    assert.equal(await p.inputValue('#pick-gpt'),'gpt-astra');
    assert.equal(await p.innerText('#intensity'),'高');
    await p.click('#steps button:nth-child(4)');
    await p.selectOption('#pick-gpt','gpt-luna');
    assert.equal(await p.innerText('#intensity'),'跟随 Codex');
    assert.equal(await p.locator('#steps button').count(),3);
    await p.press('#effort','End');
    await p.selectOption('#pick-gpt','gpt-basic');
    assert.ok(await p.locator('#effort').isHidden());
    await p.selectOption('#pick-gpt','gpt-astra');
    assert.equal(await p.innerText('#intensity'),'特高');
    await capture('slider');
    await act('saveModels').click();
    await p.waitForFunction(()=>data.settings.gptEfforts['gpt-astra']==='xhigh');
    assert.deepEqual(await p.evaluate(()=>data.settings.gptEfforts),{'gpt-astra':'xhigh','gpt-luna':'high'});
    await p.click('#models');
    await p.selectOption('#pick-gpt','gpt-luna');await p.click('#autoEffort');await act('dismiss').click();
    assert.equal(await p.evaluate(()=>data.settings.gptEfforts['gpt-luna']),'high');
    console.log('Model slider: keyboard, labels, switch, save, cancel');
    const field=p.locator('textarea');
    await field.fill('foo@gpt.com');
    assert.ok(await p.locator('#mentions').isHidden());
    await field.fill('@GPT 一段粘贴的文字');
    assert.match(await p.innerText('#mode'),/双人协作/);
    await field.fill('@');await p.click('#mention-gem');
    assert.match(await p.innerText('#mode'),/仅 Gemini/);
    await field.fill('');
    assert.match(await p.innerText('#mode'),/双人协作/);
    await p.click('[data-key=group]');
    await p.waitForSelector('body.social');
    await field.fill('你好，请看这里');
    await field.evaluate(t=>t.setSelectionRange(3,3));
    await field.press('@');
    await p.waitForSelector('#mentions');
    assert.equal(await p.locator('#mentions button').count(),2);
    if(await p.locator('#mentions.below').count())assert.ok(await p.locator('#suggest').isHidden());
    await capture('mentions');
    await field.press('ArrowDown');await field.press('Enter');
    assert.equal(await field.inputValue(),'你好， @Gemini 请看这里');
    assert.equal(await p.locator('#log .row').count(),0);
    await field.fill('@');
    await field.dispatchEvent('compositionstart');
    await field.press('Enter');
    await field.dispatchEvent('compositionend');
    assert.equal(await p.locator('#log .row').count(),0);
    await field.fill('＠gP');await field.press('Tab');
    assert.equal(await field.inputValue(),'@GPT ');
    await field.fill('@');await field.press('Escape');
    assert.ok(await p.locator('#mentions').isHidden());
    await field.fill('@ge');await p.click('#mention-gem');
    assert.equal(await field.inputValue(),'@Gemini ');
    await field.press('End');await p.keyboard.insertText('漏了十二月，全年是 360。');
    await field.press('Enter');
    await p.waitForFunction(()=>data.chat.group?.reason==='done'&&!data.running);
    assert.equal(await p.locator('.row.gpt').count(),0);
    assert.equal(await p.locator('.row.gem').count(),2);
    assert.equal(await p.textContent('.row.me .address.gem'),'@Gemini');
    assert.match(await p.innerText('.me .chips'),/👍.*Gemini/s);
    assert.equal(await p.locator('.me .react-action').count(),0);
    await p.locator('#log .av.gem').first().click({button:'right'});
    assert.equal(await field.inputValue(),'@Gemini ');
    await field.fill('');
    await p.locator('#crew .av.gpt').click({button:'right'});
    assert.equal(await field.inputValue(),'@GPT ');
    await p.keyboard.insertText('十个月呢？');await field.press('Enter');
    await p.waitForFunction(()=>data.chat.messages.at(-1).who==='gpt'&&!data.running);
    assert.equal(await p.locator('.row.gpt').count(),1);
    await p.locator('#log .av.gpt').click({button:'right'});
    assert.equal(await field.inputValue(),'@GPT ');
    await field.fill('保留这份草稿');
    console.log('Mentions: email, mid-draft, fullwidth, keyboard, avatar, solo routing');
    const row=p.locator('.row.gpt').last();
    await row.hover();await row.locator('.like').click();
    await row.locator('.reaction-chip[aria-pressed=true]').waitFor();
    await row.locator('.more-reactions').click();await p.waitForSelector('#reactions');
    await capture('reactions');
    await p.click('#reactions [title="有启发"]');
    await row.locator('.reaction-chip[data-emoji="💡"]').waitFor();
    assert.equal(await row.locator('.reaction-chip').count(),1);
    await row.locator('.reaction-chip').click();await row.locator('.chips:empty').waitFor({state:'attached'});
    assert.equal(await field.inputValue(),'保留这份草稿');
    const joint=p.locator('.row.joint').first();
    await joint.hover();await joint.locator('.like').click();
    await joint.locator('.reaction-chip').waitFor();
    await row.hover();await row.locator('.more-reactions').click();
    await p.click('#reactions [title="说到点上了"]');
    await row.locator('.reaction-chip[data-emoji="🎯"]').waitFor();
    await capture('room');
    const rejected=await p.evaluate(async()=>{
      const m=data.chat.messages[0];
      try{await window.duo.call('react',{chatId:data.chat.id,messageId:m.id,emoji:'👍',who:'gem'});return false}catch{return true}
    });
    assert.ok(rejected);
    await p.click('#pref');await p.uncheck('#aiReactions');await act('saveChat').click();
    await p.waitForFunction(()=>data.settings.aiReactions===false);
    await p.setViewportSize({width:904,height:644});
    await p.click('#models');await p.waitForSelector('#effort');
    await capture('small');
    const bounds=await p.evaluate(()=>{const d=document.querySelector('dialog');return [d.scrollWidth,d.clientWidth]});
    assert.equal(bounds[0],bounds[1]);
    await act('dismiss').click();
    console.log('Reactions: actor validation, grouped bubbles, toggle, switch, disable future AI reactions');
  });
  await session(async p=>{
    assert.equal(await p.locator('.reaction-chip').count(),3);
    assert.match(await p.innerText('.gpt .chips'),/🎯/);
    assert.equal(await p.evaluate(()=>data.settings.aiReactions),false);
    assert.deepEqual(await p.evaluate(()=>data.settings.gptEfforts),{'gpt-astra':'xhigh','gpt-luna':'high'});
    await p.click('#models');
    await p.click('#autoEffort');await p.click('[data-act=saveModels]');
    await p.waitForFunction(()=>!data.settings.gptEfforts['gpt-astra']);
    assert.equal(await p.evaluate(()=>data.settings.gptEfforts['gpt-luna']),'high');
    console.log('FEATURE UI PASS: persisted chips, toggle and per-model settings after a full restart');
  });
}
run().catch(e=>{console.error(e);process.exitCode=1});
