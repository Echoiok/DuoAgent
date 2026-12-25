'use strict';

// The account's live catalog is authoritative, including future effort names.
function modelInfo(m){
  const supported=Array.isArray(m.supportedReasoningEfforts)?m.supportedReasoningEfforts:[];
  const efforts=[...new Set(supported.map(e=>e?.reasoningEffort).filter(x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{0,31}$/.test(x)))];
  return {id:m.model,name:m.displayName||m.model,default:!!m.isDefault,efforts,
    defaultEffort:efforts.includes(m.defaultReasoningEffort)?m.defaultReasoningEffort:''};
}
async function listGPT(rpc){
  const rows=new Map(),seen=new Set();
  let cursor;
  do {
    const r=await rpc.ask('model/list',cursor?{cursor}:{},20000);
    for(const m of r.data)if(m.model?.startsWith('gpt-'))rows.set(m.model,modelInfo(m));
    cursor=r.nextCursor;
    if(seen.has(cursor))break;
    seen.add(cursor);
  }while(cursor);
  return [...rows.values()];
}
// Save just the edited models. A refresh must not erase preferences for models
// that are temporarily absent, or allow a stale effort on another model.
function updateEfforts(current,changes,catalog){
  const next={...current};
  if(changes && typeof changes==='object'){
    for(const model of catalog){
      if(!Object.hasOwn(changes,model.id))continue;
      const value=changes[model.id];
      if(value==='')delete next[model.id];
      else if(model.efforts?.includes(value))next[model.id]=value;
      else throw Error('模型的可选思考强度已改变，请重新选择。');
    }
  }
  return next;
}
async function turnEffort(rpc,settings,model){
  if(!settings.gptModel || model!==settings.gptModel)return;
  const chosen=settings.gptEfforts?.[model];
  if(!chosen)return;
  // Recheck with the thread's own executable (the UI can start before probing,
  // and another version of Codex can offer a different set of levels).
  const info=(await listGPT(rpc)).find(item=>item.id===model);
  return info?.efforts.includes(chosen)?chosen:undefined;
}
module.exports={modelInfo,listGPT,updateEfforts,turnEffort};
