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
let run=0;
function member(name){
  return class {
    constructor(folder,s,log){this.log=log;this.abort=new AbortController();this.folder=folder;this.social=s.social}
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
    async ask(text){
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
