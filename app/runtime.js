'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {setTimeout:wait}=require('node:timers/promises');
const owned=new Set(),pending=new Set();

function tempFolder(kind){
  if(!['review','talk'].includes(kind))throw Error('未知临时目录类型');
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'DuoAgent-'+kind+'-'));
  owned.add(folder);
  return folder;
}
function dispose(folder,child,report=()=>{}){
  if(!owned.delete(folder))return Promise.resolve(false);
  // Only a path allocated by this instance may be removed. Never follow a
  // replaced root or clean unrelated folders that happen to share the prefix.
  const run=async()=>{
    if(child&&child.exitCode===null&&!child.signalCode){
      await new Promise(resolve=>{
        const finish=()=>{clearTimeout(timer);child.off('close',finish);resolve()};
        const timer=setTimeout(finish,2400);child.once('close',finish);
      });
    }
    for(const delay of [0,120,500,1000]){
      if(delay)await wait(delay);
      try{
        if(path.dirname(path.resolve(folder))!==path.resolve(os.tmpdir())||
          !/^DuoAgent-(review|talk)-[a-z0-9_-]{6}$/i.test(path.basename(folder)))break;
        const s=await fs.promises.lstat(folder);
        if(!s.isDirectory()||s.isSymbolicLink())break;
        await fs.promises.rm(folder,{recursive:true,force:true});
        return true;
      }catch(e){if(e.code==='ENOENT')return true}
    }
    report('临时目录仍被占用或已更改');return false;
  };
  const p=run().finally(()=>pending.delete(p));pending.add(p);return p;
}
const cleanupPending=()=>pending.size?Promise.allSettled([...pending]):null;

function gemSelection(session,requested){
  const opt=session.configOptions?.find(o=>o.id==='model');
  const current=session.models?.currentModelId||opt?.currentValue;
  const available=[
    ...(session.models?.availableModels||[]).map(m=>m.modelId),
    ...(opt?.options||[]).flatMap(m=>m.options?.map(v=>v.value)||[m.value])
  ];
  // A user-entered model is authoritative. Never silently switch it if unavailable.
  if(requested)return {model:requested,current};
  const gem=id=>typeof id==='string'&&/^gemini-[\w.-]+$/.test(id);
  if(gem(current)&&(!available.length||available.includes(current)))return {model:current,current};
  const model=available.find(gem);
  if(!model)throw Error('本次会话没有可确认的 Gemini 模型。请更新模型列表，选择可用型号后重试。');
  return {model,current,fallback:true};
}

// Fixed labels only. Do not retain stderr lines, arguments, URLs or prompts.
function category(message){
  const s=String(message).slice(0,4096);
  if(/1385|CreateProcessWithLogonW/i.test(s))return 'Windows 沙箱登录失败 (1385)';
  if(/sandbox (?:is )?(?:unavailable|not available|unsupported)|sandbox.*not supported/i.test(s))return '客户端报告沙箱不可用';
  if(/429|rate limit|quota exceeded|resource_exhausted/i.test(s))return '可能达到额度或速率限制';
  if(/401|unauthenticated|login required|sign.in required|invalid_grant/i.test(s))return '请检查登录状态';
  if(/timed? ?out|ETIMEDOUT|等待超时/i.test(s))return '等待响应超时';
  if(/ENOTFOUND|ECONNREFUSED|ECONNRESET|network error|EAI_AGAIN/i.test(s))return '连接异常';
  if(/permission denied|EACCES|EPERM/i.test(s))return '本机权限不足';
  if(/unknown model|model.*(?:not found|not available|unavailable)/i.test(s))return '请刷新模型列表';
  return '';
}
module.exports={tempFolder,dispose,cleanupPending,gemSelection,category};
