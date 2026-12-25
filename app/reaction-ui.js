'use strict';

const Reactions=(()=>{
  const palette=ChatTools.emoji;
  let popup,source;
  function hide(focus=false){
    if(!popup||popup.hidden)return;
    popup.hidden=true;
    source?.setAttribute('aria-expanded','false');
    if(focus&&source?.isConnected)source.focus({preventScroll:true});
    source=null;
  }
  function submit(button,value){
    const row=button.closest('.row');
    if(!row||!row.isConnected)return;
    call('react',{chatId:id,messageId:row.dataset.message,emoji:value}).catch(e=>toast(e.message));
  }
  function show(button){
    const closing=source===button;
    hide();
    if(closing)return;
    source=button;button.setAttribute('aria-expanded','true');
    const me=button.closest('.row').dataset.mine;
    popup.replaceChildren(...Object.entries(palette).map(([value,label])=>{
      const option=document.createElement('button');
      option.textContent=value;
      option.title=(me===value?'取消':'')+label;
      option.setAttribute('aria-label',option.title);
      option.setAttribute('aria-pressed',String(me===value));
      option.onclick=()=>{hide(true);submit(button,value)};
      return option;
    }));
    popup.hidden=false;
    const b=button.getBoundingClientRect(),{offsetHeight:h,offsetWidth:w}=popup;
    popup.style.left=Math.min(innerWidth-w-12,Math.max(12,b.left+b.width/2-w/2))+'px';
    popup.style.top=(b.top>=h+56?b.top-h-5:b.bottom+5)+'px';
    popup.querySelector('[aria-pressed=true],button')?.focus({preventScroll:true});
  }
  function init(){
    popup=$('#reactions');
    window.addEventListener('resize',()=>hide());
    sc.addEventListener('scroll',()=>hide(),{passive:true});
    document.addEventListener('pointerdown',e=>{
      if(!e.target.closest('#reactions,.more-reactions'))hide();
    });
    document.addEventListener('focusin',e=>{
      if(!e.target.closest('#reactions,.more-reactions'))hide();
    });
    popup.addEventListener('keydown',e=>{
      if(e.key==='Escape'){hide(true);e.preventDefault()}
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        const all=Array.from(popup.children);
        const n=(all.indexOf(e.target)+(e.key==='ArrowRight'?1:-1)+all.length)%all.length;
        e.preventDefault();all[n].focus();
      }
    });
    sc.addEventListener('click',e=>{
      const button=e.target.closest('button');
      if(button?.classList.contains('more-reactions'))show(button);
      else if(button?.dataset.emoji)submit(button,button.dataset.emoji);
    });
  }
  function buttons(m){
    if(data.chat.archived||m.who==='me'||!m.id)return '';
    return `<button class="react-action like" data-emoji="👍" aria-label="点赞" title="点赞">${icon('like',15)}</button>
      <button class="react-action more-reactions" aria-label="添加表情" aria-expanded="false" aria-controls="reactions" title="添加表情">${icon('smile',16)}</button>`;
  }
  function sync(el,m){
    if(m.who==='sys')return;
    const key=JSON.stringify(m.reactions||{});
    if(el.reactionKey===key)return;
    el.reactionKey=key;
    const mine=m.reactions?.me;
    el.dataset.mine=mine||'';
    const like=el.querySelector('.like');
    if(like){
      like.setAttribute('aria-pressed',String(mine==='👍'));
      like.title=mine==='👍'?'取消点赞':'点赞';
      like.setAttribute('aria-label',like.title);
    }
    const chips=el.querySelector('.chips');
    chips.replaceChildren();
    const values=new Map();
    for(const person of ['me','gpt','gem']){
      const value=m.reactions?.[person];
      if(person===m.who||!Object.hasOwn(palette,value))continue;
      if(!values.has(value))values.set(value,[]);
      values.get(value).push(person==='me'?'你':roles[person]);
    }
    for(const [value,people] of values){
      const interactive=!data.chat.archived&&m.who!=='me';
      const chip=document.createElement(interactive?'button':'span');
      chip.className='reaction-chip';
      if(interactive){
        chip.dataset.emoji=value;
        chip.setAttribute('aria-pressed',String(mine===value));
      }
      const glyph=document.createElement('span');
      glyph.textContent=value;
      const names=people.join('、');
      chip.append(glyph,names);
      chip.title=names+' · '+palette[value]+(interactive?(mine===value?'，点击取消':'，点击回应'):'');
      chip.setAttribute('aria-label',chip.title);
      chips.append(chip);
    }
  }
  return {init,buttons,sync,hide};
})();
