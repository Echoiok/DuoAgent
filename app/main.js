'use strict';
const {app,BrowserWindow,ipcMain,dialog,nativeImage,shell,session,clipboard}=require('electron');
const CliSetup=require('./cli-setup');
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {DeskStore,StreamBatch}=require('./store');
const {cleanupPending}=require('./runtime');
const {webMode}=require('./web-search');
const {fresh,front,startRoom,target,firstTitle,manage}=require('./history');
const {Work,labels,budget}=require('./work');
const {version}=require('../package.json');
const {limitFor}=require('./group');
const {Connections}=require('./connections');
const {updateEfforts}=require('./effort');
const {toggleReaction}=require('./reactions');
const {image,sharedRoot}=require('./evidence');
const {preference,pendingReview}=require('./review');
const {webUrl}=require('./markdown');
const qa=!app.isPackaged && process.env.DUO_TEST_DIR;
if(qa)app.setPath('userData',path.resolve(qa));
app.setName('DuoAgent');
app.setAppUserModelId('local.duoagent.desktop');
let win,job,file,db,store,renderTimer,needsFull=false;
let reports=new WeakMap();
const batch=new StreamBatch();
const connections=new Connections(who=>db.settings[who+'Path'],()=>{
  needsFull=true;flushView();
});
const {links,models}=connections;
let attachments=new Map();
const defaults={name:'开发者',gptEfforts:{},aiReactions:true,diagnostics:false,web:'auto',chatLimit:8,fun:true,retries:'until',share:true,broad:false,progress:false,gptPath:'',gemPath:'',gptModel:'',gemModel:'',photo:''};

