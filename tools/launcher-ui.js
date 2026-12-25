'use strict';
// Windows source-entry test: no npm, no Node.js or app binaries on the
// simulated checkout's PATH. Installed user data and credentials stay out.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const execFile=require('node:util').promisify(require('node:child_process').execFile);
const root=path.resolve(__dirname,'..'),qa=path.join(root,'.qa');
const launcher='启动 DuoAgent.cmd',pkg=require('../package.json');
const archive='electron-v'+pkg.devDependencies.electron+'-win32-x64.zip';
const windows=process.env.SystemRoot;
async function main(){
  if(process.platform!=='win32')throw Error('Windows x64 required');
  fs.mkdirSync(qa,{recursive:true});
  const dir=fs.mkdtempSync(path.join(qa,'start-'));
  const checkout=path.join(dir,'下载 & 试用 (主分支) !'),local=path.join(dir,'local');
  const profile=path.join(dir,'profile'),receipt=path.join(profile,'launch-result.json');
  for(const f of [checkout,local,profile])fs.mkdirSync(f);
  for(const f of [launcher,'package.json'])fs.copyFileSync(path.join(root,f),path.join(checkout,f));
  fs.cpSync(path.join(root,'app'),path.join(checkout,'app'),{recursive:true,filter:f=>path.basename(f)!=='dragon.png'});
  const command=fs.readFileSync(path.join(checkout,launcher),'utf8');
  assert.doesNotMatch(command,/(?<!\r)\n/,'The source launcher needs Windows CRLF line endings');
  assert.ok(command.includes('v=\''+pkg.devDependencies.electron+'\''));
  assert.ok(command.includes(require(path.join(path.dirname(require.resolve('electron')),'checksums.json'))[archive]));
  // The copied app reports its actual version and source directory and exits.
  // Stub only the login probes. Neither CLI is required to show the window.
  const entry=path.join(checkout,'app','main.js');
  const init=String.raw`
  (()=>{
    const rpc=require('./rpc'),{app}=require('electron'),fs=require('node:fs'),path=require('node:path');
    rpc.status=async()=>({ok:false,label:'test'});
    app.on('browser-window-created',(_,w)=>{
      w.setOpacity(0);w.setSkipTaskbar(true);w.setIgnoreMouseEvents(true);w.setFocusable(false);
      w.webContents.setBackgroundThrottling(false);
      w.webContents.once('did-finish-load',async()=>{
        const version=await w.webContents.executeJavaScript('window.duo.call("get").then(v=>v.version)');
        fs.writeFileSync(path.join(process.env.DUO_TEST_DIR,'launch-result.json'),JSON.stringify({
          version,dir:app.getAppPath(),user:app.getPath('userData'),exe:process.execPath,pid:process.pid
        }));
        w.close();
      });
    });
  })();
  `;
  fs.writeFileSync(entry,init+fs.readFileSync(entry,'utf8'));
  const env={...process.env};
  for(const key in env)if(/^(?:path|localappdata|appdata|electron_run_as_node|node_options)$/i.test(key))delete env[key];
  Object.assign(env,{DUO_TEST_DIR:profile,LOCALAPPDATA:local,APPDATA:profile,PATH:[windows,path.join(windows,'System32')].join(';')});
  const run=()=>execFile(path.join(windows,'System32','cmd.exe'),['/d','/s','/c','""'+launcher+'""'],
    {windowsHide:true,windowsVerbatimArguments:true,cwd:checkout,env,timeout:1000000,maxBuffer:4*1024*1024});
  const offline=path.join(checkout,archive);
  fs.writeFileSync(offline,'invalid test data');
  await assert.rejects(run(),e=>{
    if(e.code!==1||!e.stdout.includes('SHA-256'))console.error(e.stdout,e.stderr);
    return e.code===1&&e.stdout.includes('SHA-256');
  });
  assert.ok(!fs.existsSync(receipt));fs.unlinkSync(offline);
  console.log('Corrupt local archive refused');
  const input=process.argv.find(x=>x.startsWith('--archive='));
  if(input)fs.copyFileSync(input.slice(10),offline);
  for(let i=0;i<2;i++){
    if(i===1){
      if(fs.existsSync(offline))fs.unlinkSync(offline);
      // The second start must reuse the runtime even without GitHub access.
      env.HTTPS_PROXY='http://127.0.0.1:1';env.NO_PROXY='';
      const meta=path.join(checkout,'package.json');
      fs.writeFileSync(meta,JSON.stringify({...pkg,version:'0.0.0-source-check'}));
    }
    const {stdout}=await run();
    console.log(stdout.trim());
    for(let n=0;!fs.existsSync(receipt)&&n<120;n++)await wait(150);
    const data=JSON.parse(fs.readFileSync(receipt,'utf8'));
    assert.equal(path.resolve(data.dir),checkout);assert.equal(path.resolve(data.user),profile);
    assert.ok(data.exe.startsWith(local+path.sep));
    assert.equal(data.version,i?'0.0.0-source-check':pkg.version);
    fs.unlinkSync(receipt);
    for(let n=0;n<80;n++){
      try{process.kill(data.pid,0)}catch{break}
      await wait(150);
    }
  }
  console.log('Launcher PASS: real Electron, pinned archive, offline restart, changed checkout loaded');
}
main().catch(e=>{console.error(e.message,e.stdout||'',e.stderr?.slice(-1100)||'');process.exitCode=1});
