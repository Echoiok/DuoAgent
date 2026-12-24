const fs=require('node:fs');
const path=require('node:path');
const {mime}=require('./agents');
const skip=/^(?:\.|node_modules$|venv$|__pycache__$|dist$|build$|target$|vendor$|coverage$|out$|cache$|logs?$|temp$)/i;
const secret=/^\.|(?:secrets?|password|creds?|credentials?|tokens?|private[._-]?key|id_rsa|keystore|\.env\b|\.pem$|\.key$|\.pfx$|lock\.(json|yaml)$)/i;
const source=/\.(?:html?|css|scss|less|jsx?|tsx?|vue|svg|py|java|kt|cpp|cc|cs|sql|xml|swift|c|h|hpp|md|txt|lua[u]?|go|rs|rb|php|gd|svelte|dart|[mc]js|toml|json|ya?ml)$/i;
function image(p){return Object.hasOwn(mime,path.extname(p).toLowerCase())}
function scrub(text) {
  return text.replace(/^(.*(?:authorization|apikey|api[_-]?key|access[_-]?token|password|client[_-]?secret|bearer\s|private key).*?)$/gim,'[敏感行已省略]').replace(/\b(?:sk-|ghp_|github_pat_|AIza)[a-z0-9_\-]{14,}/gi,'[已遮盖]');
}
function safe(root,p) {
  if(!p || typeof p!=='string')return;
  const full=path.resolve(root,p), rel=path.relative(root,full);
  if(!rel||path.isAbsolute(rel)||rel.split(path.sep).some(s=>skip.test(s)||secret.test(s)))return;
  let d=root;
  for(const part of rel.split(path.sep)) {
    d=path.join(d,part);
    try { if(fs.lstatSync(d).isSymbolicLink())return }catch {return}
  }
  return rel;
}
async function snapshot(root) {
  const data=new Map();let incomplete=false,seen=0;
  async function dir(d) {
    let list;
    try{list=await fs.promises.readdir(d,{withFileTypes:true})}catch{incomplete=true;return}
    for (const item of list) {
      if(++seen>12500){incomplete=true;return}
      if(item.isSymbolicLink()||skip.test(item.name)||secret.test(item.name))continue;
      const p=path.join(d,item.name);
      if(item.isDirectory()){await dir(p);continue}
      if(!item.isFile()||!(source.test(p)||image(p)))continue;
      try{ const s=await fs.promises.stat(p);data.set(path.relative(root,p),s.mtimeMs+'-'+s.size) }catch{}
    }
  }
  await dir(root);
  return {data,incomplete};
}
function pack(root,files,images) {
  const pics=images.slice(),names=[],parts=[];
  let n=0,size=pics.reduce((a,b)=>a+fs.statSync(b).size,0);
  for (const item of new Set(files)) {
    const rel=safe(root,item);
    if(!rel)continue;
    const p=path.join(root,rel);
    try{
      const s=fs.statSync(p);
      if(!s.isFile())continue;
      if(image(p)){
        if(pics.length<5 && !pics.includes(p)&&size+s.size<=14*1024*1024) {
          pics.push(p);names.push(rel);size+=s.size;
        }
      } else if(source.test(rel)&&s.size<400000&&n<42000 && parts.length<12) {
        const content=fs.readFileSync(p,'utf8');
        if(content.includes('\0'))continue;
        const txt=scrub(content).slice(0,Math.min(15000,42000-n));
        n+=txt.length;
        parts.push({file:rel,excerpt:txt,truncated:txt.length<content.length});
        names.push(rel);
      }
    }catch{}
  }
  return {names,images:pics,parts};
}
module.exports={snapshot,pack,safe,image,scrub};
