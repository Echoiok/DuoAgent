'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {modelInfo,listGPT,turnEffort,updateEfforts}=require('../app/effort');
const {Codex}=require('../app/agents');
const {addresses,atCursor}=require('../app/chat-tools');
const {route,readPlan,transcript,conversationCue}=require('../app/group');
const {toggleReaction,visibleReactions,applyReaction,reactionTargets}=require('../app/reactions');
const {status}=require('../app/rpc');
const CliSetup=require('../app/cli-setup');
test('Installation and login instructions cannot be swapped or supplied by the renderer',()=>{
  const missing={ok:false,label:'未找到 agy.exe',file:''};
  const found={ok:false,label:'尚未登录',file:"C:\\User's Files\\agy.exe"};
  assert.match(CliSetup.command(missing,'copyInstall'),/https:\/\/antigravity.google\/cli\/install.ps1/);
  assert.equal(CliSetup.command(found,'copyLogin'),"& 'C:\\User''s Files\\agy.exe' login");
  for(const [state,type] of [[found,'copyInstall'],[missing,'copyLogin'],[{...found,ok:true},'copyLogin'],[{...found,file:'another.exe'},'copyLogin'],[found,'anything']]){
    assert.throws(()=>CliSetup.command(state,type));
  }
});

const record=(model,efforts,def)=>({model,supportedReasoningEfforts:efforts.map(reasoningEffort=>({reasoningEffort})),defaultReasoningEffort:def});
const small=record('gpt-small',['low','high'],'low');
const big=record('gpt-big',['low','medium','high','max','ultra','persistent'],'high');
const catalog=[modelInfo(small),modelInfo(big)];
test('Model options follow each page of the actual Codex catalog',async()=>{
  const requests=[];
  const list=await listGPT({ask:async(method,p)=>{
    assert.equal(method,'model/list');
    requests.push(p);
    return p.cursor?{data:[big,small],nextCursor:null}:{data:[{model:'other'},small],nextCursor:'next'};
  }});
  assert.deepEqual(list,catalog);assert.deepEqual(requests,[{},{cursor:'next'}]);
  assert.equal(list[0].defaultEffort,'low');
  assert.equal(list[1].defaultEffort,'high');
  assert.deepEqual(list[1].efforts,['low','medium','high','max','ultra','persistent']);
  assert.deepEqual(modelInfo({model:'gpt-empty'}).efforts,[]);
  assert.deepEqual(modelInfo(record('gpt-a',['new_level','new_level',null,42,'<b>'],'high')).efforts,['new_level']);
});

test('Effort preferences are independent, validated and reset one model at a time',()=>{
  const prev={'gpt-small':'low','gpt-old':'low'};
  const changed=updateEfforts(prev,{'gpt-big':'max','gpt-small':'high','fake':'max'},catalog);
  assert.deepEqual(changed,{'gpt-small':'high','gpt-big':'max','gpt-old':'low'});
  assert.deepEqual(prev,{'gpt-small':'low','gpt-old':'low'});
  assert.deepEqual(updateEfforts(changed,{'gpt-small':''},catalog),{'gpt-big':'max','gpt-old':'low'});
  assert.throws(()=>updateEfforts(prev,{'gpt-small':'max'},catalog),/强度/);
});
test('A stored override is rechecked against the active thread model, not inherited by a different model',async()=>{
  const rpc={ask:async()=>({data:[small,big]})};
  const settings={gptModel:'gpt-big',gptEfforts:{'gpt-big':'ultra','gpt-small':'max'}};
  assert.equal(await turnEffort(rpc,settings,'gpt-big'),'ultra');
  assert.equal(await turnEffort(rpc,settings,'gpt-small'),undefined);
  assert.equal(await turnEffort(rpc,{...settings,gptModel:'gpt-small'},'gpt-small'),undefined);
  assert.equal(await turnEffort(rpc,{...settings,gptModel:''},'gpt-big'),undefined);
});

