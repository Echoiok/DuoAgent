'use strict';
// Small, escaped subset for chat. No input HTML, remote images, file links,
// generated styles or embedded resources are inserted into the document.
const Markdown=(()=>{
  const quote=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
  function webUrl(s){
    if(typeof s!=='string'||s.length>2048||!/^https:\/\//i.test(s)||/[\x00-\x20\\<>"\x7f]/.test(s))return '';
    try{
      const u=new URL(s);
      if(u.protocol!=='https:'||u.username||u.password)return '';
      return u.href;
    }catch{return ''}
  }
  function linkButton(link,label){
    if(link.startsWith('https://vertexaisearch.cloud.google.com/grounding-api-redirect/')){
      label=(link===label?'搜索来源':label)+' · 经 Google 跳转';
    }
    return '<button class="md-link" data-act="webLink" data-key="'+quote(link)+'" title="'+quote(link)+'">'+quote(label)+' ↗</button>';
  }
  // Some CLI models emit bare HTTPS citations. Keep code and Markdown
  // images literal, and route every link through the same native confirmation.
  function prose(s){
    let out='',i=0;
    for(const m of s.matchAll(/https:\/\/[^\s\x60<>"'\[\]（）【】。，、；：！？《》“”]+/gi)){
      let raw=m[0].replace(/[.,;!?]+$/,'');
      if(raw.endsWith(')')){
        let balance=0;
        for(const ch of raw)balance+=ch==='('?1:ch===')'?-1:0;
        while(balance<0&&raw.endsWith(')')){raw=raw.slice(0,-1);balance++}
      }
      const href=webUrl(raw);
      if(!href||/[\w@]/.test(s[m.index-1]||''))continue;
      out+=quote(s.slice(i,m.index))+linkButton(href,raw);
      i=m.index+raw.length;
    }
    return out+quote(s.slice(i));
  }
  function inline(s){
    const re=/\x60([^\x60\n]+)\x60|\*\*([^*\n]+)\*\*|(!?)\[([^\[\]\n]{1,300})\]\(([^()\n]{1,2048})\)/g;
    let result='',pos=0;
    for(const m of s.matchAll(re)){
      result+=prose(s.slice(pos,m.index));
      pos=m.index+m[0].length;
      if(m[1])result+='<code>'+quote(m[1])+'</code>';
      else if(m[2])result+='<b>'+quote(m[2])+'</b>';
      else{
        const link=webUrl(m[5]);
        if(m[3]||!link)result+=quote(m[4]);
        else result+=linkButton(link,m[4]);
      }
    }
    return result+prose(s.slice(pos));
  }
  function highlight(s,lang){
    if(!/^(?:js|jsx|ts|tsx|javascript|typescript|css|py|python|json|c|cpp|java|cs|go|rs|rust|lua|luau|sh|bash|ps1|powershell|sql)$/i.test(lang)||s.length>30000)return quote(s);
    const parts=/(?:\/\/|#|--)[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b(?:async|await|function|if|else|elif|then|end|for|while|in|of|try|catch|throw|return|def|class|const|let|var|local|from|import|export|new|public|private|void|fn|func|true|false|null|nil|none|select|as|where|and|or|not|break|continue|yield|[0-9]+)\b/gi;
    let out='',pos=0;
    for(const m of s.matchAll(parts)){
      const type=/^[/#-]/.test(m[0])?'comment':/^['"]/.test(m[0])?'string':'key';
      out+=quote(s.slice(pos,m.index))+'<span class="hl-'+type+'">'+quote(m[0])+'</span>';
      pos=m.index+m[0].length;
    }
    return out+quote(s.slice(pos));
  }
  const cells=s=>s.trim().replace(/^\||\|$/g,'').split('|').map(v=>v.trim());
  function tableHead(a,b){
    if(!a.includes('|')||!b?.includes('|'))return false;
    const columns=cells(b);
    return columns.length>1&&columns.length<=20&&cells(a).length===columns.length&&columns.every(v=>/^:?-{3,}:?$/.test(v));
  }
  function render(text,reviewBlocks=true){
    const lines=String(text||'').replace(/\r\n?/g,'\n').split('\n');
    const blocks=[];
    let blank=false;
    function add(html){
      if(blank&&blocks.length)blocks.push('<div class="md-gap"></div>');
      blocks.push(html);blank=false;
    }
    const bullet=/^\s{0,6}(?:([-*+])|(\d{1,7})[.)])\s+(.+)$/;
    for(let i=0;i<lines.length;){
      const line=lines[i++];
      if(!line.trim()){blank=true;continue}
      const fence=/^\s{0,3}\x60{3}([\w.+#-]{0,32})\s*$/.exec(line);
      if(fence){
        let start=i;
        while(i<lines.length&&!/^\s{0,3}\x60{3,}\s*$/.test(lines[i]))i++;
        const body=lines.slice(start,i++).join('\n');
        if(reviewBlocks&&['duo-report','duo-proof'].includes(fence[1])){
          add(fence[1]==='duo-report'?'<div class="review-prose">'+render(body,false)+'</div>':
            '<details class="review-proof"><summary>补充核验材料</summary><pre>'+quote(body)+'</pre></details>');
          continue;
        }
        add('<pre>'+(fence[1]?'<small>'+quote(fence[1])+'</small>':'')+highlight(body,fence[1])+'</pre>');
        continue;
      }
      const heading=/^(#{1,6})\s+(.+)$/.exec(line);
      if(heading){add('<div class="md-title" role="heading" aria-level="'+heading[1].length+'">'+inline(heading[2])+'</div>');continue}
      if(/^>\s?/.test(line)){add('<blockquote>'+inline(line.slice(1).trimStart())+'</blockquote>');continue}
      if(tableHead(line,lines[i])){
        i++;
        const row=(s,tag)=>'<tr>'+cells(s).map(v=>'<'+tag+'>'+inline(v)+'</'+tag+'>').join('')+'</tr>';
        let table='<div class="md-table"><table><thead>'+row(line,'th')+'</thead><tbody>';
        while(i<lines.length&&lines[i].includes('|')&&cells(lines[i]).length<=20)table+=row(lines[i++],'td');
        add(table+'</tbody></table></div>');continue;
      }
      let m=bullet.exec(line);
      if(m){
        const tag=m[2]?'ol':'ul';
        let list='<'+tag+(m[2]?' start="'+Number(m[2])+'"':'')+'>';
        for(;;){
          list+='<li>'+inline(m[3])+'</li>';
          m=i<lines.length&&bullet.exec(lines[i]);
          if(!m||!!m[2]!== (tag==='ol'))break;
          i++;
        }
        add(list+'</'+tag+'>');continue;
      }
      add('<div>'+inline(line)+'</div>');
    }
    return blocks.join('');
  }
  return {render,webUrl};
})();
if(typeof module!=='undefined')module.exports=Markdown;
