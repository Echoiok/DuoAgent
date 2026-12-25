'use strict';

const Mentions=(()=>{
  let match,index=0,composing=false,box,preview='';
  const selected=new Map();
  function dismiss(){
    match=null;box.hidden=true;box.replaceChildren();
    field.removeAttribute('aria-activedescendant');
    field.setAttribute('aria-expanded','false');
  }
  function current(){
    if(field.disabled||composing||field.selectionStart!==field.selectionEnd)return;
    return ChatTools.atCursor(field.value,field.selectionStart);
  }
  function highlight(){
    const buttons=box.querySelectorAll('button');
    buttons.forEach((b,i)=>b.setAttribute('aria-selected',String(index===i)));
    if(buttons[index])field.setAttribute('aria-activedescendant',buttons[index].id);
  }
  function search(){
    match=current();
    if(!match||document.activeElement!==field){dismiss();return}
    index=0;menu.hidden=true;
    box.innerHTML='<div class="m-caption">点名回复 <span>↑ ↓ 选择　Enter 确定</span></div>'+
      match.choices.map(w=>`<button type="button" id="mention-${w}" role="option" tabindex="-1" data-member="${w}">
        ${avatar(w)}<b>${roles[w]}</b><span>${data.links[w].ok===false?'待连接':'仅 '+roles[w]+' 回复'}</span></button>`).join('');
    box.hidden=false;
    const free=innerHeight-$('#composer').getBoundingClientRect().bottom;
    box.classList.toggle('below',document.body.classList.contains('empty')&&free>box.offsetHeight+46);
    field.setAttribute('aria-expanded','true');highlight();
  }
  // In work mode only an explicit menu/avatar choice redirects a task.
  // Pasting somebody's code or email must never enable a writing agent.
  function target(){
    const people=ChatTools.addresses(field.value);
    const who=people.length===1?people[0]:'';
    if(mode==='group')return who;
    if(selected.get(id)!==who){selected.delete(id);return ''}
    return who;
  }
  function input(){
    fit();
    if(!composing)search();
    const who=target();
    if(who!==preview){preview=who;controls()}
  }
  function insert(who){
    if(field.disabled||modal.open||!ChatTools.names[who])return;
    const partial=current();
    const from=partial?.from??field.selectionStart,to=partial?.to??field.selectionEnd;
    const before=field.value.slice(0,from),after=field.value.slice(to);
    const left=before&&!/\s$/.test(before)?' ':'';
    const right=/^\s/.test(after)?'':' ';
    dismiss();field.focus();
    field.setRangeText(left+'@'+roles[who]+right,from,to,'end');
    if(!right)field.setSelectionRange(field.selectionEnd+1,field.selectionEnd+1);
    if(mode!=='group')selected.set(id,who);
    input();dismiss();controls();
  }
  function handle(e){
    if(composing&&e.target===field)return true;
    if(!match||box.hidden||e.target!==field||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return false;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      const n=match.choices.length;
      index=(index+(e.key==='ArrowUp'?-1:1)+n)%n;highlight();
    }else if(e.key==='Escape')dismiss();
    else if(e.key==='Tab'||e.key==='Enter')insert(match.choices[index]);
    else return false;
    e.preventDefault();return true;
  }
  function init(){
    box=$('#mentions');
    field.oninput=input;
    field.addEventListener('compositionstart',()=>{composing=true;dismiss()});
    field.addEventListener('compositionend',()=>{composing=false;input()});
    field.addEventListener('click',search);
    field.addEventListener('blur',dismiss);
    field.addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))search()});
    box.onmousedown=e=>e.preventDefault();
    box.onmousemove=e=>{
      const w=e.target.closest('button')?.dataset.member;
      if(w&&match){index=match.choices.indexOf(w);highlight()}
    };
    box.onclick=e=>{
      const w=e.target.closest('button')?.dataset.member;
      if(w)insert(w);
    };
    document.addEventListener('contextmenu',e=>{
      const av=e.target.closest('.av.gpt,.av.gem');
      if(!av?.closest('#log,#art,#crew,#live')||modal.open)return;
      e.preventDefault();
      insert(av.classList.contains('gpt')?'gpt':'gem');
    });
  }
  function reset(sent=false){
    dismiss();preview=null;
    if(sent)selected.delete(id);
  }
  return {init,handle,target,reset};
})();
