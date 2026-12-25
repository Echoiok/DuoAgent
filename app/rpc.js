'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn, execFile} = require('node:child_process');
const {category}=require('./runtime');
const {listGPT}=require('./effort');
const {createInterface} = require('node:readline');
const {promisify,stripVTControlCharacters} = require('node:util');
const run = promisify(execFile);
const {setTimeout:wait}=require('node:timers/promises');
const program=who=>who==='gpt'?'codex.exe':'agy.exe';

function locate(which,override,vars=process.env,home=os.homedir()) {
  const name=program(which);
  const usable=p=>{
    try{return fs.statSync(p).isFile()}catch{return false}
  };
  if(override && path.isAbsolute(override) && path.basename(override).toLowerCase()===name && usable(override))return override;
  const dirs=(vars.PATH||vars.Path||'').split(path.delimiter).map(s=>s.trim().replace(/^"(.*)"$/,'$1')).filter(d=>path.isAbsolute(d));
  const roots=[...new Set([vars.LOCALAPPDATA,...[vars.USERPROFILE,home].filter(Boolean).map(p=>path.join(p,'AppData','Local'))].filter(p=>p&&path.isAbsolute(p)))];
  if(which==='gem') {
    // A desktop shortcut need not inherit the same PATH as a terminal.
    dirs.unshift(...roots.map(d=>path.join(d,'agy','bin')));
    // A CLI installed from the Codex MSIX sandbox can live in its redirected
    // LocalAppData. Explorer sees only the physical path. Honor an explicit
    // selection, a standard install and PATH first. Never scan other packages.
    dirs.push(...roots.map(d=>path.join(d,'Packages','OpenAI.Codex_2p2nqsd0c76g0','LocalCache','Local','agy','bin')));
  }else {
    for(const local of roots){
      const base=path.join(local,'OpenAI','Codex','bin');
      try{
        const versions=fs.readdirSync(base).map(d=>path.join(base,d)).filter(d=>usable(path.join(d,name)));
        dirs.push(...versions.sort((a,b)=>fs.statSync(b).mtimeMs-fs.statSync(a).mtimeMs));
      }catch{}
      dirs.push(base);
    }
    if(vars.APPDATA && path.isAbsolute(vars.APPDATA))dirs.push(path.join(vars.APPDATA,'npm','node_modules','@openai','codex','node_modules','@openai','codex-win32-x64','vendor','x86_64-pc-windows-msvc','codex'));
  }
  return dirs.map(d=>path.join(d,name)).find(usable)||'';
}
function env() {
  const e={...process.env};
  for(const k of Object.keys(e)) if (/^(CODEX_API_KEY|OPENAI_API_KEY|GEMINI_API_KEY|GOOGLE_API_KEY|CODEX_THREAD_ID|CODEX_CI|ELECTRON_RUN_AS_NODE|NODE_OPTIONS|CODEX_INTERNAL_ORIGINATOR_OVERRIDE)$/i.test(k)) delete e[k];
  return e;
}
function cliText(result){
  return stripVTControlCharacters((result.stdout||'')+'\n'+(result.stderr||''));
}
async function cliVersion(file,execute,options){
  // A missing or slow version report says nothing about the login state.
  try{
    const v=await execute(file,['--version'],{...options,timeout:5500});
    return cliText(v).match(/^(?:(?:codex-cli|agy)\s+)?v?\d+\.\d+\.\d+(?:-[\w.-]+)?\b/im)?.[0]||'';
  }catch{return ''}
}
async function status(who,override,{find=locate,execute=run,pause=wait}={}) {
  const options={env:env(),windowsHide:true,timeout:18000,encoding:'utf8'};
  // A replaced binary can disappear between resolving its path and starting it.
  for(const delay of [0,400,1200]){
    if(delay)await pause(delay);
    const file=find(who,override);
    if(!file)continue;
    try{
      const [version,s]=await Promise.all([cliVersion(file,execute,options),execute(file,['login',who==='gpt'?'status':'--status'],options)]);
      const output=cliText(s).replace(/\s+/g,' ');
      const loggedOut=/\b(?:not (?:signed|logged) in|(?:signed|logged) out|unauthenticated)\b/i.test(output);
      const ok=!loggedOut && (who==='gpt'?/ChatGPT/i.test(output):/Google OAuth/i.test(output));
      return {file,version,ok,label:ok?'已登录':loggedOut?'尚未登录':'请使用订阅登录'};
    }catch(e){
      if(e.code==='ENOENT' && (delay<1200 || !find(who,override)))continue;
      const busy=['EACCES','EPERM','EBUSY','ETXTBSY'].includes(e.code);
      if(busy && delay<1200)continue;
      const unsupported=/unknown (?:flag|command)|flag provided but not defined/i.test(cliText(e));
      const label=e.killed?'检测超时':busy?'程序暂时无法启动':unsupported?'请更新 CLI':who==='gem'&&e.code===1?'尚未登录':typeof e.code==='number'?'请检查登录':'启动失败';
      return {file,ok:false,label};
    }
  }
  return {file:'',ok:false,label:'未找到 '+program(who)};
}
function stopTree(child) {
  if(!child?.pid || child.exitCode!==null) return;
  if (process.platform==='win32') {
    execFile(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000},()=>{if(child.exitCode===null)child.kill()});
  } else child.kill();
}
class Rpc {
  constructor(file,args,cwd) {
    this.seq=0; this.wait=new Map(); this.acp=args[0]==='acp';
    const child=this.child=spawn(file,args,{cwd,env:env(),windowsHide:true,stdio:'pipe',shell:false});
    child.on('error',e=>this.fail(e));
    child.on('close',code=>this.fail(new Error(path.basename(file)+' 已退出 ('+code+')')));
    child.stdin.on('error',e=>this.fail(e));
    child.stderr.on('data',chunk=>{
      if(!this.onDiagnostic)return;
      const label=category(chunk.toString('utf8',0,4096));
      if(label)this.onDiagnostic(label);
    });
    createInterface({input:child.stdout}).on('line',line=>{
      let m;
      try { m=JSON.parse(line) } catch { return }
      if (m.method) {
        if(m.id!==undefined) {
          let result;
          if(this.acp && m.method==='session/request_permission') result={outcome:{outcome:'cancelled'}};
          if(!this.acp && /requestApproval$/.test(m.method)) result=m.method.includes('permissions')?{permissions:{},scope:'turn'}:{decision:'decline'};
          if(!this.acp && m.method==='item/tool/requestUserInput') result={answers:{}};
          this.send(result?{id:m.id,result}:{id:m.id,error:{code:-32601,message:'Unsupported client request'}});
          this.onDenied?.(m.method);
        } else this.onEvent?.(m.method,m.params||{});
        return;
      }
      const cb=this.wait.get(m.id);
      if(cb&&m.error)this.onDiagnostic?.(category(m.error.message)||'客户端请求失败');
      if(cb) m.error?cb.reject(new Error(m.error.message || '客户端请求失败')):cb.resolve(m.result);
    });
  }
  send(m) {
    if(!this.closed && this.child.stdin.writable) this.child.stdin.write(JSON.stringify(this.acp?{jsonrpc:'2.0',...m}:m)+'\n');
  }
  ask(method,params={},timeout=60000) {
    if(this.closed) return Promise.reject(this.closed);
    const id=++this.seq;
    let timer;
    return new Promise((resolve,reject)=>{
      this.wait.set(id,{resolve,reject});
      timer=setTimeout(()=>{
        this.onDiagnostic?.('等待响应超时');
        reject(new Error(method+' 等待超时'));
      },timeout);
      this.send({method,params,id});
    }).finally(()=>{clearTimeout(timer);this.wait.delete(id)});
  }
  fail(err) {
    if(this.closed) return;
    this.closed=err;
    for(const p of this.wait.values()) p.reject(err);
    this.onClose?.(err);
  }
  close(force=false) {
    this.fail(new Error('连接已结束'));
    this.child.stdin.end();
    if(force) stopTree(this.child);
    else setTimeout(()=>stopTree(this.child),1800).unref();
  }
}
const clientInfo={name:'duoagent',title:'DuoAgent',version:require('../package.json').version};
async function initCodex(rpc) {
  await rpc.ask('initialize',{clientInfo,capabilities:{experimentalApi:false}});
  rpc.send({method:'initialized',params:{}});
}
async function initAgy(rpc,cwd) {
  const caps=await rpc.ask('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo});
  const session=await rpc.ask('session/new',{cwd,mcpServers:[]},90000);
  return {caps,session};
}
async function catalog(who,link) {
  if(!link?.ok)return [];
  if(who==='gem'){
    const r=await run(link.file,['models'],{env:env(),timeout:30000,windowsHide:true});
    return cliText(r).split(/\r?\n/).map(s=>s.trim()).filter(s=>/^gemini-[\w.-]+\s/.test(s)).map(s=>{
      const [id,...name]=s.trim().split(/\s+/);
      return {id,name:name.join(' ')||id};
    });
  }
  const rpc=new Rpc(link.file,['app-server','--stdio'],os.tmpdir());
  try{
    await initCodex(rpc);
    return await listGPT(rpc);
  } finally {rpc.close()}
}
module.exports={locate,status,Rpc,initCodex,initAgy,env,catalog};
