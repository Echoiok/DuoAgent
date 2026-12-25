'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {setImmediate:tick}=require('node:timers/promises');
const {locate,status}=require('../app/rpc');
const {Connections}=require('../app/connections');
const {Gemini}=require('../app/agents');

test('Gemini uses the profile installation when a shortcut has no agy in PATH or stale LOCALAPPDATA',()=>{
  fs.mkdirSync('.qa/tests',{recursive:true});
  const home=fs.mkdtempSync(path.resolve('.qa/tests/cli-'));
  const folder=path.join(home,'AppData','Local','agy','bin');
  const alt=path.join(home,'path with space');
  const file=path.join(folder,'agy.exe'),custom=path.join(alt,'agy.exe');
  const stale=path.join(home,'stale');
  fs.mkdirSync(folder,{recursive:true});fs.mkdirSync(alt);
  fs.writeFileSync(file,'');fs.writeFileSync(custom,'');
  const vars={LOCALAPPDATA:stale,USERPROFILE:home,Path:'"'+alt+'"'};
  assert.equal(locate('gem','',{},home),file);
  assert.equal(locate('gem','',{LOCALAPPDATA:stale},home),file);
  assert.equal(locate('gem','',vars,stale),file);
  assert.equal(locate('gem',custom,vars,home),custom);
  assert.equal(locate('gem',path.join(stale,'agy.exe'),vars,home),file);
  assert.equal(locate('gem','',{Path:vars.Path},stale),custom);
  assert.equal(locate('gem',__filename,{},stale),'');
  fs.mkdirSync(path.join(stale,'agy','bin','agy.exe'),{recursive:true});
  assert.equal(locate('gem','',{LOCALAPPDATA:stale},stale),'');
});

test('Explorer can use the Codex MSIX copy of agy without discovering unrelated packages',()=>{
  fs.mkdirSync('.qa/tests',{recursive:true});
  const home=fs.mkdtempSync(path.resolve('.qa/tests/desktop-'));
  const local=path.join(home,'AppData','Local');
  const put=(...parts)=>{
    const dir=path.join(local,...parts,'agy','bin');
    fs.mkdirSync(dir,{recursive:true});
    const file=path.join(dir,'agy.exe');
    fs.writeFileSync(file,'');
    return file;
  };
  const vars={LOCALAPPDATA:local,USERPROFILE:home,Path:''};
  put('Packages','OpenAI.Codex_unrelated','LocalCache','Local');
  assert.equal(locate('gem','',vars,home),'');
  const packaged=put('Packages','OpenAI.Codex_2p2nqsd0c76g0','LocalCache','Local');
  assert.equal(locate('gem','',vars,home),packaged);
  assert.equal(locate('gem',path.join(home,'removed','agy.exe'),vars,home),packaged);
  assert.equal(locate('gpt','',vars,home),'');
  const regular=put();
  assert.equal(locate('gem','',vars,home),regular);
  assert.equal(locate('gem',packaged,vars,home),packaged);
});

test('Missing while replacing an executable is retried, including the gap just before spawn',async()=>{
  const seq=['','old/agy.exe','new/agy.exe'],delays=[];
  const reply=await status('gem','',{
    find:()=>seq.shift(),pause:async ms=>delays.push(ms),
    execute:async(file,args)=>{
      if(file==='old/agy.exe')throw Object.assign(Error(),{code:'ENOENT'});
      return {stdout:args[0]==='--version'?'1.6.4':'Google OAuth',stderr:''};
    }
  });
  assert.equal(reply.file,'new/agy.exe');assert.equal(reply.ok,true);
  assert.equal(reply.version,'1.6.4');assert.equal(delays.length,2);
});

