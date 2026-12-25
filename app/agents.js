'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {tempFolder,dispose,gemSelection,category}=require('./runtime');
const {Rpc,initCodex,initAgy,status}=require('./rpc');
const {turnEffort}=require('./effort');
const {WebEvents,webMode}=require('./web-search');
const deadline=45*60*1000;
const mime={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
function cleanError(s) {
  return category(s)||String(s||'请求失败').replace(/(Bearer\s+|(?:api[_-]?key|token|password|secret)["']?\s*[:=]\s*["']?)\S+/ig,'$1***')
    .replace(/\b(?:sk-|ghp_|github_pat_|AIza)[\w-]{14,}/gi,'***').replace(/\b[A-Z]:[\\/]Users[\\/][^\\/\s]+/gi,'~').slice(0,800);
}
async function clientFile(who,settings) {
  const check=settings.checkClient||status;
  const s=await check(who,settings[who+'Path']);
  if(!s.ok) {
    const member=who==='gpt'?'GPT':'Gemini';
    if(who==='gem'&&!s.file&&s.label.includes('未找到'))throw Error('Gemini · 未找到 agy.exe。请点左侧 Gemini，按指引安装 Antigravity CLI 或指定已有程序。');
    if(who==='gem'&&s.file&&s.label.includes('登录'))throw Error('Gemini · '+s.label+'。点左侧 Gemini，使用 agy login 登录后重新检测。');
    throw Error(member+' · '+s.label+'。请到设置里重新检测'+(s.file?'。':'，或指定官方程序位置。'));
  }
  return s.file;
}
class Codex {
  constructor(cwd,settings,log) { this.cwd=cwd;this.settings=settings;this.log=log;this.web=new WebEvents(log); }
  async open() {
    const file=await clientFile('gpt',this.settings);
    if(this.stopped) throw Error('已停止');
    if(this.settings.social)this.cwd=this.temp=tempFolder('talk');
    const rpc=this.rpc=new Rpc(file,['app-server','--stdio','-c','features.prefer_mxc=true','-c','windows.sandbox="unelevated"'],this.cwd);
    rpc.onEvent=(method,p)=>this.event(method,p);
    if(this.settings.diagnostics)rpc.onDiagnostic=label=>this.log('diagnostic',label);
    rpc.onDenied=()=>this.log('note','当前操作需要额外权限，已拒绝');
    rpc.onClose=e=>this.finish(e);
    await initCodex(rpc);
    const opt={cwd:this.cwd,sandbox:this.settings.social?'read-only':'workspace-write',approvalPolicy:'never',ephemeral:true};
    // Search runs in Codex's built-in tool, independently of the command sandbox.
    opt.config={web_search:webMode(this.settings.web)==='off'?'disabled':'live'};
    if(this.settings.gptModel) opt.model=this.settings.gptModel;
    const r=await rpc.ask('thread/start',opt,90000);
    this.thread=r.thread.id;
    this.log('model',r.model);
    this.effort=await turnEffort(rpc,this.settings,r.model).catch(()=>undefined);
    this.log('effort',this.effort||r.reasoningEffort||'',!!this.settings.gptEfforts?.[this.settings.gptModel]&&!this.effort);
  }
  event(method,p) {
    if(p.threadId && this.thread && p.threadId!==this.thread)return;
    const i=p.item||{};
    switch(method){
      case 'turn/started': this.turn=p.turn?.id; break;
      case 'item/agentMessage/delta':
        if(this.done) {
          this.delta.add(p.itemId);
          this.log('text',p.delta,p.itemId);
          this.lastText=(this.lastText||'')+p.delta;
        }
        break;
      case 'item/started':
        if(i.type==='commandExecution') this.log('note','正在运行命令');
        if(i.type==='fileChange') this.log('note','正在修改文件');
        if(i.type==='mcpToolCall') this.log('note','调用工具 · '+i.tool);
        this.web.codex(i,false);
        break;
      case 'item/completed':
        this.web.codex(i,true);
        if(i.type==='agentMessage' && i.text) {
          this.lastText=i.text;
          if(!this.delta?.has(i.id)) this.log('text',i.text,i.id);
        }
        if(i.type==='fileChange' && i.status!=='completed') this.log('note','文件操作未成功 · '+i.status);
        if(i.type==='fileChange' && i.status==='completed') for(const c of i.changes||[]) this.log('file',c.path,c);
        if(i.type==='commandExecution' && (i.exitCode || i.status==='failed')) {
          if(/1385|CreateProcessWithLogonW/.test(i.aggregatedOutput||'')) this.log('warn','Windows 沙箱登录失败 (1385)，这次命令未执行。');
          else this.log('note','命令未成功'+(i.exitCode?' · 退出码 '+i.exitCode:''));
        }
        break;
      case 'thread/tokenUsage/updated':
        if(p.tokenUsage?.total?.totalTokens!=null) this.log('usage',p.tokenUsage.total.totalTokens);
        break;
      case 'error':
        if(!p.willRetry) this.err=cleanError(p.error?.message);
        else this.log('note','连接中断，正在重试');
        break;
      case 'turn/completed':
        if(this.turn && p.turn?.id!==this.turn) break;
        this.finish(p.turn?.status==='completed'?null:Error(cleanError(p.turn?.error?.message||this.err||p.turn?.status)));break;
    }
  }
  finish(err) {
    if(!this.done)return;
    const cb=this.done;this.done=null;this.turn=null;clearTimeout(this.timer);
    if(err) cb.reject(err);
    else if(!this.lastText?.trim())cb.reject(Error('GPT 没有返回正文'));
    else cb.resolve(this.lastText);
  }
  async ask(text,images=[]) {
    if(!this.thread) await this.open();
    if(this.stopped || this.rpc.closed) throw Error('Codex 连接已结束');
    this.delta=new Set();this.lastText='';this.err='';this.web=new WebEvents(this.log);
    const input=[{type:'text',text},...images.map(i=>({type:'localImage',path:i}))];
    return new Promise((resolve,reject)=>{
      this.done={resolve,reject};
      this.timer=setTimeout(()=>this.finish(Error('GPT 等待超时')),deadline);
      this.rpc.ask('turn/start',{threadId:this.thread,input,...(this.effort?{effort:this.effort}:{})},90000).then(r=>{
        if(this.done) this.turn=r.turn.id;
      }).catch(e=>this.finish(e));
    });
  }
  async steer(text) {
    if(!this.turn||!this.done)return false;
    try {
      await this.rpc.ask('turn/steer',{threadId:this.thread,expectedTurnId:this.turn,input:[{type:'text',text}]},15000);
      return true;
    } catch {return false}
  }
  close(force=false) {
    if(this.stopped)return;
    this.stopped=true;
    if(this.turn) this.rpc?.send({id:900001,method:'turn/interrupt',params:{threadId:this.thread,turnId:this.turn}});
    this.rpc?.close(force);
    this.finish(Error('已停止'));
    if(this.temp)return dispose(this.temp,this.rpc?.child,label=>this.log('diagnostic',label));
  }
}
class Gemini {
  constructor(_,settings,log){this.settings=settings;this.log=log}
  async open() {
    const file=await clientFile('gem',this.settings);
    if(this.stopped) throw Error('已停止');
    this.dir=tempFolder('review');
    const rpc=this.rpc=new Rpc(file,['acp','--sandbox','--include-default-customizations=false'],this.dir);
    if(this.settings.diagnostics)rpc.onDiagnostic=label=>this.log('diagnostic',label);
    rpc.onDenied=()=>this.log('note','Gemini 请求了额外工具权限，已拒绝');
    rpc.onEvent=(m,p)=>{
      if(m!=='session/update'||!this.active||p.sessionId!==this.id)return;
      const u=p.update||{};
      if(u.sessionUpdate==='agent_message_chunk' && u.content?.type==='text') {
        this.text+=u.content.text;this.log('text',u.content.text,'gem');
      }
      if(u.sessionUpdate==='tool_call'&&u.kind!=='search'&&u.kind!=='fetch')this.log('note','Gemini 正在检查材料');
      this.web.gemini(u);
    };
    const {caps,session}=await initAgy(rpc,this.dir);
    this.id=session.sessionId;this.images=!!caps.agentCapabilities?.promptCapabilities?.image;
    const {model,current,fallback}=gemSelection(session,this.settings.gemModel);
    if(model!==current){
      try{await rpc.ask('session/set_model',{sessionId:this.id,modelId:model})}
      catch(e){throw Error('Gemini 模型切换失败，请更新列表并重新选择。'+cleanError(e.message))}
    }
    if(fallback)this.log('warn','默认模型不可用或不属于 Gemini，已选择本次可用的 '+model);
    this.log('model',model);
  }
  async ask(text,images=[]) {
    if(!this.id)await this.open();
    if(this.stopped||this.rpc.closed)throw Error('Gemini 连接已结束');
    if(images.length && !this.images)throw Error('当前反重力版本不支持图片输入');
    const prompt=[{type:'text',text},...images.map(i=>({type:'image',mimeType:mime[path.extname(i).toLowerCase()],data:fs.readFileSync(i).toString('base64')}))];
    if(this.active)throw Error('Gemini 仍在处理上一条消息');
    this.active=true;this.text='';this.web=new WebEvents(this.log);
    try {
      const r=await this.rpc.ask('session/prompt',{sessionId:this.id,prompt},deadline);
      if(r.stopReason!=='end_turn')throw Error('Gemini 中断 · '+r.stopReason);
      if(r.usage?.totalTokens!=null)this.log('usage',r.usage.totalTokens);
      if(!this.text.trim())throw Error('Gemini 未返回正文，请检查订阅或模型可用性');
      return this.text;
    } finally {this.active=false}
  }
  // ACP has no turn/steer acknowledgement. Work serializes supplements.
  async steer(){return false}
  close(force=false) {
    if(this.stopped)return;
    this.stopped=true;
    if(this.active)this.rpc?.send({method:'session/cancel',params:{sessionId:this.id}});
    this.rpc?.close(force);
    if(this.dir)return dispose(this.dir,this.rpc?.child,label=>this.log('diagnostic',label));
  }
}
module.exports={Codex,Gemini,cleanError,mime};
