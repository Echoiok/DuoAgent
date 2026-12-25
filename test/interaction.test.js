const test=require('node:test');
const assert=require('node:assert/strict');
const {Work}=require('../app/work');
const path=require('node:path'),fs=require('node:fs');
const parent=path.resolve('.qa/tests');
fs.mkdirSync(parent,{recursive:true});
test('In-flight steering, optional file progress, live idea relay and isolated final verification',{timeout:5000},async()=>{
  const c={folder:fs.mkdtempSync(path.join(parent,'test-')),messages:[]};
  const got=[],sent=[];let notify,finish,accept;
  const ready=new Promise(r=>notify=r);
  class A {
    constructor(dir,settings,log){this.log=log}
    async ask(){
      return new Promise(r=>{
        finish=r;
        setImmediate(()=>{
          fs.writeFileSync(path.join(c.folder,'a.txt'),'task');
          this.log('file','a.txt');notify();
        })
      });
    }
    async steer(text){got.push(text);if(text.includes('Gemini'))finish('PRIVATE');return true}
    close(){}
  }
  class B {
    async ask(t){
      if(t.includes('独立验收员')){
        assert.doesNotMatch(t,/PRIVATE|进度通知|NEW IDEA|仅给作者/);
        assert.match(t,/追加/);return '审核结果：通过';
      }
      if(t.includes('进度通知')){sent.push(t);return 'NEW IDEA'}
      return new Promise(r=>accept=r)
    }
    async steer(){assert.fail('concurrent ACP prompt')}
    close(){}
  }
  const w=new Work(c,{share:true,progress:true,retries:1},()=>{},{gpt:A,gem:B});
  const promise=w.start({text:'TASK',mode:'duo'});
  await ready;
  await w.steer('仅给作者','gpt');
  await w.steer('追加','all');
  assert.equal(sent.length,0);
  accept('FIRST IDEA');
  await promise;
  assert.equal(c.state,'审核通过');
  assert.match(got[0],/仅给作者/);assert.match(got[1],/追加/);assert.match(got[2],/NEW IDEA/);
  assert.match(sent[0],/追加/);assert.doesNotMatch(sent[0],/仅给作者/);assert.match(sent[0],/a\.txt/);
});
test('Unreported concurrent files stay out of default review',async()=>{
  const c={folder:fs.mkdtempSync(path.join(parent,'other-')),messages:[]};
  class A{
    async ask(){fs.writeFileSync(path.join(c.folder,'unrelated.txt'),'untouched');return 'ok'}
    close(){}
  }
  const w=new Work(c,{share:true},()=>{},{gpt:A});
  await w.start({text:'task',mode:'blind'});
  assert.equal(c.state,'待确认');
});

test('A late GPT acknowledgement is resolved before the review starts',{timeout:4000},async()=>{
  for(const accepted of [false,true]){
    const c={folder:fs.mkdtempSync(path.join(parent,'ack-')),messages:[]};
    let ready,finish,ack,review;
    const started=new Promise(r=>ready=r);
    class Author{
      constructor(_,s,log){this.log=log}
      async ask(){
        fs.writeFileSync(path.join(c.folder,'answer.txt'),'x');this.log('file','answer.txt');
        return new Promise(r=>{finish=r;ready()});
      }
      async steer(){return new Promise(r=>ack=r)}
      close(){}
    }
    class Reviewer{
      async ask(t){review=t;return '审核结果：通过'}
      close(){}
    }
    const w=new Work(c,{share:true},()=>{},{gpt:Author,gem:Reviewer});
    const run=w.start({mode:'blind',text:'task'});await started;
    const submitted=w.steer('LATE_NOTE','all').then(()=>true,()=>false);
    finish('done');await new Promise(r=>setImmediate(r));
    assert.equal(review,undefined);ack(accepted);
    assert.equal(await submitted,accepted);await run;
    assert.equal(review.includes('LATE_NOTE'),accepted);
    assert.equal(c.messages.some(m=>m.text==='LATE_NOTE'),accepted);
  }
});
