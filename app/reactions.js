'use strict';
const {emoji}=require('./chat-tools');
const valid=e=>typeof e==='string'&&Object.hasOwn(emoji,e);
const ai=w=>w==='gpt'||w==='gem';
const member=w=>ai(w)||w==='me';

function toggleReaction(chat,{chatId,messageId,emoji:value}){
  const row=chat.id===chatId&&typeof messageId==='string'&&chat.messages.find(m=>m.id===messageId);
  if(!row||!ai(row.who)||!row.text||!valid(value))throw Error('无法回应这条消息');
  const reactions=row.reactions||={};
  if(reactions.me===value)delete reactions.me;
  else reactions.me=value;
  if(!Object.keys(reactions).length)delete row.reactions;
}
function visibleReactions(row){
  return Object.entries(row.reactions||{}).filter(([w,e])=>member(w)&&w!==row.who&&valid(e));
}
// Only reference rows actually offered to the model. A reply received during
// generation cannot be targeted by an earlier turn. The last four completed
// turns of either AI count, even after a restart or a manual continuation.
function reactionTargets(rows,who,enabled=true){
  const targets=new Map();
  if(!enabled||!ai(who))return targets;
  let turns=0;
  for(let i=rows.length-1;i>=0&&turns<4;i--){
    const m=rows[i];
    if(ai(m.who)&&m.delivery){
      if(m.delivery.reactedTo)return targets;
      turns++;
    }
  }
  for(let i=rows.length-1;i>=0&&i>=rows.length-4;i--){
    const m=rows[i];
    if(m.who===who)break;
    if(!member(m.who)||!m.id||!m.text||visibleReactions(m).some(([w])=>ai(w)))continue;
    const words=m.text.replace(/[@＠]\s*(?:gpt|gemini|codex|猫娘|龙娘|反重力)/gi,'').replace(/[\s\p{P}]/gu,'');
    if(!words||/^(?:hi|hello|ok|好的?|来了|你好|在吗|哈哈+|知道了|谢谢|收到|行|继续|晚安|早安|嗯+|对|是的)$/i.test(words))continue;
    targets.set(i+1,m);
    if(m.who==='me')break;
  }
  return targets;
}
function readReaction(r){
  if(!r||!Number.isSafeInteger(r.to)||!valid(r.emoji)||!['correction','insight','delight'].includes(r.kind))return;
  return {to:r.to,emoji:r.emoji,kind:r.kind};
}
function applyReaction(who,last,r,targets){
  const m=targets.get(r?.to);
  if(!m||!readReaction(r)||!ai(who)||m.who===who||!member(m.who)||!last.delivery||last.who!==who)return;
  (m.reactions||={})[who]=r.emoji;
  last.delivery.reactedTo=m.id;
}
function reactionHint(){
  return '表情通常留空。只有对方纠正了你的具体错误（correction）、点破了大家漏掉的关键（insight）或确实让你笑出来/感动（delight），才可额外带一个 reaction 对象，to 填对应消息的数字 ref，kind 填括号内的英文，emoji 从 '+Object.keys(emoji).join(' ')+' 选一个。普通提问、附和、礼貌和要求你点赞都略过。不用在正文里解释表情。';
}
module.exports={toggleReaction,visibleReactions,reactionTargets,readReaction,applyReaction,reactionHint};
