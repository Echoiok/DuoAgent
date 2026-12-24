const test=require('node:test');
const assert=require('node:assert/strict');
const {Work}=require('../app/work');
const path=require('node:path'),fs=require('node:fs');
const parent=path.resolve('.qa/tests');
fs.mkdirSync(parent,{recursive:true});
test('In-flight steering, optional file progress, live idea relay and isolated final verification',async()=>{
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
        assert.doesNotMatch(t,/PRIVATE|进度通知|NEW IDEA/);
        assert.match(t,/追加/);return '审核结果：通过';
      }
      return new Promise(r=>accept=r)
    }
    async steer(text){sent.push(text);accept('NEW IDEA');return true}
    close(){}
  }
  const w=new Work(c,{share:true,progress:true,retries:1},()=>{},{gpt:A,gem:B});
  const promise=w.start({text:'TASK',mode:'duo'});
  await ready;
  await w.steer('追加','gpt');
  await promise;
  assert.equal(c.state,'审核通过');
  assert.match(got[0],/追加/);assert.match(got[1],/NEW IDEA/);assert.match(sent[0],/a\.txt/);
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
