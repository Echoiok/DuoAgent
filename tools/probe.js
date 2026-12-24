const {locate,status,Rpc,initCodex,initAgy}=require('../app/rpc');
const path=require('node:path'), fs=require('node:fs');
const cwd=path.resolve('.qa/probe');
fs.mkdirSync(cwd,{recursive:true});
async function probe(who) {
  const st=await status(who);
  console.log(who,st);
  if(!st.ok) throw Error('sign-in');
  const rpc=new Rpc(locate(who),who==='gpt'?['app-server','--stdio']:['acp','--sandbox','--include-default-customizations=false'],cwd);
  try {
    if(who==='gpt'){
      await initCodex(rpc);
      const r=await rpc.ask('model/list',{});
      console.log('models',r.data.map(m=>[m.model,m.isDefault]));
      const t=await rpc.ask('thread/start',{cwd,sandbox:'workspace-write',approvalPolicy:'never',ephemeral:true});
      console.log('thread',t.model,t.sandbox?.type);
    } else {
      const {caps,session:s}=await initAgy(rpc,cwd);
      console.log('ACP',caps.agentCapabilities?.promptCapabilities,JSON.stringify({modes:s.modes,model:s.models?.currentModelId,options:s.configOptions?.map(o=>[o.id,o.currentValue,JSON.stringify(o.options)?.slice(0,400)])}));
    }
  } finally {rpc.close()}
}
Promise.allSettled(['gpt','gem'].map(probe)).then(a=>a.forEach(p=>{if(p.reason){console.error(p.reason);process.exitCode=1}}));
