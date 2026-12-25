'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {EventEmitter}=require('node:events');
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {category,tempFolder,dispose,cleanupPending,gemSelection}=require('../app/runtime');
const {Followups,historyFor}=require('../app/delivery');
const {Rpc}=require('../app/rpc');
const {Work}=require('../app/work');
test('Model selection honors the request, then the session, then an advertised Gemini model',()=>{
  const session={models:{currentModelId:'other-v1',availableModels:[{modelId:'other-v1'},{modelId:'gemini-future-3'}]}};
  assert.equal(gemSelection(session,'explicit').model,'explicit');
  assert.equal(gemSelection(session).model,'gemini-future-3');
  session.models.currentModelId='gemini-removed';
  assert.equal(gemSelection(session).model,'gemini-future-3');
  session.models.currentModelId='gemini-future-3';assert.equal(gemSelection(session).fallback,undefined);
  assert.equal(gemSelection({models:{currentModelId:'gemini-active'}}).model,'gemini-active');
  assert.equal(gemSelection({models:{availableModels:[]},configOptions:[{id:'model',currentValue:'other',options:[{options:[{value:'gemini-nested'}]}]}]}).model,'gemini-nested');
  assert.throws(()=>gemSelection({models:{currentModelId:'other'}}),/模型列表/);
});
test('Cleanup waits for the client to exit and only removes a directory created by this process',async()=>{
  const dir=tempFolder('review');
  fs.mkdirSync(path.join(dir,'cache'));fs.writeFileSync(path.join(dir,'cache','demo.txt'),'1');
  const fake=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null});
  const p=dispose(dir,fake);
  assert.ok(fs.existsSync(dir));assert.equal(await dispose(os.tmpdir()),false);
  fake.emit('close');await cleanupPending();assert.equal(await p,true);
  assert.ok(!fs.existsSync(dir));assert.equal(await dispose(dir),false);
  assert.equal(await dispose(tempFolder('talk')),true);
  assert.throws(()=>tempFolder('../other'));
});
test('Stderr provides diagnostic categories only, and only when observed',async()=>{
  const tags=[],raw='EACCES hidden-user-text';
  const rpc=new Rpc(process.execPath,['-e','process.stderr.write('+JSON.stringify(raw)+')'],os.tmpdir());
  rpc.onDiagnostic=x=>tags.push(x);
  await new Promise(resolve=>rpc.child.once('close',resolve));
  assert.deepEqual(tags,['本机权限不足']);assert.equal(category('hidden-user-text'),'');
  const w=new Work({messages:[]},{diagnostics:false},()=>{});
  w.log('gem','diagnostic',category(raw));assert.equal(w.diagnostics.length,0);
  w.settings.diagnostics=true;
  for(let i=0;i<30;i++)w.log(i%2?'gem':'gpt','diagnostic',category(raw));
  assert.equal(w.diagnostics.length,12);
  assert.doesNotMatch(JSON.stringify([tags,w.diagnostics,w.chat]),/hidden-user-text/);
});
function fixture(){
  const host={usage:{gem:0},base:{},turn:{gem:'n'},emit(){},check(){if(this.cancel)throw Error('已停止')}};
  return {host,queue:new Followups(host,'独立盲审')};
}
test('On failure queued notes are unconfirmed, excluded from future context, and never marked replied',async()=>{
  const {queue}=fixture(),m={label:'仅补充给 Gemini',who:'me',text:'hidden',audience:'gem'},progress={files:['demo.txt']};
  queue.add('note',m,{privateNote:true});queue.add('files',progress,{progress:true});
  await assert.rejects(queue.drain('first',{async ask(){assert.match(m.tag,/处理中/);throw Error('rejected')}}));
  queue.close();assert.equal(m.failed,true);assert.match(m.tag,/未确认/);
  assert.match(progress.text,/未确认/);assert.equal(historyFor([m],'gem'),'');
});
test('New supplements wait for the current answer and cannot escape the stage after cancellation',async()=>{
  const {host,queue}=fixture(),a={label:'a'},b={label:'b'},c={label:'c'};
  let count=0;
  queue.add('request-a',a);
  const last=await queue.drain('first',{async ask(text){
    count++;
    if(count===1){queue.add('request-b',b);assert.doesNotMatch(text,/request-b/);return 'one'}
    assert.match(a.tag,/已回复/);assert.match(text,/request-b/);return 'two';
  }});
  assert.equal(last,'two');assert.equal(count,2);
  queue.add('request-c',c);host.cancel=true;queue.close();
  assert.match(c.tag,/已取消/);assert.throws(()=>queue.add('later',{}),/已停止/);
});