test('No CLI, timeout, sign-in and launch failure have different states and do not expose stderr',async()=>{
  const testStatus=(file,error)=>status('gem','',{
    find:()=>file,pause:async()=>{},
    execute:async()=>{if(error)throw error;return {stdout:'',stderr:'private login data'}}
  });
  const missing=await testStatus('');
  assert.equal(missing.label,'未找到 agy.exe');
  const denied=await testStatus('agy.exe',{code:'EACCES'});
  assert.equal(denied.file,'agy.exe');assert.match(denied.label,/无法启动/);
  assert.equal((await testStatus('agy.exe',{killed:true})).label,'检测超时');
  const login=await testStatus('agy.exe');
  assert.match(login.label,/登录/);assert.doesNotMatch(JSON.stringify(login),/private/);
  const client=new Gemini('',{checkClient:async()=>missing},()=>{});
  await assert.rejects(client.open(),/Gemini.*agy\.exe/);
});

const good=file=>({file,ok:true,label:'已登录'});
test('Each client reports immediately, a chat can start before catalog, duplicate checks coalesce',async()=>{
  const gpt=Promise.withResolvers(),models=Promise.withResolvers(),calls=[];
  const c=new Connections(()=>'',()=>{},{
    check:async w=>{calls.push(w);return w==='gem'?good('agy.exe'):gpt.promise},
    read:async w=>w==='gem'?models.promise:[{id:'gpt'}]
  });
  const refresh=c.refresh();
  const auth=await c.forTask('gem','');
  assert.equal(auth.ok,true);assert.equal(c.links.gpt.checking,true);
  assert.equal(c.links.gem.loading,true);assert.deepEqual(calls,['gpt','gem']);
  models.resolve([{id:'gemini'}]);await tick();
  assert.equal(c.models.gem[0].id,'gemini');
  assert.equal(c.links.gem.loading,false);
  gpt.resolve(good('codex.exe'));await refresh;await tick();
  assert.equal(c.models.gpt[0].id,'gpt');
});

test('A failed member retries on focus without polling the healthy one, and tasks update its display',async()=>{
  let clock=0,success=false;const checks=[];
  const c=new Connections(()=>'',()=>{},{
    now:()=>clock,
    check:async w=>{checks.push(w);return w==='gem'&&!success?{ok:false,label:'未找到 agy.exe'}:good(w)},
    read:async w=>[{id:w}]
  });
  await c.refresh();await tick();
  assert.equal(c.links.gem.ok,false);
  clock=1000;c.retryFailed();await tick();assert.equal(checks.length,2);
  clock=6000;success=true;c.retryFailed();c.retryFailed();await tick();
  assert.equal(c.links.gem.ok,true);assert.deepEqual(checks,['gpt','gem','gem']);
  success=false;await c.forTask('gem','');await tick();
  assert.equal(c.links.gem.ok,false);assert.deepEqual(c.models.gem,[]);
  success=true;await c.forTask('gem','');await tick();
  assert.equal(c.links.gem.ok,true);assert.equal(c.models.gem.length,1);
});

test('A late catalog from an old executable cannot overwrite a newer selection',async()=>{
  let selected='a';const slow=Promise.withResolvers();
  const c=new Connections(()=>selected,()=>{},{
    check:async(w,file)=>good(file),
    read:async(w,link)=>link.file==='a'?slow.promise:[{id:link.file}]
  });
  await c.probe('gem');await tick();selected='b';
  await c.probe('gem');await tick();
  slow.resolve([{id:'a'}]);await tick();
  await c.forTask('gem','a');await tick();
  assert.equal(c.links.gem.file,'b');assert.deepEqual(c.models.gem,[{id:'b'}]);
});

test('Catalog failure preserves a previous selection only for the same healthy CLI',async()=>{
  let fail=false;
  const c=new Connections(()=>'',()=>{},{
    check:async()=>good('agy.exe'),
    read:async()=>{if(fail)throw Error('offline');return [{id:'gemini'}]}
  });
  await c.probe('gem');await tick();fail=true;
  await c.probe('gem');await tick();
  assert.equal(c.links.gem.ok,true);assert.equal(c.links.gem.catalogError,true);
  assert.equal(c.models.gem.length,1);
});
