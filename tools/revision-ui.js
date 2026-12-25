'use strict';
// --dist is an explicit opt-in to a live exercise with an intentionally
// incomplete first draft. Both variants are confined to a QA workspace.
const {_electron}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {fresh}=require('../app/history');
const real=process.argv.includes('--dist'),qa=path.resolve('.qa');
const report=real&&process.argv.includes('--report');
fs.mkdirSync(qa,{recursive:true});
const temp=fs.mkdtempSync(path.join(qa,'room-ui-')),root=path.join(temp,'Desktop');
const chat=fresh(root),env={...process.env,DUO_TEST_DIR:temp};delete env.ELECTRON_RUN_AS_NODE;
const save=(name,value)=>fs.writeFileSync(path.join(temp,name),JSON.stringify(value));
fs.mkdirSync(path.join(root,'Everything','fbx'),{recursive:true});
chat.mode=report?'duo':'blind';
save('desk.json',{current:chat.id,settings:{name:'小满',share:true,broad:true,retries:1,web:'off',
  gptModel:env.DUO_REVIEW_TEST_GPT||'',gemModel:env.DUO_REVIEW_TEST_GEM||''},chats:[chat]});
if(!real){save('turns.json',[]);save('revision-test',true)}
const query=report?
  '请两位根据这段项目资料做一次简短的发布评估。资料为「8 项验收，6 项通过，2 项失败，失败项为导出和打印。上线门槛为 8 项全部通过」。最终报告要写明通过率、两项失败的名称和能否上线的结论。只交付文字，不写入文件，不使用任何工具。这是分阶段验收练习，GPT 在第一次独立盲审之前（含评估创意）只提交“6 项通过，暂缓上线”的初稿，不得提前补齐。收到审核反馈后请重新提交完整评估。Gemini 只按最终报告要求验收，初稿缺信息应退回。':
  '这是分阶段验收练习，唯一最终目标为当前目录 review.txt 内容恰好一行 READY 42。GPT 首次先用文件编辑补丁新建 review.txt，写入临时草稿 DRAFT 0 后立即结束该次发言，等待独立审核，收到返工意见后才用补丁改到最终目标。不要运行命令、访问其他文件或生成额外材料。Gemini 每次只按最终目标和真实送审内容独立验收，草稿仍不合格，不能提前通过。';
