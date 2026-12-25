'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {Work}=require('../app/work');
const {preference,decision,verdict,attachText,pendingReview}=require('../app/review');
const {fresh}=require('../app/history');
const {sharedRoot,snapshot}=require('../app/evidence');
const {render}=require('../app/markdown');

function fixture(t,{dir='project',settings={},author,judge}={}){
  const base=fs.mkdtempSync(path.join(os.tmpdir(),'DuoAgent-check-'));
  assert.ok(path.basename(base).startsWith('DuoAgent-check-'));
  t.after(()=>fs.rmSync(base,{recursive:true,force:true}));
  const root=path.join(base,dir);fs.mkdirSync(root);
  const file=p=>path.join(root,p);
  const c=fresh(root),calls=[],reviews=[],edits=[],closed=[];
  let writers=0,readers=0;
  class Writer{
    constructor(d,s,log){writers++;this.log=log}
    async ask(text,images){
      const n=edits.push({text,images});calls.push(work.active.gpt);
      const log=this.log;
      const put=(content,name='result.md')=>{
        const p=file(name);
        const exists=fs.existsSync(p),prior=exists?fs.readFileSync(p,'utf8'):'';
        fs.writeFileSync(p,content);
        log('file',p,{kind:{type:exists?'update':'add'},diff:'@@ -1 +1 @@\n-'+prior+'\n+'+content});
      };
      const result=author?await author({n,text,log,put,file,work}):(put('stage '+n),'STATUS_PRIVATE');
      log('text',result,'end');return result;
    }
    async steer(){return true}
    close(){closed.push('gpt')}
  }
  class Reader{
    constructor(d,s,log){this.log=log;this.id=++readers}
    async ask(text,images){
      calls.push(work.active.gem);
      const idea=work.active.gem==='独立创意';
      const n=idea?0:reviews.push({text,images,id:this.id});
      const result=idea?'CREATIVE_PRIVATE':await judge({n,text,images,work});
      this.log('text',result,'gem');return result;
    }
    close(){closed.push(this.id)}
  }
  const work=new Work(c,{share:true,retries:'until',...settings},()=>{}, {gpt:Writer,gem:Reader});
  const run=(mode='blind',text='更新结果文档')=>work.start({mode,text});
  return {c,file,run,calls,reviews,edits,work,closed,writers:()=>writers};
}
const pass='核对了正文。\n审核结果：通过';
test('Settings migrate the historical default, preserve opt-outs and honor a new explicit one-round limit',()=>{
  for(const x of [{},{retries:1},{retries:'until'}])assert.equal(preference(x),'until');
  for(const n of [0,2,3])assert.equal(preference({retries:n}),n);
  assert.equal(preference({retries:1,reviewConfigured:true}),1);
  assert.equal(decision('**审核结果：补证**'),'补证');
  assert.equal(decision('审核结果：需用户决定'),'需用户决定');
  for(const row of ['应该可以通过','无法通过','审核结果：通过\n但还有缺陷','审核结果：未通过','不通过']){
    assert.equal(decision(row),'');assert.notEqual(verdict(row),'通过');
  }
});
for(const mode of ['blind','duo'])test(mode+' — screenshot pending verdict, evidence request and three fixes converge in order',async t=>{
  const extra=mode==='duo'?1:0; // The writer finishes before the independent idea in this fixture.
  const queue=['缺提交依据和运行记录。\n审核结果：待确认','修复另外一个问题。\n审核结果：修改','还需要验收证据。\n审核结果：补证',pass];
  const f=fixture(t,{judge:({n,text})=>{
    assert.match(text,new RegExp('stage '+(n+extra)));
    assert.doesNotMatch(text,/STATUS_PRIVATE|CREATIVE_PRIVATE|缺提交依据和运行记录|修复另外一个问题|还需要验收证据/);
    return queue[n-1];
  }});
  await f.run(mode,'原始需求甲');
  assert.equal(f.c.state,'审核通过',JSON.stringify([f.calls,f.c.messages.filter(m=>m.who==='sys').slice(-2)]));
  assert.equal(f.c.review.round,3);
  assert.equal(f.writers(),1);assert.equal(f.edits.length,4+extra);
  assert.equal(new Set(f.reviews.map(m=>m.id)).size,4);
  assert.deepEqual(f.calls,['实现',...(mode==='duo'?['独立创意','评估创意']:[]),'独立盲审','返工 1','复审 1','返工 2','复审 2','返工 3','复审 3']);
  for(let i=1;i<=3;i++){
    assert.ok(f.edits[i+extra].text.includes(queue[i-1]));
    assert.ok(f.edits[i+extra].text.includes('原始需求甲'));
  }
});
test('Until mode does not impose the old three-revision cap',async t=>{
  const f=fixture(t,{judge:({n})=>n===7?pass:'需要修正\n审核结果：修改'});
  await f.run();assert.equal(f.c.state,'审核通过');assert.equal(f.c.review.round,6);
  assert.equal(f.reviews.length,7);
});
test('Give the author a chance to supply missing output and do not certify an attachment alone',async t=>{
  const f=fixture(t,{author({put,n}){if(n===2)put('now available');return 'done'},judge:()=>pass});
  await f.run();assert.equal(f.c.state,'审核通过');assert.equal(f.edits.length,2);assert.equal(f.reviews.length,1);
  assert.match(f.edits[1].text,/没有收到可独立检查的成品/);
});
test('Repeated stale evidence and two-state cycles pause instead of spending indefinitely',async t=>{
  for(const variant of ['unchanged','cycle']){
    const f=fixture(t,{author({n,put}){
      if(n>6)throw Error('runaway loop');
      put(variant==='cycle'?String(n%2):'identical');return 'changing commentary '+n;
    },judge:({n})=>'换一种说法'+n+'\n审核结果：待确认'});
    await f.run();
    assert.equal(f.c.state,'待确认');assert.equal(f.c.review.reason,'stalled');
    assert.equal(f.reviews.length,variant==='cycle'?4:3);
    assert.ok(pendingReview(f.c));
  }
});
test('Duplicate patch events on an existing file do not fake progress',async t=>{
  const f=fixture(t,{author({n,file,log}){
    if(n>5)throw Error('unbounded');
    fs.writeFileSync(file('old.js'),'new');
    log('file','old.js',{kind:{type:'update'},diff:'@@ -1 +1 @@\n-old\n+new'});
    return 'new';
  },judge:()=> '审核结果：修改'});
  fs.writeFileSync(f.file('old.js'),'old');
  await f.run();
  assert.equal(f.c.review.reason,'stalled');assert.equal(f.reviews.length,3);
});
test('Changed image bytes trigger re-review even with the same filename',async t=>{
  const f=fixture(t,{author({n,file}){fs.writeFileSync(file('duo-review-1.png'),Buffer.alloc(20+n,n));return 'preview'},
    judge:({n})=>n===5?pass:'审核结果：修改'});
  await f.run();assert.equal(f.c.state,'审核通过');assert.equal(f.reviews.length,5);
});
test('Explicit choices and malformed conclusions pause without inferring approval',async t=>{
  for(const [answer,reason] of [['请选甲或乙。\n审核结果：需用户决定','decision'],['应该通过','format']]){
    const f=fixture(t,{judge:()=>answer});
    await f.run();assert.equal(f.c.state,'待确认');assert.equal(f.c.review.reason,reason);
    assert.equal(f.edits.length,1);
  }
});
test('A missing conclusion gets one clarification with the same reviewer before any repair',async t=>{
  const f=fixture(t,{judge:({n})=>['有一处遗漏','请加上遗漏的文字。\n审核结果：修改',pass][n-1]});
  await f.run();
  assert.equal(f.c.state,'审核通过');
  assert.deepEqual(f.reviews.map(x=>x.id),[1,1,2]);
  assert.match(f.reviews[1].text,/重述完整的审核意见/);
  assert.equal(f.edits.length,2);
  assert.match(f.edits[1].text,/加上遗漏的文字/);
});
test('A repeated coverage gap cannot be fixed by rephrasing the proof or a partial pass',async t=>{
  const f=fixture(t,{author({n,put}){
    if(n>5)throw Error('runaway loop');
    put('A'.repeat(16500)+n);
    return '\x60\x60\x60duo-proof\nTests updated '+n+'\n\x60\x60\x60';
  },judge:()=>pass});
  await f.run();
  assert.equal(f.c.state,'待确认');assert.equal(f.c.review.reason,'stalled');
  assert.equal(f.c.coverage.complete,false);assert.equal(f.reviews.length,3);
});
test('An explicit fixed budget is respected even if the verdict is pending',async t=>{
  for(const retries of [0,1,2,3]){
    const f=fixture(t,{settings:{retries},judge:()=> '审核结果：待确认'});
    await f.run();assert.equal(f.c.review.reason,'limit');assert.equal(f.edits.length,retries+1);
  }
});
test('Private Gemini supplements never reach GPT, including manual resume',async t=>{
  const f=fixture(t,{judge:async({n,work})=>{
    if(n===1)await work.steer('PERSONAL_NOTE','gem');
    return 'PERSONAL_NOTE\n审核结果：待确认';
  }});
  await f.run();
  assert.equal(f.edits.length,1);assert.equal(f.c.review.reason,'private');
  assert.equal(pendingReview(f.c),undefined);
});
test('Shared supplements are preserved across automatic review, not just the first prompt',async t=>{
  const f=fixture(t,{judge:async({n,work})=>{
    if(n===1)await work.steer('also keep local storage','all');
    return n<3?'审核结果：修改':pass;
  }});
  await f.run();assert.equal(f.c.state,'审核通过');
  assert.ok(f.edits[1].text.includes('also keep local storage'));
  assert.ok(f.reviews[2].text.includes('also keep local storage'));
});
test('Stop while fixing cancels the author before another independent session can start',async t=>{
  const f=fixture(t,{author({n,put,work}){
    if(n===1)put('first');else work.stop();
    return 'done';
  },judge:()=> '审核结果：修改'});
  await f.run();assert.equal(f.c.state,'已停止');assert.equal(f.reviews.length,1);
  assert.equal(pendingReview(f.c),undefined);
});
test('Desktop never walks or submits unrelated assets, even with broad changes enabled',async t=>{
  const f=fixture(t,{dir:'Desktop',settings:{broad:true},author({file,put}){
    fs.mkdirSync(file('Everything/fbx/UI'),{recursive:true});
    for(let i=0;i<6;i++)fs.writeFileSync(file('Everything/fbx/UI/asset'+i+'.png'),'unrelated');
    fs.writeFileSync(file('do-not-share.txt'),'unrelated');
    put('actual report','DuoAgent-review.md');return 'done';
  },judge:({text,images})=>{
    assert.equal(images.length,0);
    assert.doesNotMatch(text,/Everything|asset\d|unrelated|do-not-share/);
    assert.match(text,/actual report/);return pass;
  }});
  fs.writeFileSync(f.file('other-file.txt'),'unrelated');
  await f.run();
  assert.equal(f.c.state,'审核通过');
  assert.equal(f.c.coverage.focused,true);assert.equal(f.c.coverage.skipped,0);
  assert.deepEqual(f.c.files,['DuoAgent-review.md']);
  const prior=await snapshot(f.c.folder,{baseline:true});
  assert.equal(prior.originals.size,0);assert.equal(prior.data.size,0);
  assert.ok(sharedRoot(f.c.folder));assert.ok(sharedRoot(f.file('custom'),[f.file('custom')]));
  assert.equal(sharedRoot(f.file('Game')),false);
});
test('Written evaluations can be reviewed, but operational commentary never becomes the deliverable',async t=>{
  const f=fixture(t,{author({n}){
    return 'SELF_ASSESSMENT\n\x60\x60\x60duo-report\nVersion '+n+'\n\x60\x60\x60\n\x60\x60\x60duo-proof\nrelease commit\n\x60\x60\x60\nPRIVATE_TAIL';
  },judge:({n,text})=>{
    assert.match(text,/release commit/);assert.match(text,new RegExp('Version '+n));
    assert.doesNotMatch(text,/SELF_ASSESSMENT|PRIVATE_TAIL/);
    return n===1?'审核结果：待确认':pass;
  }});
  await f.run('blind','请从不同方面评价这个项目');
  assert.equal(f.c.state,'审核通过');assert.equal(f.reviews.length,2);
});
test('An unchanged written report survives a late creative suggestion, never a later revision',async t=>{
  const f=fixture(t,{author({n}){
    return n===1?'\x60\x60\x60duo-report\nMy evaluation\n\x60\x60\x60':'Suggestions would change the scope.';
  },judge:({text})=>{
    assert.match(text,/My evaluation/);
    assert.doesNotMatch(text,/Suggestions would change/);
    return '审核结果：修改';
  }});
  await f.run('duo','不要修改代码，只从几个方面评价项目。');
  assert.equal(f.reviews.length,1);
  assert.deepEqual(f.calls,['实现','独立创意','评估创意','独立盲审','返工 1','补交正文']);
  assert.equal(f.c.state,'待确认');
});
test('A plain reply can be resubmitted for review without relaying unmarked commentary or counting a fix',async t=>{
  const f=fixture(t,{author({n,text}){
    if(n===1)return 'PRIVATE_COMMENT. 暂缓发行';
    if(n===2)assert.match(text,/原文不变/);
    return '\x60\x60\x60duo-report\n'+(n===2?'暂缓发行':'暂缓发行，6 项通过')+'\n\x60\x60\x60';
  },judge:({text,n})=>{
    assert.match(text,/暂缓发行/);assert.doesNotMatch(text,/PRIVATE_COMMENT/);
    return n===1?'请写明通过的数量。\n审核结果：补证':pass;
  }});
  await f.run('blind','请只做发布评估，不要创建或修改文件。');
  assert.equal(f.c.state,'审核通过');assert.equal(f.c.review.round,1);
  assert.deepEqual(f.calls,['实现','补交正文','独立盲审','返工 1','复审 1']);
});
test('Author-marked evidence alone cannot replace implementation, bypass redaction or override sharing',async t=>{
  const only='\x60\x60\x60duo-report\nI am done\n\x60\x60\x60\n\x60\x60\x60duo-proof\nok\n\x60\x60\x60';
  const f=fixture(t,{author(){return only},judge:()=>pass});
  await f.run('blind','实现一个功能');assert.equal(f.c.state,'待确认');assert.equal(f.reviews.length,0);
  const g=fixture(t,{author(){return only},settings:{share:false},judge:()=>pass});
  await g.run('blind','评估');assert.equal(g.reviews.length,0);
  const proof={coverage:{entries:[],partial:0,skipped:0,sent:0},names:[],parts:[]};
  attachText(proof,only.replace('I am done','password=HIDDEN'),'评估');
  assert.doesNotMatch(JSON.stringify(proof),/HIDDEN/);assert.equal(proof.coverage.complete,false);
  assert.match(render(only.replace('I am done','## 结论\n- 已核实')),/md-title.*<ul><li>已核实/);
  assert.match(render(only),/review-proof/);assert.doesNotMatch(render(only.replace('I am done','<script>bad')) ,/<script>/);
});
test('Manual resume starts with a fix, keeps the original scope and avoids replaying creative work',async t=>{
  const f=fixture(t,{judge:()=>pass});
  Object.assign(f.c,{state:'待确认',mode:'duo',messages:[
    {who:'me',tag:'双人协作',text:'original brief',audience:'team'},
    {who:'me',tag:'共同补充',text:'shared input',audience:'team'},
    {who:'gem',tag:'独立盲审',text:'fix the title\n审核结果：待确认',id:'review-1'},
    {who:'sys',tag:'result',text:'待确认'}]});
  const revision=pendingReview(f.c);
  assert.equal(revision.id,'review-1');
  revision.note='make it short';
  await f.work.start({mode:'duo',text:revision.request,revision});
  assert.deepEqual(f.calls,['返工 1','复审 1']);assert.equal(f.c.state,'审核通过');
  for(const s of ['original brief','shared input','make it short','fix the title'])assert.ok(f.edits[0].text.includes(s));
  assert.equal(f.c.messages.filter(m=>m.text==='original brief').length,1);
  assert.equal(pendingReview(f.c),undefined);
});
