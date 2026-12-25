'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {plan,guide,webMode,WebEvents,WebTrace}=require('../app/web-search');
const {Work}=require('../app/work');
const {render}=require('../app/markdown');

test('Auto distinguishes public lookups from conversation and local tasks',()=>{
  assert.equal(webMode('unknown'),'auto');
  assert.deepEqual(plan({},'还记得之前说的那只猫吗'),{enabled:true,expected:false});
  for(const t of ['能不能联网查一下 Python 版本','@GPT 搜索 Python 官网','上网找一下','帮我搜搜最新消息',
    '给我来源','你能查一下今天的天气吗','https://example.org/news','search the web'])assert.ok(plan({},t).expected,t);
  for(const t of ['帮我查一下本地日志','搜索这个仓库','查一下附件的内容','看看当前项目'])assert.equal(plan({},t).expected,false,t);
  assert.ok(plan({web:'prefer'},'设计规范有哪些').expected);
  assert.equal(plan({web:'prefer'},'请查官网',{lead:false}).expected,false);
  assert.ok(plan({},'查一下最新版本，再更新这个项目').expected);
});
test('Off, blind review, private URLs and negative instructions take priority',()=>{
  const blocked={enabled:false,expected:false};
  for(const text of ['请不要联网','别上网','不要使用网页搜索','无需网络','不用去网上查','只根据附件','do not browse','no web search',
    '访问 https://localhost:8000/','https://10.0.0.4/x','https://example.org/?token=demo','https://name:pass@example.com/']){
    assert.deepEqual(plan({web:'prefer'},text),blocked,text);
  }
  assert.deepEqual(plan({web:'off'},'请联网'),blocked);
  assert.deepEqual(plan({web:'prefer'},'联网',{review:true}),blocked);
  assert.match(guide(blocked,'gem'),/不要调用任何工具/);
  assert.match(guide(blocked,'gpt',true),/不要联网检索/);
  assert.match(guide(plan({},'联网'),'gem'),/搜索摘要/);
});
test('Codex reports web search and page calls separately, including partial updates',()=>{
  const events=[],a=new WebEvents((...r)=>events.push(r));
  a.codex({type:'commandExecution',id:'cmd',command:'search'},true);
  const item={type:'webSearch',id:'a',query:'hidden',action:{type:'search'}};
  a.codex(item,false);a.codex(item,false);a.codex(item,true);a.codex(item,true);
  a.codex({...item,id:'b',action:{type:'openPage'}},false);
  a.codex({type:'webSearch',id:'b'},true);
  a.codex({...item,id:'c',action:{type:'findInPage'},status:'failed'},true);
  assert.deepEqual(events,[['web','start','search'],['web','done','search'],['web','start','page'],['web','done','page'],['web','failed','page']]);
});
test('ACP file search is never confused with web search, no queries enter the event stream',()=>{
  const events=[],a=new WebEvents((...r)=>events.push(r));
  const call=(toolCallId,kind,rawInput,title,status='in_progress')=>a.gemini({sessionUpdate:'tool_call',toolCallId,kind,rawInput,title,status});
  const end=(toolCallId,status='completed')=>a.gemini({sessionUpdate:'tool_call_update',toolCallId,status});
  call('fs','search',{query:'local'},'Find in files');end('fs');
  call('a','search',{query:'q',domain:''},'Search');
  call('b','search',{},'Searching for hidden on Web');
  call('c','fetch',{url:'https://example.org/private'},'Open');
  end('a');end('b','cancelled');end('c');end('a');end('unknown');
  call('d','search',{query:'q',domain:'example.org'},'Search','completed');
  assert.deepEqual(events.map(x=>x.join('/')),['web/start/search','web/start/search','web/start/page',
    'web/done/search','web/failed/search','web/done/page','web/done/search']);
});
test('Unconfirmed requests and interrupted tool calls never get a success mark',()=>{
  const t=new WebTrace();
  assert.equal(t.result(),undefined);
  assert.deepEqual(new WebTrace(true).result(),{unconfirmed:true});
  t.update('start','page');assert.deepEqual(t.result(),{unconfirmed:true});
  t.update('failed','page');assert.deepEqual(t.result(),{searches:0,pages:0,failures:1});
  t.update('done','search');assert.deepEqual(t.result(),{searches:1,pages:0,failures:1});
});
test('Plain HTTPS citations keep balanced parentheses and use the existing confirmation button',()=>{
  const html=render('参见 (https://example.org/a_(b))，https://example.org/?a=1&b=2。<img> '+
    '\x60https://code.example/\x60 ![image](https://no.example/a) https://user:pass@example.org/');
  assert.equal((html.match(/data-act="webLink"/g)||[]).length,2);
  assert.match(html,/data-key="https:\/\/example.org\/a_\(b\)"/);
  assert.match(html,/data-key="https:\/\/example.org\/\?a=1&amp;b=2"/);
  assert.doesNotMatch(html,/<a |<img|<script/);
});
test('Google grounding links show the intermediate host and keep the real destination visible for confirmation',()=>{
  const url='https://vertexaisearch.cloud.google.com/grounding-api-redirect/sample';
  const html=render('[python.org]('+url+')');
  assert.ok(html.includes('data-key="'+url+'"'));
  assert.ok(html.includes('python.org · 经 Google 跳转'));
  assert.ok(render(url).includes('搜索来源 · 经 Google 跳转'));
  assert.doesNotMatch(render(url.replace('.com/','.com.example/')),/经 Google 跳转/);
});
function room(fn,settings={},history=[]){
  const c={folder:'',messages:history},sent=[],activity=[];
  const member=who=>class{
    constructor(folder,opts,log){this.log=log}
    async ask(text){sent.push({who,text});return fn(this.log,sent.length,work)}
    close(){}
  };
  const work=new Work(c,{name:'开发者',...settings},()=>activity.push(...Object.values(c.activity||{})),{gpt:member('gpt'),gem:member('gem')});
  return {work,c,sent,activity};
}
const response=(msg,next='done')=>JSON.stringify({messages:Array.isArray(msg)?msg:[msg],next});
test('Only the speaker who searched gets a mark on the first bubble of that turn',async()=>{
  const {work,c,sent,activity}=room((log,n)=>{
    if(n===1){
      log('web','start','search');log('web','done','search');
      return response(['发布日已核对。','看这里。'],'peer');
    }
    return response('我对这个日期有印象。');
  });
  await work.start({mode:'group',text:'请联网查一下发布时间'});
  assert.equal(c.state,'已回复');
  assert.deepEqual(sent.map(m=>m.who),['gpt','gem']);
  assert.match(sent[0].text,/先实际调用内置网页搜索/);
  assert.doesNotMatch(sent[1].text,/先实际调用内置网页搜索/);
  assert.ok(activity.includes('正在搜索网页'));
  assert.deepEqual(c.messages.map(m=>m.web),[undefined,{searches:1,pages:0,failures:0},undefined,undefined]);
});
test('Group formatting retry keeps original search activity, without publishing a draft',async()=>{
  const {work,c,sent}=room((log,n)=>{
    if(n===1){log('web','done','search');return 'draft'}
    return response('查到了。');
  });
  await work.start({mode:'group',text:'@Gemini 联网搜索'});
  assert.equal(c.messages.length,2);assert.equal(c.messages[1].web.searches,1);
  assert.match(sent[1].text,/不调用工具/);
});
test('No success mark from a claim in text alone. Preference off suppresses requests',async()=>{
  for(const web of ['auto','off']){
    const {work,c,sent}=room(()=>response('我刚查过'),{web});
    await work.start({mode:'group',text:'@Gemini 帮我查一下版本'});
    assert.equal(sent.length,1);
    assert.deepEqual(c.messages[1].web,web==='off'?undefined:{unconfirmed:true});
    if(web==='off')assert.match(sent[0].text,/本轮不要调用任何工具/);
  }
});
test('A new player restriction survives interjection, handoff and manual resume',async()=>{
  const {work,c,sent}=room(async(log,n,w)=>{
    if(n===1)await w.steer('不要联网，换个角度');
    return response(['好。','我想换个思路。','就按你的说法。'][n-1],n===2?'peer':'done');
  },{web:'prefer'});
  await work.start({mode:'group',text:'你们看看这个问题'});
  assert.equal(sent.length,3);
  for(const m of sent.slice(1))assert.match(m.text,/本轮不要调用任何工具/);
  const later=room(()=>response('那我还有个想法。'),{web:'prefer'},c.messages);
  await later.work.start({mode:'group',resume:true});
  assert.match(later.sent[0].text,/本轮不要调用任何工具/);
});
test('Work consultation and queued questions get independent traces',async()=>{
  const {work,c,sent}=room(async(log,n,w)=>{
    if(n===1)await w.steer('请联网查版本','gem');
    if(n===2)log('web','done','search');
    log('text','答案 '+n,'gem');return '答案 '+n;
  });
  await work.start({mode:'gem',text:'聊聊版本号？'});
  assert.equal(c.state,'已完成');
  assert.equal(sent.length,2);assert.match(sent[1].text,/先实际调用内置网页搜索/);
  const msgs=c.messages.filter(m=>m.who==='gem');
  assert.equal(msgs[0].web,undefined);
  assert.deepEqual(msgs[1].web,{searches:1,pages:0,failures:0});
});
test('Review material and progress messages cannot request web research',()=>{
  const {work}=room(()=>{}, {web:'prefer'});
  for(const stage of ['复审 1','独立盲审']){
    for(const follow of [true,false])assert.match(work.searchGuide('gem',stage,'联网搜一下',follow),/不要调用任何工具/);
  }
  assert.match(work.searchGuide('gem','独立创意','',true),/不要调用任何工具/);
  assert.match(work.searchGuide('gem','独立创意','请联网看看'),/先实际调用内置网页搜索/);
  assert.match(work.searchGuide('gpt','实现','查一下版本'),/先实际调用内置网页搜索/);
});
