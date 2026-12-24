const fs=require('node:fs'),path=require('node:path');
const {Work}=require('../app/work');
const dir=path.resolve('.qa');fs.mkdirSync(dir,{recursive:true});
const folder=fs.mkdtempSync(path.join(dir,'roundtrip-'));
const c={folder,messages:[]};
const job=new Work(c,{share:true,retries:1},()=>{});
const timeout=setTimeout(()=>job.stop(),240000);
job.start({text:'只在当前空白测试目录新建文件 check.txt。内容为单独一行 APRICOT 42，使用 UTF-8，无需运行命令或添加其他文件。',mode:'duo'}).then(()=>{
  clearTimeout(timeout);
  console.log(JSON.stringify(c,null,2));
  if(fs.readFileSync(path.join(folder,'check.txt'),'utf8').trim()!=='APRICOT 42'||c.state!=='审核通过'||!c.messages.some(m=>m.tag==='独立创意'))process.exitCode=1;
});
