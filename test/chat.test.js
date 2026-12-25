'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Work}=require('../app/work');
const {route,limitFor,readPlan,transcript}=require('../app/group');

const result=(messages,next='peer')=>JSON.stringify({messages:[messages].flat(),next});
function fixture(responses,options={}){
  const chat=options.chat||{messages:[],mode:'group',folder:''};
  const events=[],invocations=[],usage={gpt:0,gem:0};
  let running=0;
  function agent(who){
    return class {
      constructor(dir,s,log){
        assert.equal(dir,'');assert.ok(s.social);
        this.log=log;
        events.push('init '+who);
      }
      async ask(prompt,images) {
        assert.equal(running,0);
        running++;
        events.push('ask '+who);
        const index=invocations.length;
        invocations.push({who,prompt,images});
        try{
          const value=responses[index];
          assert.notEqual(value,undefined,'no unexpected request');
          this.log('text','private partial JSON','fragment');
          this.log('usage',who==='gpt'?(usage.gpt+=10):10);
          return typeof value==='function'?await value(this,prompt):value;
        }finally{running--}
      }
      close(){this.cancel?.()}
    };
  }
  let rendered=chat.messages.length;
  const job=new Work(chat,{name:'小明',chatLimit:options.limit,aiReactions:options.aiReactions},()=>{
    while(rendered<chat.messages.length){
      const m=chat.messages[rendered++];events.push('post '+m.text);
      options.onPost?.(m,job);
    }
  },{gpt:agent('gpt'),gem:agent('gem')});
  const start=(text='聊聊',extra={})=>job.start({text,mode:'group',...extra});
  return {chat,events,invocations,job,start};
}

test('Natural speaker cues, solo addresses and order in the reported prompt',()=>{
  for(const input of ['Gemini你先选一个吧','你们好，来场友好辩论，Gemini 你先选一个吧。','先请 Gemini 发言','让猫娘先说','反重力，您先来','@Gemini 你先来，@GPT 再接','Gemini第一个回答']){
    assert.deepEqual(route(input),{who:'gem',only:false},input);
  }
  for(const input of ['GPT，你先选','先让 Codex 说','这次龙娘先发言吧']){
    assert.deepEqual(route(input,'gem'),{who:'gpt',only:false},input);
  }
  assert.deepEqual(route('＠Gemini 帮我看看'),{who:'gem',only:true});
  assert.deepEqual(route('@龙娘 你好'),{who:'gpt',only:true});
  assert.deepEqual(route('只让猫娘回答'),{who:'gem',only:true});
  assert.deepEqual(route('@Gemini 和 @GPT 在吗'),{who:'gem',only:false});
  assert.deepEqual(route('两个都来说说','gem'),{who:'gem',only:false});
});

test('One speaker plans all bubbles, only hands over after the final one, then any number of new turns',async()=>{
  const {chat,events,invocations,start}=fixture([
    result(['我选猫。','敲键盘帮你做压力测试。']),
    result('狗还能提醒人休息。'),
    result('猫也可以——直接趴在键盘上。'),
    result('你平时更需要陪伴还是提醒？','player')
  ]);
  await start('来场友好辩论，Gemini你先选一个吧',{images:['ref.png']});
  assert.equal(chat.state,'已回复');
  assert.deepEqual(invocations.map(i=>i.who),['gem','gpt','gem','gpt']);
  assert.ok(events.indexOf('init gpt')>events.indexOf('post 敲键盘帮你做压力测试。'));
  assert.deepEqual(invocations.map(i=>i.images),[['ref.png'],['ref.png'],[],[]]);
  for(const {prompt} of invocations.slice(1))assert.match(prompt,/"text":"结束了"/);
  assert.match(invocations[1].prompt,/我选猫。.*敲键盘帮你做压力测试。/);
  assert.match(invocations[2].prompt,/狗还能提醒人休息。/);
  assert.match(invocations[3].prompt,/直接趴在键盘上。/);
  const [me,a,b,...others]=chat.messages;
  assert.equal(a.groupId,b.groupId);assert.notEqual(b.groupId,others[0].groupId);
  assert.equal(a.delivery,undefined);assert.equal(b.delivery.to,'gpt');
  assert.equal(others.at(-1).delivery.to,'me');
  assert.equal(chat.group.reason,'player');
  assert.equal(chat.group.turns,4);
  assert.equal(chat.messages.length,6);
  assert.ok(chat.messages.every(m=>!m.text.includes('结束了')&&!m.text.includes('private partial JSON')));
  assert.deepEqual(chat.usage,{gpt:20,gem:20});
});

