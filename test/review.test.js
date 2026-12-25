'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Work}=require('../app/work');
const {Codex,Gemini}=require('../app/agents');
const {pack,safe,scrub}=require('../app/evidence');
const logo=path.resolve('tools/logo.png');

function fixture(t,settings={},edit=()=>{}){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'DuoAgent-unit-'));
  const file=n=>path.join(root,n);
  const write=(n,s)=>fs.writeFileSync(file(n),s);
  t.after(()=>{
    assert.equal(path.dirname(root),path.resolve(os.tmpdir()));
    assert.match(path.basename(root),/^DuoAgent-unit-[\w-]+$/);
    fs.rmSync(root,{recursive:true,force:true});
  });
  const inputs=[],c={folder:root,messages:[]};
  class GPT{
    constructor(_,s,log){this.log=log}
    async ask(text){await edit({file,write,log:this.log,work,text});return 'implemented'}
    async steer(){return true}
    close(){}
  }
  class Gem{
    async ask(text,imgs){inputs.push({text,imgs});return '审核结果：通过'}
    close(){}
  }
  const work=new Work(c,{share:true,...settings},()=>{},{gpt:GPT,gem:Gem});
  const run=(images=[])=>work.start({mode:'blind',text:'更新按钮',images});
  return {c,root,file,write,work,inputs,run};
}

test('Reference attachments alone never certify a new product',async t=>{
  for(const share of [true,false]){
    const {c,run,inputs}=fixture(t,{share});
    await run([logo]);
    assert.equal(c.state,'待确认');assert.equal(inputs.length,0);
    assert.equal(c.coverage.references,1);assert.equal(c.coverage.sent,0);
  }
});

test('Successful Codex patches carry a change kind and diff, declined patches do not',()=>{
  const events=[],client=new Codex('',{},(...a)=>events.push(a));
  const change={path:'views.ts',kind:{type:'update'},diff:'@@ -1 +1 @@\n-a\n+b'};
  for(const status of ['failed','completed'])client.event('item/completed',{item:{type:'fileChange',changes:[change],status}});
  assert.deepEqual(events.filter(x=>x[0]==='file'),[['file','views.ts',change]]);
});

test('A large file is reviewed at the edited line, without its unrelated prefix',async t=>{
  const prefix='unrelated business detail\n'.repeat(17000);
  const {write,run,c,inputs}=fixture(t,{},({log,write})=>{
    write('big.ts',prefix+'const bottom=37;\n');
    log('file','big.ts',{kind:{type:'update'},diff:'@@ -17001 +17001 @@\n-const bottom=2;\n+const bottom=37;\n'});
  });
  write('big.ts',prefix+'const bottom=2;\n');
  await run([logo]);
  assert.match(inputs[0].text,/bottom=37/);assert.doesNotMatch(inputs[0].text,/unrelated business/);
  assert.equal(c.coverage.complete,true);assert.equal(c.state,'审核通过');
  assert.doesNotMatch(JSON.stringify(c),/bottom=37/);
});

test('Deletion, moves and deletion-only changes are visible without relaxing path boundaries',async t=>{
  const {write,run,inputs,c}=fixture(t,{},({file,log})=>{
    fs.unlinkSync(file('old.ts'));log('file','old.ts',{kind:{type:'delete'},diff:'deprecated line\n'});
    fs.renameSync(file('a.js'),file('b.js'));
    log('file','a.js',{kind:{type:'update',move_path:file('b.js')},diff:''});
  });
  write('old.ts','deprecated line\n');write('a.js','moved\n');await run();
  assert.match(inputs[0].text,/deprecated line/);assert.match(inputs[0].text,/a\.js/);
  assert.match(inputs[0].text,/b\.js/);assert.equal(c.state,'审核通过');
});

