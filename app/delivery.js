'use strict';
const {rubric}=require('./review');
const names={gpt:'GPT',gem:'Gemini'};
const scope=mode=>mode==='gem'||mode==='gpt'?mode:'team';

// Work messages are provider-scoped unless they were explicitly shared.
// For pre-0.3.1 history infer only unambiguous labels. A room stays public.
function canRead(m,who){
  if(m.who==='sys'||m.failed)return false;
  if(m.audience)return m.audience==='team'||m.audience===who;
  if(m.who!=='me')return m.who===who;
  if(['双人协作','独立盲审','补充给 GPT、Gemini','补充给 Gemini、GPT'].includes(m.tag))return true;
  return m.tag==='仅 '+names[who]||m.tag==='补充给 '+names[who];
}
function historyFor(messages,who){
  const selected=[];
  for(let i=messages.length-1;i>=0&&selected.length<12;i--){
    const m=messages[i];
    if(canRead(m,who))selected.unshift((names[m.who]||'用户')+' '+m.text);
  }
  return selected.join('\n').slice(-8500);
}

// Queue belongs to one ask (creative consultation OR one review). Never
// restart a cancelled request or deliver a queued note to another session.
class Followups{
  constructor(host,stage){
    this.host=host;this.stage=stage;this.queue=[];this.inflight=[];this.rounds=0;
  }
  add(text,notice,{progress=false,privateNote=false}={}){
    this.host.check();
    if(this.rounds>=6||this.queue.length>=12)throw Error('本阶段补充已达上限，请等当前回复完成。');
    this.queue.push({text,notice,progress,privateNote});
  }
  update(items,state){
    for(const item of items){
      if(item.progress)item.notice.text='文件进度 · '+state+' · '+item.notice.files.join('、');
      else item.notice.tag=item.notice.label+' · Gemini '+state;
      if(state==='未确认'||state==='已取消')item.notice.failed=true;
    }
    if(items.length)this.host.emit();
  }
  async drain(answer,member){
    while(this.queue.length){
      this.host.check();
      const batch=this.inflight=this.queue.splice(0);
      this.rounds++;
      this.update(batch,'处理中');
      const prompt=batch.map(m=>m.text).join('\n');
      this.host.turn.gem+='-follow';
      this.host.base.gem=this.host.usage.gem;
      const instruction=this.stage==='独立创意'?'给出最终的简短创意和验收条件。':
        this.stage==='独立咨询'?'直接回应补充问题。':'仍仅依据现有证据复核。'+rubric;
      const question=batch.filter(i=>!i.progress).map(i=>i.text).join('\n');
      const search=this.host.searchGuide?.('gem',this.stage,question,true)||'不要调用工具。';
      answer=await member.ask(search+'以下是上一条回答期间收到的补充。请综合它们重新作答。'+instruction+'\n'+prompt,[]);
      this.host.finishSearch?.('gem');
      this.host.check();
      if(batch.some(i=>i.privateNote))this.host.privateGem=true;
      this.update(batch,'已回复');
      this.inflight=[];
    }
    return answer;
  }
  close(){
    this.update([...this.inflight,...this.queue],this.host.cancel?'已取消':'未确认');
    this.queue=[];this.inflight=[];
  }
}
module.exports={scope,historyFor,Followups};
