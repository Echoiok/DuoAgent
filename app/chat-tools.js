'use strict';

// Shared by the sandboxed renderer and the message router. No Node capabilities.
const ChatTools=(()=>{
  const emoji={'👍':'赞','❤️':'喜欢','😂':'笑出声','💡':'有启发','🎯':'说到点上了','👏':'精彩','🤝':'同意','😮':'惊讶'};
  const names={gpt:'GPT',gem:'Gemini'};
  const aliases='(?:gemini|反重力|猫娘|gpt|codex|龙娘)';
  const actor=name=>/^(gemini|反重力|猫娘)$/i.test(name)?'gem':'gpt';
  const marker='(?<![a-z0-9_.%+/@-])@';
  const tag=new RegExp(marker+'\\s*('+aliases+')(?![a-z0-9_-]|\\.[a-z])','gi');
  const partial=new RegExp(marker+'([a-z]*)$','i');
  // Keep examples, pasted code and email addresses from changing recipients.
  function plain(s){
    return s.replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)|\x60[^\x60\n]*(?:\x60|$)/g,m=>' '.repeat(m.length));
  }
  function tags(text){
    return Array.from(plain(text.replaceAll('＠','@')).matchAll(tag),m=>({who:actor(m[1]),start:m.index,end:m.index+m[0].length}));
  }
  function addresses(text){
    return [...new Set(tags(String(text).normalize('NFKC')).map(m=>m.who))];
  }
  function atCursor(text,caret){
    const start=plain(text.slice(0,caret)).replaceAll('＠','@');
    const hit=start.match(partial);
    if(!hit)return;
    const choices=Object.keys(names).filter(w=>names[w].toLowerCase().startsWith(hit[1].toLowerCase()));
    if(!choices.length)return;
    const rest=text.slice(caret).match(/^[a-z]+/i)?.[0]||'';
    const whole=hit[1]+rest;
    return {from:hit.index,to:caret+(choices.some(w=>names[w].toLowerCase()===whole.toLowerCase())?rest.length:0),choices};
  }
  return {emoji,names,aliases,actor,tags,addresses,atCursor,plain};
})();
if(typeof module==='object')module.exports=ChatTools;