test('Business names survive. Token stores, dotfiles and secret values do not',t=>{
  const {root,write}=fixture(t);
  const business=['authTokens.ts','tokenizer.py','tokenManager.js'];
  const secret=['tokens.json','token.txt','secret.ts','.env','refresh_token.json','api-key.json','credentials.yaml','user-token.txt'];
  for(const name of [...business,...secret])write(name,'let x=1');
  assert.deepEqual(pack(root,[...business,...secret],[]).names.sort(),business.sort());
  assert.equal(safe(root,'../oops.ts'),undefined);
  assert.doesNotMatch(scrub('+const token = "SAMPLE_HIDDEN_VALUE";\n+let x=1'),/SAMPLE_HIDDEN/);
});

test('A tight budget shares snippets from several files and does not pass incomplete work',async t=>{
  const {run,c,inputs}=fixture(t,{},({write,log})=>{
    for(let i=0;i<15;i++){
      const n='unit'+i+'.js';
      write(n,'start\n'+'let x=1;\n'.repeat(1500)+'// END'+i);
      log('file',n);
    }
  });
  await run();
  assert.match(inputs[0].text,/END14/);
  assert.equal(c.coverage.complete,false);assert.equal(c.state,'待确认');
  assert.ok(c.coverage.partial>0);
});

test('Script changes use opt-in baseline and do not leak unchanged file head',async t=>{
  for(const broad of [false,true]){
    const start='prior_work\n'.repeat(2400);
    const {run,c,write,inputs}=fixture(t,{broad},({write})=>write('script.js',start+'changed line'));
    write('script.js',start+'old');await run();
    if(!broad){assert.equal(inputs.length,0);assert.equal(c.state,'待确认');continue}
    assert.match(inputs[0].text,/changed line/);assert.doesNotMatch(inputs[0].text,/prior_work/);
    assert.equal(c.state,'审核通过');
  }
});

test('Missing sensitive material blocks a full pass and never enters a review request',async t=>{
  const {run,c,inputs}=fixture(t,{},({write,log})=>{
    write('normal.txt','good');log('file','normal.txt');
    write('secrets.json','HIDDEN_MOCK');log('file','secrets.json',{kind:{type:'add'},diff:'HIDDEN_MOCK'});
  });
  await run();
  assert.equal(c.state,'待确认');assert.equal(c.coverage.complete,false);
  assert.doesNotMatch(inputs[0].text,/HIDDEN_MOCK|secrets\.json/);
});

test('A direct supplement stays out of the review and later other-provider history',async t=>{
  const {run,c,work,inputs}=fixture(t,{},async({write,log,work})=>{
    await work.steer('ONLY_GPT_MARK','gpt');
    await work.steer('SHARED_MARK','all');
    write('test.js','test');log('file','test.js');
  });
  c.messages.push({who:'me',tag:'仅 GPT',text:'OLD_PRIVATE'}, {who:'gpt',tag:'实现',text:'OLD_RESPONSE'});
  await run();
  assert.doesNotMatch(inputs[0].text,/ONLY_GPT_MARK/);assert.match(inputs[0].text,/SHARED_MARK/);
  await new Work(c,{share:false},()=>{},work.classes).start({mode:'gem',text:'独立咨询'});
  assert.doesNotMatch(inputs[1].text,/ONLY_GPT_MARK|OLD_PRIVATE|OLD_RESPONSE/);
  assert.match(inputs[1].text,/SHARED_MARK/);
});

test('Gemini adapter never submits a second prompt on top of an active one',async()=>{
  const member=new Gemini(null,{},()=>{});let calls=0;
  member.active=true;member.rpc={ask:async()=>{calls++}};
  assert.equal(await member.steer('more'),false);
  assert.equal(calls,0);
});