test('A normal mention is solo even if the model requests a handoff; double mention is a group',async()=>{
  for(const [s,w] of [['@Gemini 猫呢','gem'],['＠GPT 试试','gpt']]){
    const {chat,invocations,start}=fixture([result('收到')]);
    await start(s);
    assert.deepEqual(invocations.map(x=>x.who),[w]);
    assert.equal(chat.group.reason,'done');
  }
  const {invocations,start}=fixture([result('好的'),result('同意','done')]);
  await start('@Gemini @GPT');
  assert.deepEqual(invocations.map(i=>i.who),['gem','gpt']);
});

test('Independent choice to finish or ask the player without calling a peer',async()=>{
  for(const next of ['player','done']){
    const {start,chat,invocations}=fixture([result(next==='done'?'晚安！':'哪个城市？',next)]);
    await start();
    assert.equal(chat.group.reason,next);
    assert.equal(invocations.length,1);
  }
});

test('Bad wire format never becomes a bubble, cannot hand off, and can recover on the same side once',async()=>{
  const {chat,invocations,start}=fixture(['{"messages":["bad',result('这样才对','done')]);
  await start();
  assert.deepEqual(invocations.map(r=>r.who),['gpt','gpt']);
  assert.deepEqual(chat.messages.map(m=>m.text),['聊聊','这样才对']);
  const failure=fixture(['do not publish this','nor this']);
  await failure.start();
  assert.equal(failure.chat.state,'执行失败');assert.equal(failure.invocations.length,2);
  assert.ok(failure.chat.messages.every(m=>m.who==='me'||m.who==='sys'));
});

test('Delivery cannot be triggered by quoted words or control-looking text',()=>{
  for(const invalid of ['结束了','{"next":"peer"}',result('结束了'),result('hello','other'),result([]),result([{},'1']),result(Array(6).fill('1'))])
    assert.throws(()=>readPlan(invalid));
  assert.deepEqual(readPlan('```json\n'+result('电影结束了，你还在看吗？','player')+'\n```'),{messages:['电影结束了，你还在看吗？'],next:'player'});
});

test('Stop while the first public message is visible cancels remaining messages and never calls the other model',async()=>{
  const {chat,invocations,start}=fixture([result(['第一条','第二条'])],{onPost:(m,j)=>{if(m.part===1)setImmediate(()=>j.stop())}});
  await start();
  assert.equal(chat.state,'已停止');
  assert.equal(invocations.length,1);assert.equal(chat.messages.some(m=>m.text==='第二条'),false);
  assert.equal(chat.messages.find(m=>m.part).delivery,undefined);
});

test('Stop during generation prevents even a late result or handoff',async()=>{
  let settle;
  const {job,chat,invocations,start}=fixture([()=>new Promise(r=>{settle=r})]);
  const run=start();
  job.stop();
  settle(result('late'));
  await run;
  assert.equal(chat.state,'已停止');
  assert.equal(invocations.length,1);assert.equal(chat.messages.some(m=>m.text==='late'),false);
});

