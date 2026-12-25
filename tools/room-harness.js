'use strict';
// Test-only Electron entry point. It replaces the two provider boundaries, not
// the delivery coordinator, IPC, disk store, or renderer. Never bundled.
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const temp=process.env.DUO_TEST_DIR;
assert.equal(path.dirname(temp),path.resolve('.qa'));
assert.ok(path.basename(temp).startsWith('room-ui-'));
const {setTimeout:wait}=require('node:timers/promises');
// Never read or overwrite the user's clipboard or launch an external page.
const {clipboard,shell}=require('electron');
clipboard.writeText=value=>fs.writeFileSync(path.join(temp,'copied.txt'),value);
shell.openExternal=async url=>fs.writeFileSync(path.join(temp,'opened.txt'),url);
const rpc=require('../app/rpc');
const clientFile=path.join(temp,'clients.json');
const clients=()=>fs.existsSync(clientFile)?JSON.parse(fs.readFileSync(clientFile,'utf8')):{};
rpc.status=async who=>clients()[who]?.status||{ok:true,label:'测试登录'};
rpc.catalog=async who=>clients()[who]?.catalog||[];
const providers=require('../app/agents');
const recorded=JSON.parse(fs.readFileSync(path.join(temp,'turns.json'),'utf8'));
let run=0,editions=0;
function member(name){
  return class {
    constructor(folder,s,log){this.log=log;this.abort=new AbortController();this.folder=folder;this.social=s.social}
    async revision(text,images){
      assert.equal(this.folder,path.join(temp,'Desktop'));
      const file=path.join(this.folder,'review.md');
      this.log('model',name+'-test');
      let answer;
      if(name==='gpt'){
        const n=++editions;
        if([2,3,5].includes(n)){
          assert.match(text,/继续原任务/);
          if(n===5)assert.match(text,/选蓝色/);
          await wait(550,undefined,{signal:this.abort.signal});
        }
        const prior=n>1?fs.readFileSync(file,'utf8'):'';
        const content=['','首次评估','评估附依据','评估附依据和复现步骤','等待选色','蓝色'][n];
        fs.writeFileSync(file,content);
        this.log('file',file,{kind:{type:n===1?'add':'update'},diff:'@@ -1 +1 @@\n-'+prior+'\n+'+content});
        fs.writeFileSync(path.join(this.folder,'Everything','fbx','asset-'+n+'.png'),'unrelated');
        answer=['','评估初稿写好了。','补充了对应的源码节选。','把复现步骤补全了。','还需要确定颜色。','改成蓝色了。'][n];
      }else{
        assert.match(text,/独立验收员/);assert.doesNotMatch(text,/Everything|fbx|asset-\d/);
        assert.equal(images.length,0);
        assert.match(text,/review\.md/);
        await wait(300,undefined,{signal:this.abort.signal});
        answer=['','缺少引用的源码依据。\n审核结果：待确认','依据齐了，还差复现步骤。\n审核结果：修改',
          '源码和步骤都能在报告中核对。\n审核结果：通过','红色和蓝色都可用，需要你选一个。\n审核结果：需用户决定','已核对蓝色。\n审核结果：通过'][editions];
      }
      this.log('text',answer,'finish');return answer;
    }
    async work(text){
      // The renderer test explicitly seeds a single throwaway workspace.
      const root=path.join(temp,'mini-workspace');
      assert.equal(this.folder,root);
      this.log('model',name+'-test');
      if(name==='gem'){
        assert.match(text,/独立验收员/);
        assert.match(text,/const lives=3/);
        const review='只改了复活次数。其余文件没有进入材料。\n审核结果：通过';
        this.log('text',review,'answer');return review;
      }
      this.log('diagnostic','连接异常');
      this.log('text','正在检查','answer');
      await wait(240,undefined,{signal:this.abort.signal});
      this.log('text','角色设置。','answer');
      for(let n=0;n<300&&!fs.existsSync(path.join(temp,'proceed'));n++)await wait(60,undefined,{signal:this.abort.signal});
      const file=path.join(root,'player.js');
      fs.writeFileSync(file,'const lives=3;\n');
      this.log('file',file,{kind:{type:'update'},diff:'@@ -1 +1 @@\n-const lives=1;\n+const lives=3;\n'});
      fs.writeFileSync(path.join(root,'unreported.txt'),'UNSHARED');
      this.log('text','已把复活次数改为 **3 次**。','done');
      return '完成';
    }
    async steer(){return true}
    async ask(text,images){
      if(!this.social&&fs.existsSync(path.join(temp,'revision-test')))return this.revision(text,images);
      if(!this.social)return this.work(text);
      this.log('text','{"messages":["DO_NOT_PUBLISH_THIS_PREVIEW"');
      await wait(280,undefined,{signal:this.abort.signal});
      const idx=run++;
      const part=recorded[idx];
      if(part){
        assert.equal(name,part.who);
        if(idx>0&&!part.start)assert.ok(text.includes('"text":"结束了"'));
        if(part.web){
          this.log('web','start','search');
          await wait(520,undefined,{signal:this.abort.signal});
          this.log('web',part.web,'search');
        }
        return JSON.stringify({messages:part.messages,next:part.next,reaction:part.reaction});
      }
      return JSON.stringify({messages:['这次先聊第一个点。','然后是第二个点。','你怎么想？'],next:'peer'});
    }
    close(){this.abort.abort()}
  };
}
providers.Codex=member('gpt');providers.Gemini=member('gem');
require('../app/main');
