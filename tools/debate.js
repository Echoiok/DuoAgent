'use strict';
const {Work}=require('../app/work');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const chat={folder:'',messages:[],mode:'group'};
const options={social:true,name:'测试用户',chatLimit:8,gptModel:'gpt-6.3-astra',gemModel:'gemini-helium-xhigh'};
const t=Date.now();
let count=0,was='';
const log=[];
const job=new Work(chat,options,()=>{
  const at=Date.now()-t;
  const active=Object.keys(job.active);
  assert.ok(active.length<=1);
  const label=JSON.stringify(job.active);
  if(label!==was){was=label;log.push({at,active:{...job.active}})}
  while(count<chat.messages.length){
    const m=chat.messages[count++];
    console.log(at,m.who,m.part,m.text);
    log.push({at,speaker:m.who,text:m.text});
  }
});
async function run(){
  const timer=setTimeout(()=>job.stop(),420000);
  try{
    await job.start({mode:'group',text:'来场友好辩论，猫和狗谁更适合当程序员的搭档？Gemini你先选一个吧'});
    console.log(chat.state,chat.group,chat.models,chat.usage);
    fs.mkdirSync('.qa',{recursive:true});
    fs.writeFileSync(path.resolve('.qa','debate.json'),JSON.stringify({chat,log},null,2));
    const speakers=chat.messages.filter(m=>m.delivery).map(m=>m.who);
    assert.equal(chat.state,'已回复');
    assert.equal(speakers[0],'gem');
    assert.ok(speakers.length>=3,'Expected actual debate with a response to the rebuttal');
    for(let i=1;i<speakers.length;i++)assert.notEqual(speakers[i],speakers[i-1]);
    assert.ok(speakers.length<=options.chatLimit);
    assert.ok(chat.messages.every(m=>!m.text.includes('"next":')&&!m.text.includes('"messages":')));
    console.log('DEBATE PASS');
  }finally{clearTimeout(timer)}
}
run().catch(e=>{console.error(e);process.exitCode=1});
