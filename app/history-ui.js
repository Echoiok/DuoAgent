'use strict';
const Rooms=(()=>{
  let archived=false,menuId,editId,popup,list,lastKey;
  function hide(focus=false){
    if(!menuId)return;
    const trigger=list.querySelector('[aria-expanded="true"]');
    trigger?.setAttribute('aria-expanded','false');
    if(focus)trigger?.focus({preventScroll:true});
    menuId=null;popup.hidden=true;
  }
  function show(button,point){
    const key=button.dataset.key,row=data.list.find(x=>x.id===key);
    if(!row||modal.open)return;
    const again=menuId===key&&!point;
    hide();if(again)return;
    Reactions.hide();menu.hidden=true;Mentions.reset();
    const live=data.running===key;
    const items=[['rename','edit','重命名'],row.archived?['restore','restore','恢复对话']:['archive','archive','归档'],['remove','bin','删除']];
    popup.innerHTML=items.map(([act,ic,label])=>`<button role="menuitem" data-act="${act}" data-key="${escape(key)}" ${live&&act!=='rename'?'disabled title="请先停止当前任务"':''}>${icon(ic,16)}${label}</button>`).join('')+
      (live?'<small>停止任务后可归档或删除</small>':'');
    menuId=key;button.setAttribute('aria-expanded','true');
    popup.hidden=false;
    const pos=button.getBoundingClientRect(),x=point?.clientX??pos.left,y=point?.clientY??pos.bottom+3;
    popup.style.left=Math.min(innerWidth-popup.offsetWidth-12,Math.max(8,x))+'px';
    popup.style.top=Math.min(innerHeight-popup.offsetHeight-12,Math.max(46,y))+'px';
    popup.querySelector('button').focus({preventScroll:true});
  }
  function init(){
    list=$('#history');popup=$('#roomMenu');
    list.oncontextmenu=e=>{
      const trigger=e.target.closest('.hist')?.querySelector('.room-more');
      if(trigger){e.preventDefault();show(trigger,e)}
    };
    list.onscroll=()=>hide();
    list.addEventListener('click',e=>{
      const trigger=e.target.closest('.room-more');
      if(trigger)show(trigger);
    });
    list.addEventListener('keydown',e=>{
      if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){
        const button=e.target.closest('.hist')?.querySelector('.room-more');
        if(button){e.preventDefault();show(button)}
      }
    });
    popup.onkeydown=e=>{
      if(e.key==='Escape'){hide(true);e.preventDefault();return}
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      const buttons=[...popup.querySelectorAll('button:enabled')],n=buttons.length;
      const i=(buttons.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+n)%n;
      e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?n-1:i].focus();
    };
    popup.addEventListener('click',e=>{if(e.target.closest('button'))hide()});
    for(const event of ['pointerdown','focusin'])document.addEventListener(event,e=>{
      if(!e.target.closest('#roomMenu,.room-more'))hide();
    });
    window.addEventListener('resize',()=>hide());
    window.addEventListener('blur',()=>hide());
    $('#search').oninput=()=>render();
    $('#search').onkeydown=e=>{
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();reset();render()}
    };
  }
  function reset(arch=false){
    archived=!!arch;$('#search').value='';$('#search').hidden=true;
  }
  function render(){
    const q=$('#search').value.toLowerCase().trim();
    const key=JSON.stringify([q,archived,id,data.running,data.list]);
    if(key===lastKey)return;
    lastKey=key;hide();
    const total=data.list.filter(x=>x.archived).length;
    $('#archCount').textContent=total||'';
    $('[data-act=recent]').setAttribute('aria-pressed',String(!archived));
    $('[data-act=archives]').setAttribute('aria-pressed',String(archived));
    $('#search').placeholder=archived?'搜索归档标题或项目':'搜索标题或项目';
    const matches=data.list.filter(i=>!!i.archived===archived&&(i.title+' '+i.folder).toLowerCase().includes(q));
    if(archived)matches.sort((a,b)=>b.archived-a.archived);
    list.innerHTML=matches.map(x=>`<div class="hist ${x.id===id?'active':''}">
      <button data-act="select" data-key="${escape(x.id)}" aria-current="${x.id===id}" title="${escape(x.title+(x.folder?'\n'+x.folder:''))}">${icon(x.id===data.running?'pulse':x.mode==='group'?'pair':'chat',16)}<span class="cut">${escape(x.title)}</span></button>
      <button data-key="${escape(x.id)}" class="room-more" aria-haspopup="menu" aria-expanded="false" aria-label="管理对话 ${escape(x.title)}" title="管理对话">${icon('more',16)}</button></div>`).join('')||
      '<div class="secondary">'+(q?'没有匹配的对话':archived?'还没有归档。点对话旁的 ··· 即可归档。':'还没有对话')+'</div>';
  }
  function view(c,changed){
    if(changed)archived=!!c.archived;
    document.body.classList.toggle('archived',!!c.archived);
    $('#archivedNote').hidden=!c.archived;
    $('#workspace').hidden=!!c.archived;
    render();
    if(changed)list.querySelector('.active')?.scrollIntoView({block:'nearest'});
  }
  function ask(cmd,key){
    const item=data.list.find(x=>x.id===key);
    if(!item)throw Error('对话已不存在');
    editId=key;
    if(cmd==='remove'){
      open('删除这条对话？',`<div class="sheet room-title">${escape(item.title)}</div>
        <p>将永久删除这条对话的本地消息和草稿，无法撤销。项目文件会保留，官方客户端可能仍有自己的记录。</p>`,foot('confirm','删除','danger'));
      $('#modal [data-act=dismiss]').focus();
    }else{
      open('重命名对话','<label for="roomTitle" class="secondary">对话名称，最多 60 个字</label><input id="roomTitle" autocomplete="off">',
        foot('saveTitle','保存'));
      const input=$('#roomTitle');
      input.value=item.title;input.select();
      input.onkeydown=e=>{
        if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('#modal [data-act=saveTitle]').click()}
      };
    }
  }
  async function act(cmd,key){
    if(cmd==='archives'||cmd==='recent'){
      reset(cmd==='archives');render();
      if(!archived&&data.chat.archived)await call('space',{group:mode==='group'});
      return;
    }
    if(cmd==='rename'||cmd==='remove')return ask(cmd,key);
    if(cmd==='saveTitle'){
      await call('rename',{id:editId,title:$('#roomTitle').value});
      modal.close();reset(archived);toast('已重命名');return;
    }
    if(cmd==='confirm'){
      await call('remove',{id:editId});modal.close();toast('已删除本机对话');return;
    }
    await call(cmd,{id:key||id});
    reset();toast(cmd==='archive'?'已移到「归档」，随时可以恢复':'对话已恢复');
  }
  return {init,act,render,view,reset};
})();