test('Let the speaker finish then hand over to me',async()=>{
  const {chat,invocations,start}=fixture([result(['先说一个','再说一个'])],{onPost:(m,j)=>{if(m.part===1)j.room.takeFloor()}});
  await start();
  assert.equal(chat.group.reason,'player');assert.equal(invocations.length,1);
  assert.deepEqual(chat.messages.slice(1).map(m=>m.part),[1,2]);
});

test('Queued player message takes priority, even between bubbles, with no concurrent model prompts',async()=>{
  const {chat,invocations,start}=fixture([result(['等等','我说完了'],'done'),result('看到你的插话了','player')],{
    onPost:(m,j)=>{if(m.part===1&&m.who==='gpt')j.steer('@Gemini 看这里','all')}
  });
  await start();
  assert.equal(chat.state,'已回复');assert.equal(chat.group.reason,'player');
  assert.deepEqual(invocations.map(i=>i.who),['gpt','gem']);assert.match(invocations[1].prompt,/看这里/);
  assert.equal(chat.messages.filter(m=>m.who==='me').length,2);
});

test('Explicit continuation can pick up a legacy chat without inventing a user message',async()=>{
  const chat={mode:'group',folder:'',messages:[{who:'me',text:'开始吧'},{who:'gem',text:'坐等 GPT 拉票！'}]};
  const f=fixture([result('狗能陪你散步','done')],{chat});
  await f.start('',{resume:true});
  assert.equal(f.invocations[0].who,'gpt');
  assert.match(f.invocations[0].prompt,/坐等 GPT 拉票/);
  assert.match(f.invocations[0].prompt,/"text":"结束了"/);
  assert.equal(chat.messages.length,3);
});

test('Configurable ceiling and repeated statements cannot loop forever',async()=>{
  const f=fixture(['a','b','c','d'].map(x=>result(x)),{limit:4});
  await f.start();assert.equal(f.chat.group.reason,'limit');assert.equal(f.invocations.length,4);
  assert.equal(limitFor(-3),8);assert.equal(limitFor(10000),8);assert.equal(limitFor('12'),12);
  const repeated=fixture([result('不要再重复我说的话'),result('噢？'),result('不要再重复我说的话。')]);
  await repeated.start();assert.equal(repeated.chat.group.reason,'repeat');
  assert.equal(repeated.chat.messages.length,3);
  assert.equal(transcript([{who:'sys',text:'private'}]).length,0);
});

test('A long initial request remains intact and a mention does not silently become a public handoff',async()=>{
  const content='@GPT 你先帮我看开头'+'内容'.repeat(8000)+'检查结尾';
  const f=fixture([result('看过了')]);
  await f.start(content);
  assert.equal(f.invocations.length,1);
  assert.ok(f.invocations[0].prompt.includes(content));
  assert.equal(f.chat.group.reason,'done');
});
test('Typed continuation lets the other speaker answer even if the old default would choose the same one',async()=>{
  const chat={messages:[{who:'me',text:'聊聊吧'},{who:'gem',text:'GPT，你来选。'}],mode:'group',folder:'',gemFirst:true};
  const f=fixture([result('我选狗','done')],{chat});
  await f.start('你们继续聊吧');
  assert.equal(f.invocations[0].who,'gpt');
});
test('A user interjection on the final turn keeps its target when continuing after the guardrail',async()=>{
  const f=fixture(['一','二','三','四'].map(t=>result(t)),{limit:4,onPost:(m,j)=>{
    if(m.text==='四')j.steer('@Gemini 有没有别的看法？','all');
  }});
  await f.start();
  assert.equal(f.chat.group.reason,'limit');
  const g=fixture([result('有')],{chat:f.chat});
  await g.start('',{resume:true});
  assert.deepEqual(g.invocations.map(m=>m.who),['gem']);
  assert.equal(g.chat.messages.filter(m=>m.who==='me').length,2);
});
test('A canceled wait request allows the planned handoff after the full answer',async()=>{
  const f=fixture([result('第一位'),result('第二位','done')],{onPost:(m,j)=>{
    if(m.text==='第一位'){j.room.takeFloor();j.room.takeFloor()}
  }});
  await f.start();assert.equal(f.chat.group.turns,2);assert.equal(f.chat.group.reason,'done');
});