test('Missing later patches cannot certify an older state',async t=>{
  const {run,c,inputs,write}=fixture(t,{},({log,write})=>{
    write('part.js','second');
    log('file','part.js',{kind:{type:'update'},diff:'@@ -1 +1 @@\n-first\n+second'});
    write('part.js','third');
    log('file','part.js',{kind:{type:'update'},diff:''});
  });
  write('part.js','first');await run();
  assert.equal(inputs.length,0);assert.equal(c.state,'待确认');
  assert.equal(c.coverage.entries[0].reason,'缺少本轮差异');
});
test('Changes after a reported write are excluded by default, included only by explicit opt-in',async t=>{
  for(const broad of [true,false]){
    const {run,c,inputs,write}=fixture(t,{broad},({log,write})=>{
      write('part.js','second');log('file','part.js',{kind:{type:'update'},diff:'@@ -1 +1 @@\n-first\n+second'});
      write('part.js','third_after_script');
    });
    write('part.js','first');await run();
    if(broad){
      assert.match(inputs[0].text,/third_after_script/);assert.equal(c.state,'审核通过');
    }else{
      assert.equal(inputs.length,0);assert.equal(c.state,'待确认');
    }
  }
});
test('Disjoint insertions and edits do not resend an unchanged middle section',()=>{
  const {difference}=require('../app/evidence');
  const middle='prior_client_work\n'.repeat(8000);
  const diff=difference(middle+'before\n', 'new header\n'+middle+'after\n');
  assert.match(diff,/\+new header/);assert.match(diff,/\+after/);assert.match(diff,/-before/);
  assert.doesNotMatch(diff,/prior_client_work/);
});
test('The review never auto-passes a file added then removed',async t=>{
  const {run,inputs,c}=fixture(t,{},({file,write,log})=>{
    write('temp.js','temporary');log('file','temp.js',{kind:{type:'add'},diff:'temporary'});
    fs.unlinkSync(file('temp.js'));log('file','temp.js',{kind:{type:'delete'},diff:'temporary'});
  });
  await run();assert.equal(inputs.length,0);assert.equal(c.state,'待确认');
});
test('A review request failure is marked unconfirmed',async t=>{
  const {run,c,work}=fixture(t,{},({write,log})=>{write('ok.js','x');log('file','ok.js')});
  work.classes.gem=class{async ask(){throw Error('ETIMEDOUT')}close(){}};
  await run();
  assert.equal(c.state,'执行失败');assert.equal(c.coverage.delivery,'unconfirmed');
});
test('A file with redactions and a file beyond the change budget both block a pass',async t=>{
  const {run,inputs,c}=fixture(t,{},({write,log})=>{
    for(let i=0;i<81;i++){
      const file='changed-'+i+'.txt';
      write(file,i===0?'ok\npassword=DO_NOT_SEND':i===80?'UNSENT_FILE':'ok');log('file',file);
    }
  });
  await run();assert.equal(c.coverage.sent,80);assert.equal(c.coverage.partial,1);
  assert.equal(c.coverage.skipped,1);assert.equal(c.state,'待确认');
  assert.doesNotMatch(inputs[0].text,/DO_NOT_SEND|UNSENT_FILE/);
});
test('A private Gemini follow-up prevents automatically relaying the creative answer or the review',async t=>{
  for(const stage of ['独立创意','独立盲审']){
    const prompts=[];
    const {c,work}=fixture(t,{retries:2},({write,log,text})=>{
      prompts.push(text);write('demo.txt','demo');log('file','demo.txt');
    });
    let count=0;
    work.classes.gem=class{
      async ask(t){
        if(work.active.gem===stage){
          if(count++===0){await work.steer('ONLY_GEM_MARK','gem');return 'original'}
          assert.match(t,/ONLY_GEM_MARK/);
          return 'ONLY_GEM_MARK\n审核结果：修改';
        }
        return t.includes('独立验收员')?'审核结果：通过':'ordinary idea';
      }
      close(){}
    };
    await work.start({mode:stage==='独立创意'?'duo':'blind',text:'request'});
    assert.equal(count,2);assert.equal(prompts.length,1);
    assert.ok(c.messages.some(m=>m.tag?.includes('Gemini 已回复')));
    assert.equal(c.state,stage==='独立创意'?'审核通过':'待确认');
    assert.doesNotMatch(require('../app/delivery').historyFor(c.messages,'gpt'),/ONLY_GEM_MARK/);
  }
});