test('Work and chat send the selected effort on every GPT turn and omit it for automatic mode',async()=>{
  for(const social of [true,false])for(const effort of ['low','max',undefined]){
    const c=new Codex('',{social},()=>{});
    c.thread='t';c.effort=effort;
    const sent=[];
    c.rpc={ask:async(method,p)=>{
      assert.equal(method,'turn/start');sent.push(p);
      const turn={id:'a'+sent.length,status:'completed'};
      setImmediate(()=>{c.event('item/completed',{item:{type:'agentMessage',id:'m',text:'ok'}});c.event('turn/completed',{turn})});
      return {turn};
    }};
    await c.ask('hello');await c.ask('again');
    assert.equal(sent.length,2);
    for(const p of sent){
      assert.equal(p.effort,effort);
      assert.equal(Object.hasOwn(p,'effort'),!!effort);
    }
  }
});
test('A solo tag stays solo with another name, while quotes, code, repositories and email do not summon anyone',()=>{
  assert.deepEqual(route('@GPT 先帮忙看下 Gemini 的建议'),{who:'gpt',only:true});
  assert.deepEqual(route('先让 GPT 休息一下，@Gemini 你来'),{who:'gem',only:true});
  assert.deepEqual(addresses('你好＠GeMiNi，来吗？😊@GPT'),['gem','gpt']);
  assert.deepEqual(addresses('x@gpt.com a@Gemini @gpt-tools code/@gpt demo \x60@Gemini\x60 \x60\x60\x60\n@GPT\n\x60\x60\x60'),[]);
  assert.deepEqual(addresses('@GPT @GPT 你好'),['gpt']);
  assert.deepEqual(atCursor('想问＠g',4),{from:2,to:4,choices:['gpt','gem']});
  assert.deepEqual(atCursor('a @GemiNi 我想问',5),{from:2,to:9,choices:['gem']});
  assert.equal(atCursor('me@',3),undefined);
  assert.equal(atCursor('\x60@',2),undefined);
  assert.equal(atCursor('@everyone',9),undefined);
});
const user={id:'one',who:'me',text:'少算了一个月，应该乘以十二'};
const ai={id:'two',who:'gem',text:'我算的 330 元',delivery:{to:'gpt'}};
const r={to:1,emoji:'🎯',kind:'correction'};
test('Each human can add, swap or remove a reaction without ever writing another actor’s reaction',()=>{
  const chat={id:'chat',messages:[{...user},{...ai,reactions:{gpt:'👍'}},{id:'system',who:'sys',text:'sys'}]};
  const click={chatId:'chat',messageId:ai.id,who:'gem',emoji:'👍'};
  toggleReaction(chat,click);
  assert.deepEqual(chat.messages[1].reactions,{me:'👍',gpt:'👍'});
  toggleReaction(chat,{...click,emoji:'💡'});
  assert.deepEqual(chat.messages[1].reactions,{me:'💡',gpt:'👍'});
  toggleReaction(chat,{...click,emoji:'💡'});
  assert.deepEqual(chat.messages[1].reactions,{gpt:'👍'});
  for(const bad of [{messageId:'system'},{messageId:'one'},{messageId:'no'},{emoji:'<img>'},{emoji:'__proto__'},{chatId:'old'}]){
    assert.throws(()=>toggleReaction(chat,{...click,...bad}));
  }
});
test('Only explicit, well-formed optional reactions are parsed and no controls reach the bubbles',()=>{
  const parse=reaction=>readPlan(JSON.stringify({messages:['对，应该算 12 个月。'],next:'done',reaction}));
  assert.deepEqual(parse(r).reaction,r);
  for(const x of [null,'👍',{...r,emoji:'bad'},{...r,kind:'praise'},{...r,to:'1'},{...r,to:1.2}]){
    assert.deepEqual(parse(x),{messages:['对，应该算 12 个月。'],next:'done'});
  }
});
test('Targets belong to the requested transcript and exclude self, system, stale, already endorsed and greeting messages',()=>{
  const items=[{...ai},{...user},{who:'gpt',text:'算错了',id:'3'}, {...ai,id:'4'}, {who:'sys',id:'5',text:'sys'}];
  const map=reactionTargets(items,'gpt');
  assert.deepEqual([...map.keys()],[4]);
  assert.deepEqual(transcript(items,map).map(m=>m.ref),[undefined,undefined,undefined,4]);
  const reply={who:'gpt',delivery:{}};
  applyReaction('gpt',reply,r,map);assert.equal(reply.delivery.reactedTo,undefined);
  applyReaction('gpt',reply,{...r,to:4},map);
  assert.deepEqual(visibleReactions(items[3]),[['gpt','🎯']]);
  assert.equal(reply.delivery.reactedTo,'4');
  assert.deepEqual(transcript(items)[3].reactions,['GPT🎯']);
  assert.equal(reactionTargets(items,'gpt').size,0);
  assert.equal(reactionTargets([{...user,text:'@GPT 你好！'}],'gpt').size,0);
  assert.equal(reactionTargets([user],'gem',false).size,0);
});
test('Both agents share one persisted cooldown counted by complete turns, not bubbles',()=>{
  const sent=[{...ai,delivery:{reactedTo:'one'}},{...user}];
  for(let i=1;i<=4;i++){
    assert.equal(reactionTargets(JSON.parse(JSON.stringify(sent)),'gpt').size,0);
    sent.push({who:'gem',part:1,text:'一条气泡'}, {...ai,id:'g'+i},{...user,id:'u'+i});
  }
  assert.equal(reactionTargets(sent,'gpt').size,1);
});
test('Conversation nudges respond to correction, venting and repeated questions without changing public words',()=>{
  const cue=text=>conversationCue('gpt',[{who:'gpt',text:'怎么？'},{who:'gpt',text:'好吗？'},{who:'me',text}]);
  assert.match(cue('你说错了'),/核对/);
  assert.match(cue('我只是想吐槽'),/感受/);
  assert.match(cue('算了'),/问题收尾/);
});
test('A concession followed by a rebuttal in two bubbles is understood as a single speaking habit',()=>{
  const first={who:'gem',text:'行吧，我忘了。',groupId:'1'};
  const second={...first,text:'不过你得先给我批个纸箱。'};
  const rows=[first,second,{who:'gpt',text:'可以。'}];
  assert.match(conversationCue('gem',rows),/先让了一步/);
  assert.doesNotMatch(conversationCue('gpt',rows),/先让了一步/);
  assert.equal(first.text,'行吧，我忘了。');
  assert.equal(second.text,'不过你得先给我批个纸箱。');
});

test('agy login status exit 1, an older CLI and a missing program need different next steps',async()=>{
  const check=(code,stderr)=>status('gem','',{find:()=>'/agy.exe',execute:async(_,args)=>{
    if(args[0]==='--version')return {stdout:'1.6.4'};
    throw Object.assign(Error('hidden'),{code,stderr});
  }});
  assert.equal((await check(1,'Not signed in')).label,'尚未登录');
  assert.equal((await check(1,'unknown flag: --status')).label,'请更新 CLI');
  assert.equal((await check(2,'failed')).label,'请检查登录');
});