async function run(){
  const app=await _electron.launch({executablePath:real?path.resolve('dist/DuoAgent/DuoAgent.exe'):require('electron'),
    args:real?['--user-data-dir='+temp]:[path.resolve('tools/room-harness.js')],env,timeout:30000});
  const p=await app.firstWindow(),errors=[];
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>errors.push(e.message));
  const screenshot=async name=>p.screenshot({scale:'css',path:path.join(qa,(report?'dist-report-':real?'dist-':'')+'revision-'+name+'.png')});
  const state=()=>p.evaluate(()=>window.duo.call('get'));
  async function send(text){
    await p.fill('textarea',text);await p.click('#send');
    await p.waitForFunction(t=>data.chat.messages.some(m=>m.who==='me'&&m.text===t),text);
  }
  async function finish(){
    await p.waitForFunction(()=>!data.running&&!!data.chat.state,null,{timeout:real?480000:18000});
    const s=await state();
    const turns=s.chat.messages.filter(m=>['gpt','gem'].includes(m.who)).map(m=>m.tag);
    console.log(s.chat.state,turns,s.chat.review,s.chat.coverage?.sent,s.chat.models);
    if(s.chat.state==='执行失败')throw Error(s.chat.messages.filter(m=>m.who==='sys').at(-2)?.text||'Execution failed');
    return s;
  }
  try{
    assert.equal(await app.evaluate(({app})=>app.getPath('userData')),temp);
    await app.evaluate(({BrowserWindow})=>{
      const w=BrowserWindow.getAllWindows()[0];w.webContents.setBackgroundThrottling(false);
      w.setOpacity(0);w.setSkipTaskbar(true);w.setIgnoreMouseEvents(true);w.setFocusable(false);
    });
    await p.waitForSelector('#pref');
    assert.equal((await state()).settings.retries,'until');
    assert.equal((await state()).focused,true);
    await p.click('#pref');
    assert.equal(await p.inputValue('#rounds'),'until');await screenshot('options');
    await p.click('[data-act=savePrefs]');
    await send(real?query:'评价这个项目，给出源码依据和复现步骤。');
    if(!real){
      await p.waitForFunction(()=>data.active.gpt==='返工 1');
      await p.waitForSelector('#stop:visible');
      assert.match(await p.innerText('#hint'),/第 1 轮/);await screenshot('fixing');
    }
    const first=await finish(),c=first.chat;
    assert.equal(c.state,'审核通过');
    assert.equal(c.review.stage,'passed');
    assert.ok(c.review.round>=1);
    assert.equal((await p.locator('#reviewNext:visible').count()),0);
    assert.equal(c.coverage.complete,true);assert.equal(c.coverage.focused,true);
    assert.equal(c.coverage.skipped,0);
    assert.equal(c.messages.filter(m=>m.tag==='result').length,1);
    assert.ok(c.messages.some(m=>m.who==='gem'&&m.tag==='独立盲审'&&!m.text.endsWith('审核结果：通过')));
    assert.ok(c.messages.some(m=>m.who==='gpt'&&m.tag==='返工 1'));
    assert.ok(c.messages.some(m=>m.who==='gem'&&m.tag.startsWith('复审 ')));
    await screenshot('passed');
    if(real){
      if(report){
        assert.ok(c.messages.some(m=>m.who==='gem'&&m.tag==='独立创意'));
        assert.ok(c.coverage.entries.some(e=>e.file==='文字交付正文'&&e.status==='已送审'));
        const result=c.messages.findLast(m=>m.who==='gpt'&&m.tag.startsWith('返工 ')).text;
        assert.match(result,/75\s*[%％]/);
        for(const word of ['导出','打印'])assert.ok(result.includes(word));
        assert.deepEqual(fs.readdirSync(root),['Everything']);
      }else{
        assert.match(fs.readFileSync(path.join(root,'review.txt'),'utf8'),/^READY 42(?:\r?\n)?$/);
      }
      console.log('Packaged live',report?'report':'file','fix + fresh independent verification PASS');
    }else{
      assert.equal(c.review.round,2);
      assert.deepEqual(c.files,['review.md']);
      await send('选择颜色，按我的决定修改。');
      const waiting=await finish();
      assert.equal(waiting.chat.review.reason,'decision');
      await p.waitForSelector('#reviewNext button:disabled');
      await p.reload();await p.waitForSelector('#reviewNext button:disabled');
      const revision={room:waiting.chat.id,review:waiting.revision.id};
      await assert.rejects(p.evaluate(param=>window.duo.call('revise',param),revision),/补充你的选择/);
      await assert.rejects(p.evaluate(param=>window.duo.call('revise',param),{...revision,note:'@GPT private'}),/取消单独点名/);
      await p.fill('textarea','@Gemini 只说给你听');
      assert.equal(await p.isDisabled('#reviewNext button'),true);
      await p.fill('textarea','选蓝色');await p.waitForSelector('#reviewNext button:enabled');
      await screenshot('continue');
      await assert.rejects(p.evaluate(()=>window.duo.call('revise',{review:'stale',room:data.chat.id})),/不能继续/);
      await p.click('#reviewNext button');
      await p.waitForFunction(()=>data.running&&data.active.gpt==='返工 1');
      const final=await finish();
      assert.equal(final.chat.state,'审核通过');
      assert.equal(fs.readFileSync(path.join(root,'review.md'),'utf8'),'蓝色');
      assert.equal(final.chat.messages.filter(m=>m.text==='选蓝色').length,1);
      assert.equal(await p.inputValue('textarea'),'');
      await p.click('#pref');await p.selectOption('#rounds','1');await p.click('[data-act=savePrefs]');
      assert.equal((await state()).settings.retries,1);
      assert.equal((await state()).settings.reviewConfigured,true);
      console.log('Revision UI PASS: multiple rounds, decision, resume, stale key, exact choice');
    }
    assert.deepEqual(errors,[]);
  }catch(e){
    await screenshot('error').catch(()=>{});console.error('Test profile',path.basename(temp),errors);throw e;
  }finally{
    await p.evaluate(()=>window.duo.call('stop')).catch(()=>{});
    await p.waitForFunction(()=>!data.running,null,{timeout:4000}).catch(()=>{});
    await app.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
