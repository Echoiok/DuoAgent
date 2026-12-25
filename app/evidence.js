'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {mime}=require('./agents');
const skip=/^(?:\.|node_modules$|venv$|__pycache__$|dist$|build$|target$|vendor$|coverage$|out$|cache$|logs?$|temp$)/i;
const blocked=/secrets?|password|creds?|credentials?|private[._-]?key|api[._-]?key|id_rsa|id_ed25519|keystore|\.env\b|\.pem$|\.key$|\.pfx$|lock\.(json|yaml)$/i;
const code=/\.(?:jsx?|tsx?|vue|py|java|kt|cpp|cc|cs|swift|c|h|hpp|lua[u]?|go|rs|rb|php|gd|svelte|dart|[mc]js)$/i;
const source=p=>code.test(p)||/\.(?:html?|css|scss|less|svg|sql|xml|md|txt|toml|json|ya?ml)$/i.test(p);
const sensitive=p=>blocked.test(p)||(/tokens?/i.test(p)&&(!code.test(p)||/^(?:(?:access|auth|refresh|session|private)[._-])?tokens?\./i.test(p)));
const preview=p=>/^duo-review-[\w-]+\.(png|webp|jpe?g)$/i.test(p);
const maxText=2*1024*1024, budget=42000, maxFiles=80;
function image(p){return Object.hasOwn(mime,path.extname(p).toLowerCase())}
function scrub(text) {
  return text.replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|$)/gi,'[密钥已省略]')
    .replace(/^.*(?:authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|\btoken["']?\s*[:=]|password|client[_-]?secret|\bsecret["']?\s*[:=]|bearer\s|private key).*$/gim,'[敏感行已省略]')
    .replace(/\b(?:sk-|ghp_|github_pat_|AIza)[a-z0-9_\-]{14,}/gi,'[已遮盖]');
}
// Missing path components are allowed only to describe deletions/moves. Never
// use those paths to read data. Reject hidden ancestors, links and streams.
function safe(root,p,missing=false) {
  if(!p||typeof p!=='string'||/[\x00-\x1f]/.test(p))return;
  const rel=path.relative(root,path.resolve(root,p));
  if(!rel||path.isAbsolute(rel)||rel.includes(':'))return;
  const pieces=rel.split(path.sep);
  if(pieces.some((s,i)=>skip.test(s)||sensitive(s)||(i<pieces.length-1&&/tokens?/i.test(s))))return;
  let d=root;
  for (const part of pieces){
    d=path.join(d,part);
    try{if(fs.lstatSync(d).isSymbolicLink())return}
    catch(e){return missing&&e.code==='ENOENT'?rel:undefined}
  }
  return rel;
}
const version=s=>s.mtimeMs+'-'+s.ctimeMs+'-'+s.size;
function stamp(root,rel){
  if(!safe(root,rel))return;
  try{return version(fs.statSync(path.join(root,rel)))}catch{return}
}
// A Desktop or Downloads folder is a container for unrelated projects.
// Do not recurse, save a broad text baseline, or infer changes elsewhere
// from another application's writes, even when broad sharing is enabled.
function sharedRoot(root,known=[]){
  const base=path.basename(path.resolve(root));
  return /^(?:Desktop|Downloads|Documents|桌面|下载|文档|我的文档)$/i.test(base)||
    known.some(p=>p&&!path.relative(path.resolve(root),path.resolve(p)));
}
async function snapshot(root,{baseline=false,focused=sharedRoot(root)}={}) {
  const data=new Map(),originals=new Map();
  let incomplete=false,seen=0,bytes=0;
  async function dir(d){
    let list;
    try{list=await fs.promises.readdir(d,{withFileTypes:true})}catch{incomplete=true;return}
    for(const item of list){
      if(focused&&(!item.isFile()||!preview(item.name)))continue;
      if(++seen>12500){incomplete=true;return}
      if(item.isSymbolicLink()||skip.test(item.name)||sensitive(item.name))continue;
      const p=path.join(d,item.name);
      if(item.isDirectory()){if(!/tokens?/i.test(item.name))await dir(p);continue}
      if(!item.isFile()||!(source(p)||image(p)))continue;
      const rel=path.relative(root,p);
      try{
        const s=await fs.promises.stat(p);
        data.set(rel,version(s));
        // The opt-in script baseline is local, bounded and never persisted.
        if(baseline&&!image(p)&&s.size<=maxText&&bytes+s.size<=16*1024*1024&&safe(root,rel)){
          bytes+=s.size;
          const text=await fs.promises.readFile(p,'utf8');
          if(!text.includes('\0'))originals.set(rel,text);
        }
      }catch{incomplete=true}
    }
  }
  await dir(root);
  return {data,originals,incomplete,focused};
}

// Keep only successful item-level edits. Turn-wide git diffs may include
// unrelated work and paths above the project selected by the user.
function remember(changes,root,p,event){
  const kind=event?.kind||{},move=kind.move_path||kind.movePath;
  const from=safe(root,p,true),rel=move?safe(root,move,true):from;
  if(!from||!rel)return;
  const prior=changes.get(from);
  const op=move?'move':kind.type||'write';
  const chunk=typeof event?.diff==='string'?event.diff:'';
  const previous=prior?.patch||'';
  const created=op==='add'||!!prior?.created;
  const patch=created?'':[previous,chunk].filter(Boolean).join('\n');
  // A missing hunk must not silently leave an older hunk as the entire record.
  const incomplete=!created&&(prior?.incomplete||((op==='write'||op==='update'||op==='delete')&&!chunk));
  // A rename is a change even if it has no textual hunks.
  const origin=prior?.from||(move?from:'');
  if(move)changes.delete(from);
  changes.set(rel,{op,from:origin,created,incomplete,lastPatch:chunk.length<=maxText?chunk:'',
    patch:patch.length<=maxText?patch:'',overflow:patch.length>maxText||prior?.overflow,
    version:stamp(root,rel)});
  return rel;
}

// Compare script edits with the beginning of this task, never with HEAD.
// Skip equal lines, including unrelated edits already present in the worktree.
function difference(oldText,newText){
  const a=oldText.split(/\r?\n/),b=newText.split(/\r?\n/);
  let lo=0,ar=a.length,br=b.length;
  while(lo<ar&&lo<br&&a[lo]===b[lo])lo++;
  while(ar>lo&&br>lo&&a[ar-1]===b[br-1]){ar--;br--}
  if(ar===lo&&br===lo)return '';
  const out=[];
  function emit(i,j,k,l){
    out.push('@@ -'+(i+1)+','+(j-i)+' +'+(k+1)+','+(l-k)+' @@');
    for(;i<j;i++)out.push('-'+a[i]);
    for(;k<l;k++)out.push('+'+b[k]);
  }
  // Re-synchronize after insertions before emitting a later deletion. A
  // bounded search keeps large, unrelated files from triggering quadratic work.
  let i=lo,j=lo,steps=3*(ar+br-2*lo)+16;
  while(i<ar&&j<br){
    if(a[i]===b[j]){i++;j++;continue}
    const left=new Map(),right=new Map();
    let x=ar,y=br;
    for(let k=0;k<1024&&steps-->0&&(i+k<ar||j+k<br);k++){
      if(i+k<ar){
        if(right.has(a[i+k])){x=i+k;y=right.get(a[x]);break}
        if(!left.has(a[i+k]))left.set(a[i+k],i+k);
      }
      if(j+k<br){
        if(left.has(b[j+k])){x=left.get(b[j+k]);y=j+k;break}
        if(!right.has(b[j+k]))right.set(b[j+k],j+k);
      }
    }
    emit(i,x,j,y);i=x;j=y;
  }
  if(i<ar||j<br)emit(i,ar,j,br);
  return out.join('\n');
}
function sample(text,limit){
  if(text.length<=limit)return text;
  const marker='\n…（节选）…\n',edge=Math.max(0,Math.floor((limit-marker.length)/2));
  if(!edge)return marker.slice(0,limit);
  return text.slice(0,edge).replace(/[\uD800-\uDBFF]$/,'')+marker+text.slice(-edge).replace(/^[\uDC00-\uDFFF]/,'');
}

function pack(root,files,images,options={}){
  const {before,changes=new Map(),inactive=[],hidden=0,incomplete=false}=options;
  const pics=images.slice(),names=[],parts=[],entries=[],texts=[];
  let bytes=pics.reduce((n,f)=>n+fs.statSync(f).size,0);
  const coverage={references:images.length,sent:0,partial:0,skipped:hidden+inactive.length,hidden,incomplete,entries};
  function skipFile(file,reason){coverage.skipped++;entries.push({file,status:'未审',reason})}
  for(const item of new Set(files)){
    const rel=safe(root,item,true);
    if(!rel){coverage.skipped++;coverage.hidden++;continue}
    const change=changes.get(rel);
    const p=path.join(root,rel),exists=!!safe(root,rel);
    const removed=!exists&&change?.op==='delete';
    if(!exists&&!removed){skipFile(rel,'文件不可用');continue}
    try{
      const stat=exists?fs.statSync(p):null;
      if(stat&&!stat.isFile()){skipFile(rel,'非普通文件');continue}
      if(change?.op==='delete'&&exists&&!options.broad){skipFile(rel,'删除后重新出现');continue}
      if(change?.created&&removed){skipFile(rel,'新建后又已删除');continue}
      if(change?.version&&stat&&version(stat)!==change.version&&!options.broad){
        skipFile(rel,'写入后发生额外变化');continue;
      }
      if(image(rel)){
        if(!stat||!stat.size||pics.some(f=>!path.relative(f,p))||pics.length>=5||bytes+stat.size>14*1024*1024){
          skipFile(rel,'图片缺失、重复或超出上限');continue;
        }
        pics.push(p);bytes+=stat.size;names.push(rel);
        entries.push({file:rel,status:'已送审',reason:'成品图'});continue;
      }
      if(!source(rel)){skipFile(rel,'暂不支持的格式');continue}
      if(texts.length>=maxFiles){skipFile(rel,'超过文件预算');continue}
      const existed=before?.data.has(change?.from||rel);
      const original=before?.originals?.get(change?.from||rel);
      const changedAgain=change?.version&&stat&&version(stat)!==change.version;
      const label=removed?'删除':change?.from?'重命名':change?.created?'新增':'修改';
      let content='',format='变更片段';
      if(removed){
        content=original??(!change.incomplete&&!change.overflow?change.patch:'');
        format='已删除内容';
      }else if(original!==undefined&&stat.size<=maxText){
        const current=fs.readFileSync(p,'utf8');
        content=difference(original,current);
        if(!content&&change?.from){content='仅路径变更';format='重命名'}
      }else if(change?.overflow){skipFile(rel,'补丁过大');continue}
      else if(change?.incomplete&&existed){skipFile(rel,'缺少本轮差异');continue}
      else if(change?.patch&&!change.incomplete&&!changedAgain){
        content=change.patch;
      }else if(change?.from&&!change.created&&!changedAgain&&!change.incomplete){
        content='仅路径变更';format='重命名';
      }else{
        if(stat.size>maxText){skipFile(rel,'文件过大且无可用补丁');continue}
        if(!before||change?.created||(!existed&&!before.incomplete&&!before.focused)){
          content=fs.readFileSync(p,'utf8');format='新文件';
        }
        else {skipFile(rel,'缺少本轮差异');continue}
      }
      if(!content.trim()||content.includes('\0')){skipFile(rel,'空文件、无变化或二进制');continue}
      const clean=scrub(content);
      texts.push({file:rel,kind:label,format,from:change?.from||undefined,clean:sample(clean,15000),long:clean.length>15000,redacted:clean!==content});
    }catch{skipFile(rel,'读取失败')}
  }
  // Distribute the budget among all changed files before growing longer ones.
  const limits=new Map();let remaining=budget,unallocated=texts.length;
  for(const t of [...texts].sort((a,b)=>a.clean.length-b.clean.length)){
    const limit=Math.min(t.clean.length,15000,Math.floor(remaining/unallocated--));
    limits.set(t,limit);remaining-=limit;
  }
  for(const t of texts){
    const {clean,long,...meta}=t,limit=limits.get(t),truncated=long||clean.length>limit;
    const partial=truncated||t.redacted;
    parts.push({...meta,excerpt:sample(clean,limit),truncated});
    names.push(t.file);
    if(partial)coverage.partial++;
    const reason=[t.format,truncated&&'已截断',t.redacted&&'已脱敏'].filter(Boolean).join(' · ');
    entries.push({file:t.file,status:partial?'部分':'已送审',reason});
  }
  for(const file of inactive.slice(0,100))entries.push({file,status:'未审',reason:'不在共享范围'});
  coverage.sent=names.length;
  coverage.complete=!!names.length&&!coverage.skipped&&!coverage.partial&&!incomplete;
  coverage.entries=entries.slice(0,120);
  return {names,images:pics,parts,coverage};
}

async function collect(root,before,changes,images,settings,hidden=0){
  const files=new Set(changes.keys()),inactive=[],allowed=[];
  const focused=!!before?.focused;
  const broad=settings.broad&&!focused;
  let incomplete=!!before?.incomplete;
  if(settings.share&&before){
    const after=await snapshot(root,{focused});
    incomplete||=after.incomplete;
    const moved=new Set([...changes.values()].map(c=>c.from).filter(Boolean));
    for(const [p,v] of after.data){
      if(before.data.get(p)!==v&&(!before.incomplete||before.data.has(p)||preview(p)))files.add(p);
    }
    if(!after.incomplete)for(const p of before.data.keys()){
      if(after.data.has(p)||moved.has(p)||changes.has(p))continue;
      files.add(p);
      if(broad)changes.set(p,{op:'delete'});
    }
  }
  for(const f of files){
    if(settings.share&&(changes.has(f)||preview(f)||broad))allowed.push(f);
    else inactive.push(f);
  }
  const proof=pack(root,allowed,images,{changes,before,hidden,inactive,incomplete,broad});
  if(focused)proof.coverage.focused=true;
  return {...proof,files:[...files].slice(0,100)};
}
module.exports={snapshot,pack,safe,image,scrub,remember,collect,difference,sharedRoot};
