const {Codex,Gemini}=require('../app/agents');
const path=require('node:path'), fs=require('node:fs');
const cwd=path.resolve('.qa/live');
fs.mkdirSync(cwd,{recursive:true});
async function run(Agent) {
  const client=new Agent(cwd,{},(k,t)=>console.log(Agent.name,k,String(t).slice(0,240)));
  try {
    if(Agent===Codex) await client.ask('仅作桌面软件接口测试。在当前测试目录用 apply_patch 新建 duo-check.txt，写入一行 DUO。不要读取其他文件，不运行命令。只回复 OK 或说明错误。');
    else await client.ask('接口测试，请勿使用工具。请只回复一行：审核结果：通过');
  } finally {client.close()}
}
Promise.allSettled([run(Codex)]).then(a=>a.forEach(p=>{if(p.reason){console.error(p.reason);process.exitCode=1}}));
