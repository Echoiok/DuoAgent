const test=require('node:test');
const assert=require('node:assert/strict');
const {Work,verdict}=require('../app/work');
const {safe,pack,scrub}=require('../app/evidence');
const path=require('node:path'),fs=require('node:fs');
const parent=path.resolve('.qa/tests');
fs.mkdirSync(parent,{recursive:true});
function fixture(result='修改',write=true){
  const c={folder:fs.mkdtempSync(path.join(parent,'task-')),messages:[]};
  const sent={gpt:[],gem:[]};
  class GPT {
    constructor(dir,settings,log){this.log=log}
    async ask(t){
      sent.gpt.push(t);
      if(write){
        fs.writeFileSync(path.join(c.folder,'answer.txt'),'check'+sent.gpt.length);
        this.log('file','answer.txt');
      }
      this.log('text','GPT-SELF-EVAL','1');return 'GPT-SELF-EVAL';
    }
    async steer(){return false}
    close(){}
  }
  class Gem {
    constructor(dir,settings,log){this.log=log}
    async ask(t){sent.gem.push(t);const ans=t.includes('独立验收员')?'审核结果：'+result:'CREATIVE';this.log('text',ans,'a');return ans}
    close(){}
  }
  const work=new Work(c,{retries:1,share:true},()=>{},{gpt:GPT,gem:Gem});
  return {c,sent,work};
}
test('A fresh review receives evidence but no author self-review or prior idea',async()=>{
  const {c,sent,work}=fixture('通过');
  await work.start({text:'HELLO',mode:'duo'});
  assert.equal(c.state,'审核通过');assert.equal(sent.gem.length,2);
  assert.match(sent.gpt[1],/CREATIVE/);
  assert.match(sent.gem[1],/check2/);assert.doesNotMatch(sent.gem[1],/CREATIVE|GPT-SELF-EVAL/);
});
test('Stops after configured revision budget',async()=>{
  const {c,sent,work}=fixture();
  await work.start({text:'task',mode:'blind'});
  assert.equal(sent.gpt.length,2);assert.equal(sent.gem.length,2);assert.equal(c.state,'待确认');
});
test('No evidence never produces a pass',async()=>{
  const {c,sent,work}=fixture('通过',false);
  await work.start({text:'t',mode:'blind'});
  assert.equal(sent.gem.length,0);assert.equal(c.state,'待确认');
});
test('Sharing off withholds automatic artifacts',async()=>{
  const {c,sent,work}=fixture();
  work.settings.share=false;
  await work.start({text:'t',mode:'blind'});
  assert.equal(sent.gem.length,0);assert.equal(c.state,'待确认');
});
test('Single participant runs only their own side',async()=>{
  for(const mode of ['gpt','gem']){
    const {sent,work}=fixture();await work.start({text:'t',mode});
    assert.equal(sent[mode].length,1);assert.equal(sent[mode==='gpt'?'gem':'gpt'].length,0);
  }
});
test('Review label must be explicit and final',()=>{
  assert.equal(verdict('审核结果：通过\n可能存在遗漏'),'待确认');
  assert.equal(verdict('**审核结果：修改**'),'修改');
});
test('Rejects traversal, credentials and private files',()=>{
  const {c}=fixture();assert.equal(safe(c.folder,'../outside.js'),undefined);
  for(const f of ['.env','my-secret.json','id_rsa','credentials.yaml','x.txt'])fs.writeFileSync(path.join(c.folder,f),'password=123\nhi');
  const facts=pack(c.folder,fs.readdirSync(c.folder),[]);
  assert.deepEqual(facts.names,['x.txt']);assert.doesNotMatch(JSON.stringify(facts),/123/);
  assert.doesNotMatch(scrub('Authorization: Bearer example'),/example/);
});
test('Stop closes the running participant',async()=>{
  const {c,work}=fixture();
  let ready;const started=new Promise(r=>ready=r);
  work.classes.gpt=class {
    ask(){return new Promise((res,rej)=>{this.cancel=()=>rej(Error());ready()})}
    close(){this.cancel()}
  };
  const run=work.start({text:'t',mode:'blind'});
  await started;work.stop();await run;assert.equal(c.state,'已停止');
});
