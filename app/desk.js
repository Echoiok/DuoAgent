'use strict';
const $=s=>document.querySelector(s);
const call=window.duo.call;
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const last=p=>(p||'').split(/[\\/]/).pop();
const options={
  group:['群聊','chat','聊聊天'],
  duo:['双人协作','pair','并行构思，GPT 实现，Gemini 盲审'],
  blind:['独立盲审','eye','GPT 先实现，再由新会话独立审核'],
  gpt:['仅 GPT','code','在选定目录开发与验证'],
  gem:['仅 Gemini','star','基于你的文字和图片独立咨询']
};
const roles={gpt:'GPT',gem:'Gemini',all:'共同补充'};
const only=()=>['gpt','gem'].includes(data.chat.mode)?data.chat.mode:'';
const webChoices={
  auto:['按需联网','globe','你要求查证或需要最新资料时再搜索'],
  prefer:['优先联网','search','收到新问题时优先搜索，后续接话按需查证'],
  off:['关闭搜索','off','GPT 禁用搜索，Gemini 按指令不搜，仍需联网']
};
const groupPrompts={hi:'先互相介绍一下吧，你们俩平时最喜欢聊什么？',fun:'如果明天一起放假，你们俩会怎么安排这一天？',debate:'来场友好辩论吧，猫和狗谁更适合当程序员的搭档？Gemini 你先选一个吧。'};
const workIntro=$('#sub').innerHTML,workButtons=$('#suggest').innerHTML;
const starters={
  new:['duo','帮我在当前项目中实现以下功能，并验证实际效果：\n'],
  ideas:['gem','请给出三个差异明显的创意方向，说明各自最吸引人的地方和实现成本。我的想法是：\n'],
  review:['gem','请独立检查我上传的界面截图。先描述第一眼看到的重点，再指出最影响体验的三处问题和具体修改建议。']
};
let data,id,mode='duo',to='all',images=[],timer,busy=false,drafts=Object.create(null),artPhoto=null,offset=0;
const field=$('textarea'),modal=$('#modal'),menu=$('#menu'),sc=$('#scroll');
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
$('#logo').innerHTML=logo();
function toast(text){
  if(modal.open){const box=$('#modalError');if(box){box.textContent=text;return}}
  clearTimeout(timer);$('#toast').textContent=text;$('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,4000);
}
function fit(){field.style.height='auto';field.style.height=Math.min(field.scrollHeight+4,Math.max(85,innerHeight-635),160)+'px'}
Mentions.init();Reactions.init();Rooms.init();
function people(){
  const {chat:c,links:l,settings:s}=data;
  $('#crew').innerHTML=['gpt','gem'].map(w=>{
    const a=data.active[w],link=l[w];
    return `<button class="member" data-act="${link.ok===false?'settings':'models'}" title="${escape(cliLabel(w))}">${avatar(w)}<span class="textcol"><b>${roles[w]}</b><small class="cut">${escape(a||(link.checking?'正在检测…':!link.ok&&link.label)|| s[w+'Model']||(mode==='group'?(w==='gpt'?'龙娘 · Codex':'猫娘 · 反重力'):(w==='gpt'?'Codex · 开发实现':'反重力 · 创意审核')))}</small></span><span class="dot ${a?'on busy':link.ok?'on':link.label?'off':''}"></span></button>`;
  }).join('');
  $('#user').innerHTML=`<button data-act="settings" title="个人资料和设置">${avatar('me',s.photo)}<span class="textcol"><b class="cut">${escape(s.name)}</b><small>开发者</small></span>${icon('settings')}</button>`;
  if(artPhoto!==s.photo){$('#art').innerHTML=portrait(s.photo);artPhoto=s.photo}
}
const inChat=()=>data.running===id;
const endings={
  player:'轮到你了',done:'',limit:'已到连续发言上限',repeat:'话题有些重复，先歇一会儿',
  stopped:'已暂停',error:'本次接话中断'
};
function liveRoom(c,live){
  const f=c.group||{};
  if(live){
    const who=Object.keys(data.active)[0];
    let activity=who?`<span>${avatar(who)}<b>${roles[who]}</b>${escape(c.activity[who]||data.active[who])}<i class="dot on busy"></i></span>`:'<span>正在交接…</span>';
    if(f.turns+2>=f.limit && !f.queued)activity+=`<span class="secondary">剩余 ${Math.max(0,f.limit-f.turns)} 次发言</span>`;
    if(f.queued)activity+=`<span class="secondary">已收到 ${f.queued} 条插话</span>`;
    return activity+`<button class="wait-me" data-act="floor" aria-pressed="${!!f.takeFloor}">${icon(f.takeFloor?'check':'chat',15)}${f.takeFloor?'说完等你 · 取消':'说完等我'}</button>`;
  }
  if(!c.messages.length||data.running)return '';
  const tail=c.messages.findLast(m=>roles[m.who]||m.who==='me');
  if(!tail)return '';
  const reason=endings[f.reason]||'';
  return `<span class="turn-note">${reason?escape(reason):''}</span><button class="resume-chat" data-act="continue" title="从上次发言处接着聊，使用当前模型">${icon('retry',15)}继续聊</button>`;
}
function revisionBar(){
  const panel=$('#reviewNext'),r=data?.revision;
  panel.hidden=!r||!!data.running||!['duo','blind'].includes(mode)||!!data.chat.archived;
  if(panel.hidden)return;
  const note=field.value.trim();
  const direct=Mentions.target()||/[@＠](?:GPT|Gemini)\b/i.test(note);
  const reason=data.chat.review?.reason;
  const message=direct?'继续返工会共享补充，请先取消单独点名':
    images.length<r.references?'请重新附上 '+r.references+' 张参考图':
    note?'这条补充将交给 GPT 和 Gemini':
    reason==='decision'?'先在下方补充你的选择，再继续复审':'可从 Gemini 上次的审核意见继续';
  panel.querySelector('span').textContent=message;
  const button=panel.querySelector('button');
  button.disabled=busy||!!direct||images.length<r.references||(!note&&reason==='decision');
  button.innerHTML=icon('retry',14)+(note?'补充并继续返工':'继续返工');
}
async function revise(){
  if(!data.revision||data.running||busy||$('#reviewNext button').disabled)return;
  const room=id,review=data.revision.id,input=field.value,ids=images.map(x=>x.id);
  busy=true;menu.hidden=true;controls();
  try{
    await call('revise',{room,review,note:input,images:ids});
    if(id===room&&field.value===input){
      Mentions.reset(true);field.value='';images=images.filter(x=>!ids.includes(x.id));fit();
    }else if(drafts[room]?.input===input)delete drafts[room];
    paint(await call('get'));
  }finally{busy=false;controls()}
}
field.addEventListener('input',revisionBar);
function controls(){
  const c=data.chat,s=data.settings,live=inChat(),social=mode==='group';
  // A private draft never turns into a shared instruction as stages change.
  if(!live&&!social&&to!=='all'){mode=to;to='all'}
  const direct=Mentions.target()||(live&&!social?(to!=='all'?to:only()):'');
  document.body.classList.toggle('social',social);
  document.querySelectorAll('#spaces button').forEach(b=>b.classList.toggle('selected',(b.dataset.key==='group')===social));
  $('#folder').hidden=social;
  $('#mode').hidden=social;
  $('#models').hidden=live;
  const web=$('#webMode'),choice=Object.hasOwn(webChoices,s.web)?s.web:'auto';
  web.hidden=live;web.dataset.choice=choice;
  web.innerHTML=icon(webChoices[choice][1],16)+'<span>'+webChoices[choice][0]+'</span>'+icon('down',12);
  web.title='网页搜索 · '+webChoices[choice][2];
  web.setAttribute('aria-label','网页搜索偏好 · '+webChoices[choice][0]);
  const named=['gpt','gem'].filter(w=>s[w+'Model']);
  const intensity=EffortPicker.summary(s);
  const link=data.links.gem,helpGem=$('#gemHelp');
  helpGem.hidden=link.ok!==false||live||(direct||mode)==='gpt';
  if(!helpGem.hidden){
    const message=missingAgy(link)?'Gemini 需要 Antigravity 命令行工具 agy.exe':'Gemini · '+link.label;
    helpGem.innerHTML=icon('info',15)+escape(message)+'<b>查看连接步骤</b>'+icon('right',14);
  }
  $('#models').innerHTML=icon('star',16)+(named.length?'<span class="cut">'+escape(named.map(w=>s[w+'Model']+(w==='gpt'?intensity:'')).join(' / '))+'</span>':'选择模型')+icon('down',13);
  $('#models').title='GPT · '+(s.gptModel||'默认')+intensity+' / Gemini · '+(s.gemModel||'默认');
  $('#new').innerHTML=icon('plus')+(social?'新群聊':'新对话')+'<kbd>Ctrl N</kbd>';
  if(!c.messages.length){
    $('h1').textContent=social?'今天，想聊点什么？':'今天，一起做点什么？';
    $('#sub').innerHTML=social?'和 <b>GPT 龙娘</b>、<strong>Gemini 猫娘</strong> 一起聊聊天':workIntro;
    $('#suggest').innerHTML=social?['先打个招呼','聊聊假期','来场辩论'].map((t,i)=>`<button data-act="say" data-key="${Object.keys(groupPrompts)[i]}">${icon(['chat','star','pair'][i])}${t}</button>`).join(''):workButtons;

  }
  $('#folder').innerHTML=icon('folder',17)+`<span class="cut">${escape(last(c.folder)||'选择项目文件夹')}</span>`+icon('down',13);
  $('#folder').title=c.folder||'选择项目文件夹';
  $('#folder').disabled=live||!!c.archived;$('#reveal').hidden=!c.folder;
  $('#fun').setAttribute('aria-checked',String(s.fun));
  document.body.classList.toggle('plain',!s.fun);
  $('#addimage').hidden=live;
  $('#pref').hidden=live||!['duo','blind','group'].includes(mode);
  $('#pref').dataset.act=social?'chatSettings':'preferences';
  $('#pref').title=social?'群聊接话设置':'协作选项';
  $('#stop').title=social?'立即停止，保留已经发出的消息':'中止本次任务';
  $('#stop').hidden=!live;
  const other=data.running&&!live;
  field.placeholder=other?'另一条对话正在工作，请等待完成…':live?(social?'插一句，下一位会优先回应…':'给工作中的成员补充一句…'):social?'发到群里，或用 @GPT、@Gemini 点名…':mode==='gem'?'向 Gemini 提问，或附上界面截图…':'说说你的想法，或给团队一个任务…';
  field.disabled=!!other||!!c.archived;$('#send').disabled=field.disabled||busy;
  $('#mode').innerHTML=live?icon('pair',17)+roles[to]+icon('down',14):icon(options[mode][1],17)+options[mode][0]+icon('down',14);
  $('#att').innerHTML=images.map((i,k)=>`<button data-act="unattach" data-key="${k}">${icon('image',14)}<span class="cut">${escape(i.name)}</span>${icon('close',13)}</button>`).join('');
  $('#live').innerHTML=social?liveRoom(c,live):live?(Object.entries(data.active).map(([w,tag])=>`<span>${avatar(w)}<b>${roles[w]}</b><em class="cut">${escape(c.activity[w]||tag)}</em><i class="dot on busy"></i></span>`).join('')||'<span>正在整理项目材料…</span>'):'';
  const help=social?'可以指定谁先说 · @ 点名单独回复 · 群聊无需项目目录':mode==='gem'?'仅发送你的文字、对话背景和附件，不读取项目目录':mode==='gpt'?'GPT 可修改项目文件，保留原始版本便于回滚' :s.share?
    (data.focused?'仅送审本次编辑、专用预览及标记的正文':'共享本轮改动与审核材料')+' · '+(s.retries==='until'?'自动返工直到通过':s.retries?'最多返工 '+s.retries+' 轮':'只审核，不返工'):
    '仅共享共同需求与手动附件，不能自动验收';
  revisionBar();
  $('#bottom').textContent=help;
  const tip=social && c.messages.length?'输入 @ 或右键头像点名 · 停下来后可以点「继续聊」':help;
  $('#hint').textContent=live?(social?(c.group?.takeFloor?'这次发完就等你回应':c.group?.queued?'当前成员发完后会先回应你的插话':'可以随时插话 · 点「说完等我」让当前成员发完后暂停'):'共同补充会用于后续盲审 · 选择单个成员可限定接收人'):tip;
  if(live&&!social&&c.review?.round){
    const stage=c.review.stage==='fix'?'GPT 修改与补证':c.review.stage==='check'?'Gemini 独立复审':'整理本轮材料';
    $('#hint').textContent='第 '+c.review.round+' 轮 · '+stage+' · 可随时停止';
  }
  if(direct&&!other){
    const message=social?'只有 '+roles[direct]+' 会回复 · 群里都能看到这条消息':live?(data.active[direct]?'仅补充给 '+roles[direct]+' · 项目改动仍按共享设置送审':roles[direct]+' 当前不在工作，未切换收件人'):
      direct==='gpt'?'本次仅 GPT · 可以修改所选项目文件':'本次仅 Gemini · 不读取项目文件';
    $('#bottom').textContent=$('#hint').textContent=message;
    if(!social)$('#mode').innerHTML=icon('pair',16)+escape(live?'仅 '+roles[direct]:options[direct][0])+icon('down',14);
  }
}
const rich=Markdown.render;
function markAddresses(bubble){
  const walker=document.createTreeWalker(bubble,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode()){
    const node=walker.currentNode;
    if(!node.parentElement.closest('code,pre,.secondary,.md-link')&&/[@＠]/.test(node.data))nodes.push(node);
  }
  for(const node of nodes){
    const tags=ChatTools.tags(node.data);
    // Replace from the end so previous offsets still belong to this node.
    for(const {who,start,end} of tags.reverse()){
      const label=document.createElement('span');
      label.className='address '+who;
      node.splitText(end);
      const token=node.splitText(start);
      label.textContent=token.data;
      token.replaceWith(label);
    }
  }
}
function webBadge(m){
  const web=m.web;
  if(!web||!['gem','gpt'].includes(m.who))return '';
  const searches=Number(web.searches)||0,pages=Number(web.pages)||0;
  const active=searches+pages>0;
  const label=active?(searches?'已搜索网页':'已请求网页'):web.failures?'搜索失败':'未检测到搜索';
  const tips=active?'客户端报告了 '+searches+' 次搜索和 '+pages+' 次网页操作。'+(web.failures?'另有调用失败。':'')+'请核对回答中的来源。':
    web.failures?'客户端报告本次搜索未成功。':'本次未收到搜索工具的完成记录，回复可能来自已有知识。';
  return `<span class="web-badge ${active?'':'pending'}" title="${escape(tips)}">${icon('globe',12)}${label}</span>`;
}
function messages(changed){
  const near=changed||sc.scrollHeight-sc.clientHeight-sc.scrollTop<96;
  const log=$('#log');
  const c=data.chat;
  if(changed){Reactions.hide();log.replaceChildren();offset=Math.max(0,c.messages.length-100)}
  $('#earlier').hidden=offset===0;
  $('#earlier').textContent='查看更早消息 · 还剩 '+offset+' 条';
  for(let idx=offset;idx<c.messages.length;idx++){
    const m=c.messages[idx];
    let el=log.children[idx-offset];
    if(!el){el=document.createElement('div');log.appendChild(el)}
    const webKey=m.web&&JSON.stringify(m.web);
    if(el.webKey===webKey&&el.raw===m.text&&el.tag===m.tag&&el.photo===data.settings.photo&&el.name===data.settings.name){Reactions.sync(el,m);continue}
    el.webKey=webKey;el.raw=m.text;el.tag=m.tag;el.photo=data.settings.photo;el.name=data.settings.name;
    if(m.who==='sys'){
      el.className='sys '+(m.tag||'')+(m.tag==='result'&&m.text==='待确认'?' pending':'');
      el.textContent=m.text;continue;
    }
    const who=m.who;
    el.dataset.message=m.id||'';
    el.reactionKey=null;
    const joint=m.groupId&&idx>offset&&m.groupId===c.messages[idx-1].groupId&&c.messages[idx-1].who===who;
    el.className='row '+who+(joint?' joint':'')+(!changed&&mode==='group'?' incoming':'');
    if(m.groupId)el.dataset.turn=m.groupId;
    if(joint)el.setAttribute('aria-label',roles[who]+' 的第 '+m.part+' 条消息');
    el.innerHTML=avatar(who,data.settings.photo)+`<div class="talk"><div class="by"><b>${escape(who==='me'?data.settings.name:roles[who])}</b><label>${escape(m.tag)}</label>${webBadge(m)}<time>${new Date(m.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}</time><button data-act="copy" data-key="${idx}" class="copy" title="复制正文">${icon('copy',14)}</button>${Reactions.buttons(m)}</div><div class="bubble">${rich(m.text)}${m.images?.length?'<div class="secondary">图片 · '+escape(m.images.join('、'))+'</div>':''}</div><div class="chips"></div></div>`;
    if(who==='me'&&/[@＠]/.test(m.text))markAddresses(el.querySelector('.bubble'));
    Reactions.sync(el,m);
  }
  if(near){sc.scrollTop=sc.scrollHeight;requestAnimationFrame(()=>{sc.scrollTop=sc.scrollHeight})}
}
function paint(next){
  const changed=id!==next.chat.id,archiveChange=!!data?.chat.archived!==!!next.chat.archived;
  if(changed){
    Mentions.reset();
    if(id&&next.list.some(x=>x.id===id))drafts[id]={input:field.value,images,mode,to};
    id=next.chat.id;const d=drafts[id];
    field.value=d?.input||'';mode=d?.mode||next.chat.mode;images=d?.images||[];to=d?.to||'all';menu.hidden=true;
  }
  const existing=new Set(next.list.map(x=>x.id));
  for(const key of Object.keys(drafts))if(!existing.has(key))delete drafts[key];
  const nearEnd=!changed && sc.scrollHeight-sc.clientHeight-sc.scrollTop<120;
  data=next;
  document.body.classList.toggle('empty',!data.chat.messages.length);
  Rooms.view(data.chat,changed);people();controls();messages(changed||archiveChange);syncClients();
  if(nearEnd)sc.scrollTop=sc.scrollHeight;
  if(changed)fit();
}
function open(title,body,foot=''){
  modal.innerHTML=`<h2>${title}<span class="grow"></span><button data-icon="close" data-act="dismiss">${icon('close')}</button></h2>${body}<p id="modalError"></p>${foot}`;
  if(!modal.open)modal.showModal();
}
const foot=(act,text,cls='primary')=>`<div class="line"><span class="grow"></span><button data-act="dismiss">取消</button><button data-act="${act}" class="${cls}">${text}</button></div>`;
const {installer:agyInstaller,login:loginCmd,missing:missingAgy}=CliSetup;
function gemSetup(link){
  const panel=$('#gemSetup');
  if(!panel)return;
  const missing=missingAgy(link);
  const signIn=link.file&&!link.ok&&/登录/.test(link.label);
  panel.hidden=!(missing||signIn||link.label==='请更新 CLI');
  if(panel.hidden)return;
  const key=[link.label,link.file].join('|');
  if(key===panel.key)return;
  panel.key=key;
  const doc=`<button data-act="agyGuide">Google 安装说明 ${icon('pop',13)}</button>`;
  if(missing){
    panel.innerHTML=`<b>第一次使用 Gemini？</b>
      <p>反重力桌面版和命令行工具分开安装。DuoAgent 需要通过 agy.exe 发送消息。已有该文件可点「指定程序」。</p>
      <p>1. 从开始菜单打开 PowerShell，粘贴运行下方命令。它会下载并执行 Google 的安装脚本。</p>
      <code>${escape(agyInstaller)}</code>
      <div class="line"><button class="primary" data-act="copyInstall">${icon('copy',14)}复制安装命令</button>${doc}</div>
      <p>2. 安装完成后点「重新检测」。若登录未同步，再按提示登录。</p>`;
  }else if(signIn){
    panel.innerHTML=`<b>已找到 CLI，请检查 Google 登录</b>
      <p>在 PowerShell 运行上面的登录命令，选择 Google OAuth，完成浏览器授权后回来检测。无需填写 API 密钥。</p>
      <div class="line"><button class="primary" data-act="copyLogin">${icon('copy',14)}复制登录命令</button></div>`;
  }else{
    panel.innerHTML=`<p>当前版本不支持登录检测。在 PowerShell 中运行 agy update，或按官方说明更新 CLI。</p><div class="line">${doc}</div>`;
  }
  panel.insertAdjacentHTML('beforeend',`<button data-act="probe" class="recheck">${icon('retry',14)}重新检测</button>`);
}
function cliLabel(w){
  const link=data.links[w];
  return link.checking||!link.label?'正在检测…':[link.version,link.label].filter(Boolean).join(' · ');
}
function cliDetail(w){
  const link=data.links[w],name=w==='gem'?'agy.exe':'codex.exe';
  if(link.checking||!link.label)return '正在查找 '+name+' 并检查登录…';
  if(link.file)return link.file;
  const target=w==='gem'?'%LOCALAPPDATA%\\agy\\bin\\agy.exe':name;
  if(w==='gem'&&missingAgy(link))return '默认位置为 '+target;
  return '请重新检测，或点「指定程序」选择 '+target+'。';
}
function modelHint(w){
  const link=data.links[w],count=data.models[w].length;
  if(link.checking||!link.label)return '正在检测客户端…';
  if(!link.ok)return link.label+'。请在设置中检查客户端。';
  if(link.loading)return '已登录，正在读取模型…';
  if(link.catalogError)return count?'更新失败，仍显示上次的 '+count+' 个模型':'已登录，暂时读不到模型。请稍后重试或在设置里填写模型 ID。';
  return '已从客户端读取 '+count+' 个可选模型';
}
// Patch only the status and model controls. Do not reopen a dismissed dialog
// or replace a nickname, custom model ID or selection being edited.
function syncClients(){
  if(!modal.open)return;
  const summary=$('#reviewInfo');
  if(summary){
    const key=JSON.stringify([data.chat.state,data.chat.coverage,data.diagnostics]);
    if(key!==summary.lastKey){
      const closed=$('#coverage')&&!$('#coverage').open;
      summary.innerHTML=coverage(data.chat)+diagnostics();
      summary.lastKey=key;
      if(closed&&$('#coverage'))$('#coverage').open=false;
      $('#taskState').textContent=data.chat.state||'未开始';
    }
  }
  const checking=Object.values(data.links).some(l=>l.checking);
  const probe=$('[data-act="probe"]'),refresh=$('[data-act="refreshModels"]');
  if(probe)document.querySelectorAll('[data-act=probe]').forEach(b=>b.disabled=checking);
  if(refresh)refresh.disabled=checking||Object.values(data.links).some(l=>l.loading);
  for(const w of ['gpt','gem']){
    const label=$('#cli-'+w),select=$('#pick-'+w);
    if(label){
      label.textContent=cliLabel(w);
      $('#path-'+w).textContent=cliDetail(w);
      const help=$('#login-'+w),link=data.links[w];
      help.hidden=!(link.file&&!link.ok&&/登录/.test(link.label));
      help.textContent=help.hidden?'':'在 PowerShell 中登录　'+loginCmd(link.file);
      if(w==='gem')gemSetup(link);
    }
    if(!select)continue;
    $('#hint-'+w).textContent=modelHint(w);
    const list=data.models[w],key=JSON.stringify(list);
    if(select.lastList===key)continue;
    const picked=select.lastList===undefined?data.settings[w+'Model']:select.value;
    const items=list.map(m=>new Option(m.name+(m.default?' · 默认':''),m.id));
    if(picked&&!list.some(m=>m.id===picked))items.push(new Option(picked,picked));
    select.replaceChildren(new Option('跟随官方默认',''),...items);
    select.value=picked;
    select.lastList=key;
  }
  if($('#pick-gpt'))EffortPicker.update();
}
function models(){
  const sections=['gpt','gem'].map(w=>`<div class="sheet"><div class="line">${avatar(w)}<b>${roles[w]}</b>
      <select class="grow" id="pick-${w}" aria-label="${roles[w]} 模型"></select></div>
      <p id="hint-${w}" aria-live="polite"></p>${w==='gpt'?EffortPicker.markup:''}</div>`).join('');
  open('选择模型',sections+'<p>每个 GPT 模型会单独记住强度。工作与群聊共用选择，下次发送时生效。</p><button data-act="refreshModels">更新列表</button>',foot('saveModels','应用'));
  EffortPicker.init();
  syncClients();
}
function settings(){
  const s=data.settings;
  const list=['gpt','gem'].map(w=>{
    return `<div class="sheet"><div class="line">${avatar(w)}<div class="textcol"><b>${w==='gpt'?'GPT · Codex':'Gemini · Antigravity'}</b><small id="cli-${w}" aria-live="polite"></small></div><button data-act="cli" data-key="${w}">指定程序</button></div><p id="path-${w}"></p><p id="login-${w}" hidden></p>${w==='gem'?'<div id="gemSetup" hidden></div>':''}<div class="line"><span class="secondary">模型</span><input class="grow" id="${w}Model" placeholder="跟随官方 CLI 默认模型" value="${escape(s[w+'Model'])}"></div></div>`;
  }).join('');
  open('设置 <small>DuoAgent v'+escape(data.version)+'</small>',`<div class="line">${avatar('me',s.photo)}<input id="myname" aria-label="昵称" maxlength="22" class="grow" value="${escape(s.name)}"><button data-act="photo">换头像</button>${s.photo?'<button data-act="resetPhoto">恢复</button>':''}</div>
  <div class="line"><b>官方客户端</b><span class="grow"></span><button data-act="probe">${icon('retry',15)}重新检测</button></div>${list}
  <p>两位成员分别使用各自的订阅额度。模型留空会使用客户端默认值，也可以填写模型 ID。对话记录和头像保存在此电脑上。</p>
  <div class="line"><b>协作选项</b><span class="grow"></span><button data-act="preferences">设置审核与共享 ${icon('right',14)}</button></div>`,foot('save','保存'));
  syncClients();
}
function preferences(){
  const s=data.settings;
  open('协作选项',`<div class="line"><b>审核与返工</b><span class="grow"></span><select id="rounds" aria-label="返工方式">${['until',0,1,2,3].map(n=>`<option value="${n}" ${s.retries===n?'selected':''}>${n==='until'?'直到审核通过':n?'最多返工 '+n+' 轮':'只审核，不返工'}</option>`).join('')}</select></div>
    <p>GPT 按意见修改或补证，Gemini 在新会话里复审。每轮都会使用订阅额度。遇到必须由你决定的问题或反复没有新材料时会暂停。运行中可随时停止。</p>
    <div class="sheet"><div class="line"><label><input type="checkbox" id="share" ${s.share?'checked':''}>向 Gemini 共享本轮变更</label></div>
    <p>共享 GPT 报告的改动、本轮专用预览和标记的文字交付或核验材料。过滤无法识别所有机密，涉密项目请关闭共享。</p>
    <div class="line"><label><input type="checkbox" id="broad" ${s.broad?'checked':''}>包括本轮其他文件变更</label></div>
    <p>启用后会在内存中暂存有限的任务前文本。可能包含其他程序同时修改的文件。直接选择桌面、文档、下载或用户主目录时，此项不生效。</p>
    <div class="line"><label><input type="checkbox" id="progress" ${s.progress?'checked':''}>创意阶段同步 GPT 的文件进度</label></div>
    <p>共享开启时，文件名会排队等待 Gemini 回复后送达，可能多用一次订阅请求。盲审始终使用新会话。</p></div>
    <p>关闭文件共享后仍会发送共同需求和手动附图。没有可审成品时会停在「待确认」。</p>
    <div class="line"><label><input type="checkbox" id="diagnostics" ${s.diagnostics?'checked':''}>在详情中显示客户端诊断</label></div>
    <p>从下次任务或群聊开始，仅在内存保留最近 12 条错误分类。关闭即清除，不保存原始日志。</p>`,foot('savePrefs','保存'));
}
function chatSettings(){
  const s=data.settings;
  open('群聊接话设置',`<div class="line"><b>连续发言上限</b><span class="grow"></span><select id="chatLimit" aria-label="连续发言上限">${[4,6,8,12,16,24].map(n=>`<option value="${n}" ${s.chatLimit===n?'selected':''}>${n} 次</option>`).join('')}</select></div>
    <p>两位成员每次都自己决定说几条，接下来由谁说。需要你的意见或聊完了，就会提前停下。</p>
    <div class="sheet"><p>一次发言可以分成多个气泡。上限按两人合计的发言次数计算，避免自动接话一直消耗订阅。达到上限后可点「继续聊」。</p></div>
    <div class="line"><label><input type="checkbox" id="aiReactions" ${s.aiReactions!==false?'checked':''}>允许 GPT 和 Gemini 偶尔用表情回应</label></div>
    <p>两位共用频率限制，每五次发言最多回应一次。关闭后你仍可添加表情，已有表情会保留。</p>
    <p>输入 @ 或右键头像可以单独点名。消息仍对群里所有人可见。想让大家都聊，可以说「Gemini 你先说」。</p>`,foot('saveChat','保存'));
}
function diagnostics(){
  if(!data.settings.diagnostics)return '';
  return '<div id="diagnosticLog"><h3>客户端诊断 · 仅本次运行</h3><p>'+
    ((data.diagnostics||[]).map(escape).join('<br>')||'当前对话暂无诊断记录')+'</p></div>';
}
function coverage(c){
  const a=c.coverage;
  if(!a)return '';
  const rows=a.entries||[];
  const count=(a.sent||0)+(a.skipped||0)-(a.hidden||0);
  const pending=a.delivery==='pending',failed=a.delivery==='unconfirmed',ack=!pending&&!failed;
  const notes=[a.focused&&'仅检查任务明确编辑的文件、专用预览及标记的正文，不扫描其他子文件夹',!a.sent&&'本轮没有可独立检查的成品',
    pending&&'正在等待 Gemini 回复',failed&&'未收到完整回复，无法确认送审结果',
    a.sent&&!a.complete&&'审核范围不完整，请结合下方清单确认结果',
    a.references&&('另有 '+a.references+' 张手动参考图，不计入成品'),
    a.hidden&&('另有 '+a.hidden+' 项路径已隐藏，计入未审'),a.incomplete&&'文件扫描不完整',count>rows.length&&'仅显示部分清单'].filter(Boolean);
  return `<details id="coverage" class="${a.complete&&ack?'':'limited'}" open>
    <summary>盲审范围 · ${ack?'送审':'选入'} ${Number(a.sent)} 份（部分 ${Number(a.partial)}） · 未审 ${Number(a.skipped)}</summary>
    <p>${escape(notes.join('。')||'材料完整，审核结果以任务状态为准。')}</p>
    ${rows.length?'<ul>'+rows.map(x=>`<li><b class="${x.status==='已送审'?'':'partial'}">${escape(!ack&&x.status==='已送审'?'已选入':x.status)}</b><div>${escape(x.file)}<small>${escape(x.reason)}</small></div></li>`).join('')+'</ul>':''}
  </details>`;
}
function groupDetails(c){
  const f=c.group||{};
  const totals=f.limit?`<h3>本次已发言 ${Number(f.turns)||0} 次 · 最多 ${Number(f.limit)} 次</h3>`:'';
  open('群聊详情 <small>DuoAgent v'+escape(data.version)+'</small>',`<p>每位成员先决定发一条还是分几条，全部发完后才会把「结束了」作为内部信号交给下一位。需要你回应时，群聊就会停下来。</p>${totals}
    ${['gpt','gem'].map(w=>`<div class="sheet"><div class="line">${avatar(w)}<b>${roles[w]}</b>${escape((c.models[w]||data.settings[w+'Model']||'默认')+EffortPicker.actual(c,w))}</div><p>${c.usage[w]?Number(c.usage[w]).toLocaleString()+' tokens':'本次暂无用量'}</p></div>`).join('')}
    ${diagnostics()}<p>「说完等我」会等当前成员发完，点「停止」则立即中止。插话会在下一次发言时优先处理。</p>
    <div class="line"><button data-act="chatSettings">${icon('tune',16)}接话设置</button><span class="grow"></span><button data-act="models">切换模型</button></div>`);
}
function info(){
  const c=data.chat;
  if(c.mode==='group')return groupDetails(c);
  open('协作详情',`<p>${escape(c.folder||'尚未选择目录')}</p><h3>最近一次任务 · <span id="taskState">${escape(c.state||'未开始')}</span></h3>
  <div class="sheet">${['gpt','gem'].map(w=>`<div class="line">${avatar(w)}<div class="textcol"><b>${roles[w]}</b><small>${escape((c.models[w]||'—')+EffortPicker.actual(c,w))}</small></div>${c.usage[w]?Number(c.usage[w]).toLocaleString()+' tokens':'—'}</div>`).join('')}</div>
  <p>用量来自各 CLI 的本轮报告，可能含缓存和上下文，不等同于订阅剩余额度。</p>
  <div id="reviewInfo">${coverage(c)}${diagnostics()}</div>
  <details class="note-files"><summary>检测到变更的文件</summary><p>${c.files.map(escape).join('<br>')||'暂无记录'}</p></details>
  <h3>协作方式</h3><p>双人协作时，GPT 先动手，Gemini 同时独立构思。含单独补充的 Gemini 回复不会自动转给 GPT。盲审使用新会话，只传共同需求与审核材料。仅发给 GPT 的文字仍可能体现在文件改动中。</p>
  <div class="line"><button data-act="preferences">${icon('tune')}协作选项</button><span class="grow"></span><small>DuoAgent ${escape(data.version)}</small></div>`);
}
function menus(type='modes'){
  if(type==='modes'&&mode==='group'||type==='webModes'&&inChat())return;
  const close=!menu.hidden&&menu.dataset.type===type;
  menu.hidden=close;
  if(close)return;
  menu.dataset.type=type;
  const anchor=type==='webModes'?$('#webMode'):$('#mode');
  menu.style.left=Math.min(anchor.offsetLeft,$('#composer').clientWidth-menu.offsetWidth-10)+'px';
  if(type==='webModes'){
    const selected=Object.hasOwn(webChoices,data.settings.web)?data.settings.web:'auto';
    menu.innerHTML=Object.entries(webChoices).map(([key,[name,ic,tip]])=>`<button class="${selected===key?'chosen':''}" data-act="pickWeb" data-key="${key}">${icon(ic,18)}<span class="textcol"><b>${name}</b><small>${tip}</small></span>${selected===key?icon('check',16):''}</button>`).join('')+
      '<p>工作和群聊共用选择。搜索词会交给服务商，盲审只看送审材料。</p>';
    return;
  }
  const targets=only()?[only()]:['all',...Object.keys(data.active)];
  const opts=inChat()?Object.fromEntries(targets.map(w=>[w,[w==='all'?roles[w]:'仅 '+roles[w],'pair',w==='all'?'交给正在工作的成员，后续盲审也会看到':'只给这位成员，不自动转发补充原文']])):Object.fromEntries(Object.entries(options).filter(([k])=>k!=='group'));
  menu.innerHTML=Object.entries(opts).map(([k,[name,ic,d]])=>`<button data-act="choose" data-key="${k}" class="${k===(inChat()?to:mode)?'chosen':''}">${icon(ic,19)}<span class="textcol"><b>${name}</b><small>${d}</small></span>${k===(inChat()?to:mode)?icon('check',16):''}</button>`).join('');
}
async function send(){
  const text=field.value.trim();
  if(!text){field.focus();return}
  if(busy)return;
  menu.hidden=true;busy=true;controls();
  try{
    const direct=mode==='group'?'':Mentions.target();
    const use=direct||mode,task=data.task,recipient=direct||to,origin=id;
    const ids=images.map(x=>x.id),input=field.value;
    let room=id;
    if(!data.running&&!['gem','group'].includes(use)&&!data.chat.folder){
      if(!await call('folder'))return;
      room=(await call('get')).chat.id;
    }
    await call('send',{room,task,mode:use,text,to:recipient,images:ids});
    if(id===origin&&field.value===input){
      Mentions.reset(true);field.value='';images=images.filter(i=>!ids.includes(i.id));fit();
    }else if(drafts[origin]?.input===input)delete drafts[origin];
    paint(await call('get'));
  }finally{busy=false;controls()}
}
async function action(k,v){
  switch(k) {
    case 'space':Rooms.reset();if(!data.chat.archived&&(mode==='group')===(v==='group')){Rooms.render();return}await call('space',{group:v==='group'});field.focus();break;
    case 'earlier':{
      const top=sc.scrollTop,h=sc.scrollHeight;
      offset=Math.max(0,offset-100);Reactions.hide();$('#log').replaceChildren();
      messages(false);sc.scrollTop=top+(sc.scrollHeight-h);return;
    }
    case 'say':field.value=groupPrompts[v];fit();field.focus();return;
    case 'models':return models();
    case 'refreshModels':case 'probe':return call('probe');
    case 'cli':return call('cli',{who:v});
    case 'saveModels':await call('settings',{gptModel:$('#pick-gpt').value,gemModel:$('#pick-gem').value,gptEfforts:EffortPicker.changes()});modal.close();break;
    case 'new':{
      const keep=Object.keys(drafts).filter(k=>k!==id&&(drafts[k].input||drafts[k].images.length));
      if(field.value||images.length)keep.push(id);
      Rooms.reset();await call('new',{keep});break;
    }
    case 'select':await call('select',{id:v});break;
    case 'recent':case 'archives':case 'remove':case 'confirm':case 'archive':
    case 'restore':case 'rename':case 'saveTitle':await Rooms.act(k,v);break;
    case 'collapse':document.body.classList.toggle('collapsed');fit();return;
    case 'search':$('#search').hidden=!$('#search').hidden;$('#search').value='';Rooms.render();$('#search').focus();return;
    case 'folder':await call('folder');break;
    case 'reveal':return call('reveal');
    case 'fun':await call('settings',{fun:!data.settings.fun});break;
    case 'webModes':case 'modes':return menus(k);
    case 'pickWeb':await call('settings',{web:v});field.focus();break;
    case 'choose':Mentions.reset(true);if(inChat())to=v;else mode=v;controls();field.focus();return;
    case 'images':images=[...images,...await call('images')].slice(0,4);controls();return;
    case 'unattach':images.splice(Number(v),1);controls();return;
    case 'stop':await call('stop');return;
    case 'floor':await call('floor');break;
    case 'chatSettings':return chatSettings();
    case 'saveChat':await call('settings',{chatLimit:$('#chatLimit').value,aiReactions:$('#aiReactions').checked});modal.close();break;
    case 'continue':{
      if(busy||data.running)return;
      busy=true;
      try{await call('continue');paint(await call('get'))}
      finally{busy=false;controls()}
      field.focus();
      return;
    }
    case 'starter':{
      if(field.value.trim()){field.focus();toast('已保留当前草稿，清空后可以填入示例');return}
      [mode,field.value]=starters[v];controls();fit();field.focus();return;
    }
    case 'revise':return revise();
    case 'send':return send();
    case 'settings':return settings();
    case 'gemHelp':settings();$('#cli-gem').closest('.sheet').scrollIntoView({block:'nearest'});return;
    case 'agyGuide':return call('agyGuide');
    case 'webLink':return call('webLink',{url:v});
    case 'copyInstall':case 'copyLogin':{
      const install=k==='copyInstall',link=data.links.gem;
      if(install?!missingAgy(link):!link.file||link.ok)return;
      await call('copySetup',{type:k});
      const b=$('#gemSetup .primary');
      if(b)b.textContent='已复制，去 PowerShell 运行';
      return;
    }
    case 'preferences':return preferences();
    case 'info':return info();
    case 'dismiss':modal.close();return;
    case 'photo':case 'resetPhoto':{
      const unsaved=['myname','gemModel','gptModel'].map(x=>$('#'+x)?.value);
      if(k==='resetPhoto')await call('settings',{resetPhoto:true});
      else await call(k,{who:v});
      paint(await call('get'));settings();
      ['myname','gemModel','gptModel'].forEach((x,i)=>$('#'+x).value=unsaved[i]);return;
    }
    case 'savePrefs':await call('settings',{share:$('#share').checked,broad:$('#broad').checked,progress:$('#progress').checked,diagnostics:$('#diagnostics').checked,retries:$('#rounds').value});modal.close();break;
    case 'save':await call('settings',{name:$('#myname').value,gemModel:$('#gemModel').value.trim(),gptModel:$('#gptModel').value.trim()});modal.close();break;
    case 'copy':await navigator.clipboard.writeText(data.chat.messages[v].text);toast('已复制');return;
  }
  paint(await call('get'));
  if(['new','space','restore'].includes(k))field.focus();
}
document.onclick=e=>{
  const b=e.target.closest('[data-act]');
  if(!['modes','webModes'].includes(b?.dataset.act))menu.hidden=true;
  if(b) action(b.dataset.act,b.dataset.key).catch(e=>toast(e.message));
};
document.onkeydown=e=>{
  if(modal.open||e.isComposing||e.keyCode===229)return;
  if(Mentions.handle(e))return;
  if(e.key==='Escape')menu.hidden=true;
  if(!menu.hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
    const choices=[...menu.querySelectorAll('button')];
    const index=choices.indexOf(e.target);
    choices[(index<0?(e.key==='ArrowDown'?0:choices.length-1):(index+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length)].focus();
    e.preventDefault();return;
  }
  if(e.ctrlKey&&e.key.toLowerCase()==='n'){e.preventDefault();action('new').catch(err=>toast(err.message))}
  if(e.key==='Enter'&&!e.shiftKey&&e.target===field){e.preventDefault();send().catch(err=>toast(err.message))}
};
function append(packet){
  if(!data||packet.id!==id)return;
  const near=sc.scrollHeight-sc.clientHeight-sc.scrollTop<96,rows=data.chat.messages;
  for(const u of packet.updates){
    const i=rows.findLastIndex(m=>m.id===u.id),m=rows[i];
    if(!m||m.text.length<u.at){
      call('get').then(paint).catch(e=>toast(e.message));return;
    }
    // A refresh or a concurrent selection may already contain part of a delta.
    const tail=u.text.slice(m.text.length-u.at);
    if(!tail)continue;
    m.text+=tail;
    const el=$('#log').children[i-offset];
    if(!el||el.dataset.message!==m.id)continue;
    el.raw=m.text;el.querySelector('.bubble').innerHTML=rich(m.text);
  }
  if(near)sc.scrollTop=sc.scrollHeight;
}
window.duo.onAppend(append);window.duo.onChange(paint);window.duo.onProblem(toast);
call('get').then(s=>{paint(s);field.focus()}).catch(e=>toast(e.message));