function setup() {
  file=path.join(app.getPath('userData'),'desk.json');
  let data={};
  if(fs.existsSync(file)) {
    try {data=JSON.parse(fs.readFileSync(file,'utf8'))}
    catch {fs.renameSync(file,file+'.unreadable-'+Date.now())}
  }
  db={settings:{...defaults,...data.settings},chats:data.chats||[],current:data.current};
  db.settings.retries=preference(data.settings);
  if(!db.chats.length)db.chats.push(fresh());
  if(!db.chats.some(c=>c.id===db.current))db.current=db.chats[0].id;
  for(const c of db.chats){
    if(c.coverage?.delivery==='pending')c.coverage.delivery='unconfirmed';
    if(['工作中','已停止','已中断'].includes(c.state))for(const m of c.messages){
      if(m.label&&/Gemini (排队中|处理中)$/.test(m.tag)){
        m.tag=m.label+' · Gemini 未确认';m.failed=true;
      }
      if(m.tag==='progress'&&m.files&&/文件进度 · (排队中|处理中) · /.test(m.text))m.text='文件进度 · 未确认 · '+m.files.join('、');
    }
    if(c.state==='工作中'){
      if(c.group)c.group.reason='stopped';
      c.state='已中断';c.activity={};
      c.messages.push({id:randomUUID(),who:'sys',text:'上次程序退出，任务已中断',at:Date.now(),tag:'result'});
    }
  }
}
const current=()=>db.chats.find(c=>c.id===db.current);
function focusedRoot(folder){
  return !!folder&&sharedRoot(folder,['home','desktop','documents','downloads'].map(k=>app.getPath(k)));
}
function state(){
  const chat=current();
  const previous=!job&&db.settings.share?pendingReview(chat):null;
  return {links,models,settings:db.settings,chat,focused:focusedRoot(chat.folder),
    revision:previous?{id:previous.id,references:previous.references}:null,list:db.chats.map(c=>({id:c.id,title:c.title,mode:c.mode,state:c.state,updated:c.updated,folder:c.folder,archived:c.archived||0})),
    diagnostics:db.settings.diagnostics?(reports.get(chat)||[]):[],
    running:job?.chat.id,task:job?.id,active:job?.active||{},version};
}
function flushView(){
  clearTimeout(renderTimer);renderTimer=null;
  const updates=batch.take();
  const full=needsFull;needsFull=false;
  if(!win||win.isDestroyed())return;
  if(full)win.webContents.send('change',state());
  else if(updates.length)win.webContents.send('append',{id:db.current,updates});
}
function change(immediate=false,row,text){
  store.mark(current(),job?.chat);
  const stream=immediate==='chunk';
  store.schedule(stream?5000:650);
  if(stream){
    if(job?.chat.id!==db.current)return;
    if(!needsFull)batch.add(row,text);
  }else needsFull=true;
  if(immediate===true){flushView();return}
  if(!renderTimer)renderTimer=setTimeout(flushView,75);
}
async function pick(opts){
  const r=await dialog.showOpenDialog(win,opts);
  return r.canceled?[]:r.filePaths;
}
function chooseRoot(folder) {
  const real=fs.realpathSync(folder);
  if(!fs.statSync(real).isDirectory() || path.parse(real).root===real)throw Error('请选择具体项目目录，不能直接使用盘符。');
  return real;
}
function checkedAttachments(ids) {
  const files=ids.map(id=>attachments.get(id));
  let bytes=0;
  if(files.length>4)throw Error('每次最多附加 4 张图片');
  for(const p of files) {
    if(!p||!image(p)||fs.lstatSync(p).isSymbolicLink())throw Error('附件已失效，请重新选择');
    bytes+=fs.statSync(p).size;
  }
  if(bytes>12*1024*1024)throw Error('附件合计不能超过 12 MB');
  return files;
}
async function handle(cmd,p={}) {
  const c=current();
  if(p.room!==undefined&&p.room!==c.id)throw Error('已切换会话，请重新确认发送对象');
  if(c.archived&&['send','continue','revise','folder','react'].includes(cmd))throw Error('请先恢复已归档的对话');
  switch(cmd){
    case 'get':return state();
    case 'react':toggleReaction(c,p);change(true);return;
    case 'probe':await connections.refresh();return;
    case 'select':db.current=target(db,p.id).id;break;
    case 'new':startRoom(db,c,c.mode==='group',Array.isArray(p.keep)?p.keep:[]);break;
    case 'space':{
      const group=p.group===true;
      const f=db.chats.find(x=>!x.archived&&(x.mode==='group')===group);
      if(f)db.current=f.id;
      else front(db,fresh('',group));
      break;
    }
    case 'rename':case 'archive':case 'restore':case 'remove':{
      const touched=manage(db,cmd,p,job?.chat.id);
      store.mark(touched);
      if(cmd==='remove')reports.delete(touched);
      change(true);store.flush();return;
    }
    case 'settings': {
      const s=db.settings;
      if(p.gptEfforts)s.gptEfforts=updateEfforts(s.gptEfforts,p.gptEfforts,models.gpt);
      if(typeof p.diagnostics==='boolean'){
        s.diagnostics=p.diagnostics;
        if(!s.diagnostics)reports=new WeakMap();
      }
      if('web' in p&&webMode(p.web)===p.web)s.web=p.web;
      if(typeof p.aiReactions==='boolean')s.aiReactions=p.aiReactions;
      if(typeof p.fun==='boolean')s.fun=p.fun;
      if(typeof p.name==='string')s.name=p.name.trim().slice(0,22)||'开发者';
      if(typeof p.share==='boolean')s.share=p.share;
      if(typeof p.broad==='boolean')s.broad=p.broad;
      if(typeof p.progress==='boolean')s.progress=p.progress;
      if('retries' in p){
        if(!['until','0','1','2','3',0,1,2,3].includes(p.retries))throw Error('无效的自动返工选项');
        s.retries=budget(p.retries);s.reviewConfigured=true;
      }
      if('chatLimit' in p)s.chatLimit=limitFor(p.chatLimit);
      for(const k of ['gemModel','gptModel'])if(typeof p[k]==='string'&&/^[\w.-]{0,80}$/.test(p[k]))s[k]=p[k];
      if(p.resetPhoto)s.photo='';
      break;
    }
    case 'webLink':{
      const url=webUrl(p.url);
      if(!url)throw Error('仅支持有效的 HTTPS 网页链接');
      const {response}=await dialog.showMessageBox(win,{type:'question',message:'在浏览器中打开此网页？',
        detail:url,buttons:['取消','复制网址','打开网页'],defaultId:0,cancelId:0});
      if(response===2)await shell.openExternal(url);
      if(response===1)clipboard.writeText(url);
      return;
    }
    case 'copySetup':return clipboard.writeText(CliSetup.command(links.gem,p.type));
    case 'agyGuide':return shell.openExternal('https://antigravity.google/docs/getting-started/?app=antigravity&tab=cli');
    case 'cli':{
      if(!['gpt','gem'].includes(p.who))throw Error('未知成员');
      const name=p.who==='gpt'?'codex.exe':'agy.exe';
      const [f]=await pick({title:'选择官方 '+name,properties:['openFile'],filters:[{name,extensions:['exe']}]});
      if(!f)return;
      if(path.basename(f).toLowerCase()!==name)throw Error('请选择 '+name);
      db.settings[p.who+'Path']=f;
      connections.probe(p.who);break;
    }
    case 'images':
    case 'photo':{
      const files=await pick({title:cmd==='photo'?'选择你的头像':'选择参考图或运行截图',properties:cmd==='photo'?['openFile']:['openFile','multiSelections'],filters:[{name:'图片',extensions:['png','jpg','jpeg','webp']}]});
      if(!files.length)return [];
      if(cmd==='photo') {
        if(fs.statSync(files[0]).size>12000000)throw Error('图片太大');
        const img=nativeImage.createFromPath(files[0]);if(img.isEmpty())throw Error('图片格式无法读取');
        const {width,height}=img.getSize(),side=Math.min(width,height);
        db.settings.photo=img.crop({x:Math.floor((width-side)/2),y:Math.floor((height-side)/2),width:side,height:side}).resize({width:144}).toDataURL();
        break;
      }
      const entries=files.slice(0,4).map(f=>{const id=randomUUID();attachments.set(id,f);return {id,name:path.basename(f)}});
      checkedAttachments(entries.map(x=>x.id));return entries;
    }
    case 'folder':{
      if(job?.chat===c)throw Error('工作中请勿更换目录');
      const [f]=await pick({title:'选择项目工作目录',properties:['openDirectory','createDirectory'],defaultPath:c.folder||undefined});
      if(f){
        const root=chooseRoot(f);
        if(c.messages.length && root!==c.folder)front(db,fresh(root));
        else c.folder=root;
      }
      return current().folder?(change(),current().folder):'';
    }
    case 'reveal':if(c.folder)await shell.openPath(chooseRoot(c.folder));return;
    case 'stop':if(job?.chat===c)job.stop();return;
    case 'floor':if(job?.chat===c)job.room?.takeFloor();return;
    case 'revise':
    case 'continue':
    case 'send':{
      const resume=cmd==='continue';
      if(resume&&(job||c.mode!=='group'||!c.messages.some(m=>m.who==='me')))throw Error('当前对话不能继续');
      const revision=cmd==='revise'?pendingReview(c):null;
      if(cmd==='revise'){
        if(job||!db.settings.share||!revision||p.room!==c.id||revision.id!==p.review)throw Error('当前审核不能继续，请检查任务和共享设置。');
        revision.note=String(p.note||'').trim();
        if(revision.note.length>30000)throw Error('补充内容过长');
        if(c.review?.reason==='decision'&&!revision.note)throw Error('请先补充你的选择。');
        if(/[@＠](?:GPT|Gemini)\b/i.test(revision.note))throw Error('继续返工会共享补充，请先取消单独点名。');
      }
      const text=revision?revision.request:resume?'':String(p.text||'').trim();
      if((!resume&&!text)||text.length>30000)throw Error('请输入不超过 30000 字的需求');
      if(p.task&&job?.id!==p.task)throw Error('刚才的任务已结束，补充未发送。请确认收件人后重发。');
      if(job){
        if(job.chat!==c)throw Error('另一条对话正在工作');
        await job.steer(text,p.to);return;
      }
      const mode=revision?c.mode:c.mode==='group'?'group':Object.hasOwn(labels,p.mode)&&p.mode!=='group'?p.mode:'duo';
      if(mode!=='gem'&&mode!=='group') {
        if(!c.folder)throw Error('请先选择项目文件夹');
        chooseRoot(c.folder);
      }
      const images=checkedAttachments(p.images||[]);
      if(revision&&images.length<revision.references)throw Error('请重新附上原来的 '+revision.references+' 张参考图，再继续返工。');
      firstTitle(c,text);
      front(db,c);
      job=new Work(c,{...db.settings,focused:focusedRoot(c.folder),social:mode==='group',checkClient:(who,f)=>connections.forTask(who,f)},change);
      if(db.settings.diagnostics)reports.set(c,job.diagnostics);
      job.start({mode,text,images,resume,revision}).finally(()=>{
        store.mark(c);job=null;change(true);store.flush();
      });
      for(const id of p.images||[])attachments.delete(id);
      break;
    }
    default:throw Error('不支持的操作');
  }
  change();
}
function create(){
  setup();
  store=new DeskStore(file,db,e=>{
    if(win&&!win.isDestroyed())win.webContents.send('problem','未能保存本地记录 · '+e.message);
  });
  session.defaultSession.setPermissionRequestHandler((_c,_p,cb)=>cb(false));
  session.defaultSession.setPermissionCheckHandler(()=>false);
  ipcMain.handle('duo',async(e,cmd,p)=>{
    if(e.sender!==win.webContents || e.senderFrame!==win.webContents.mainFrame) return;
    try{return {value:await handle(cmd,p)}}catch(err){return {error:err.message}}
  });
  win=new BrowserWindow({width:1300,height:852,minWidth:900,minHeight:640,show:false,backgroundColor:'#fbfcfa',
    titleBarStyle:'hidden',titleBarOverlay:{color:'#fbfcfa',symbolColor:'#33403d',height:43},
    title:'DuoAgent',autoHideMenuBar:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'preload.js')}});
  win.removeMenu();
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',e=>e.preventDefault());
  win.once('ready-to-show',()=>{win.show();connections.refresh()});
  win.on('focus',()=>connections.retryFailed());
  win.loadFile(path.join(__dirname,'index.html'));
  win.on('close',e=>{
    if(job) {
      const v=dialog.showMessageBoxSync(win,{type:'question',message:'要停止当前任务并退出吗？',detail:'已经写入项目的改动会保留。',buttons:['继续工作','停止并退出'],defaultId:0,cancelId:0});
      if(!v){e.preventDefault();return}
      job.stop();job.chat.state='已停止';
    }
    store.mark(current(),job?.chat);
    if(!store.close()){e.preventDefault();return}
    clearTimeout(renderTimer);
  });
  win.on('closed',()=>{win=null});
}
if(!app.requestSingleInstanceLock())app.quit();
else {
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.show();win.focus()}});
  app.whenReady().then(create);
  app.on('window-all-closed',async()=>{await Promise.allSettled([store?.pending,cleanupPending()]);app.quit()});
}