test('Each speaker keeps their own voice on later handoffs without reviving an avatar role from history',async()=>{
  const chat={messages:[{who:'gpt',text:'以前的头像玩笑'}],mode:'group',folder:''};
  const f=fixture([result('一'),result('二'),result('三'),result('四','done')],{chat});
  await f.start('Gemini 你先说');
  assert.equal(f.invocations.length,4);
  for(const {who,prompt} of f.invocations){
    if(who==='gpt'){
      assert.match(prompt,/清冷.*大姐姐/);
      assert.match(prompt,/不拿自己的龙角/);
      assert.doesNotMatch(prompt,/你更随性|你是 GPT（白发龙娘）/);
    }else{
      assert.match(prompt,/随性，活泼/);
      assert.doesNotMatch(prompt,/清冷.*大姐姐|你是 Gemini（紫发猫娘）/);
    }
  }
  assert.match(f.invocations[0].prompt,/以前的头像玩笑/);
  assert.match(f.invocations[0].prompt,/旧消息只作背景/);
  assert.ok(chat.messages.every(m=>!m.text.includes('头像只是图案')));
});

test('A reaction travels through the same turn, updates the right person and costs no additional prompt',async()=>{
  const response=(to,next='done')=>JSON.stringify({messages:['少算了一次。'],next,reaction:{to,emoji:'👍',kind:'correction'}});
  const f=fixture([response(1,'peer'),response(2)]);
  await f.start('少算了一个月，全年是 360 元。');
  assert.equal(f.invocations.length,2);
  assert.deepEqual(f.chat.messages[0].reactions,{gpt:'👍'});
  assert.equal(f.chat.messages[1].delivery.reactedTo,f.chat.messages[0].id);
  assert.equal(f.chat.messages[1].reactions,undefined);
  assert.match(f.invocations[0].prompt,/"ref":1/);
  assert.match(f.invocations[1].prompt,/GPT👍/);
  assert.doesNotMatch(f.invocations[1].prompt,/"ref":/);
  const g=fixture([result('按 11 个月计算就是 330 元。'),response(2)]);
  await g.start('那么年费到底是多少？');
  assert.deepEqual(g.chat.messages[1].reactions,{gem:'👍'});
  const h=fixture([response(1)],{aiReactions:false});
  await h.start('我想应该是 12 个月。');
  assert.equal(h.chat.messages[0].reactions,undefined);
  assert.doesNotMatch(h.invocations[0].prompt,/"ref":/);
});
test('Cancelled, pruned and late messages cannot receive a speculative reaction',async()=>{
  const reply=JSON.stringify({messages:['等一下','算上这笔才对。'],next:'done',reaction:{to:1,emoji:'💡',kind:'insight'}});
  const f=fixture([reply],{onPost:(m,j)=>{if(m.part===1)setImmediate(()=>j.stop())}});
  await f.start('你忘记十二月了。');
  assert.equal(f.chat.messages[0].reactions,undefined);
  const chat={mode:'group',folder:'',messages:[{id:'old',who:'gem',text:'旧内容'}]};
  const g=fixture([reply],{chat});
  await g.start('重要'.repeat(7000));
  assert.equal(chat.messages[0].reactions,undefined);
  assert.doesNotMatch(g.invocations[0].prompt,/"ref":1\b/);
  const h=fixture([JSON.stringify({messages:['按你说的改。'],next:'done',reaction:{to:2,emoji:'👍',kind:'correction'}}),result('看到了','done')],{onPost:(m,j)=>{if(m.text==='按你说的改。')j.steer('再加一个月的费用')}});
  await h.start('这儿少了两项。');
  assert.ok(h.chat.messages.every(m=>!m.reactions));
});
