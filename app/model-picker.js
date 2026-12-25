'use strict';

const EffortPicker=(()=>{
  const labels={
    none:['关闭','不额外推理，适合很简单的输入。'],
    minimal:['极低','尽快作答，适合直接的问答。'],
    low:['低','回应较快，适合闲聊或小改动。'],
    medium:['中','兼顾速度和推理深度，适合日常任务。'],
    high:['高','多花些时间推理，适合排查问题和比较方案。'],
    xhigh:['特高','深入推敲复杂问题，通常需要更长时间。'],
    max:['最高','用于特别棘手的问题，可能消耗更多额度。'],
    ultra:['超强','最高强度，可自动分派子任务，用时和额度可能增加。'],
    persistent:['持续','适合长时间工作。DuoAgent 单次请求仍有 45 分钟上限。']
  };
  const name=v=>labels[v]?.[0]||v;
  let edits,model;
  const markup=`<div class="effort">
    <div class="line"><label for="effort">思考强度</label><output id="intensity" for="effort"></output><span class="grow"></span>
    <button type="button" id="autoEffort">恢复默认</button></div>
    <div id="effortTrack">
      <input type="range" id="effort" min="0" step="1" aria-describedby="effortHint">
      <div id="steps"></div>
    </div>
    <p id="effortHint" aria-live="polite"></p></div>`;
  function update(){
    const list=data.models.gpt,pick=$('#pick-gpt');
    if(!pick||!modal.open)return;
    const selected=pick.value;
    model=selected?list.find(m=>m.id===selected):list.find(m=>m.default);
    const levels=model?.efforts||[],range=$('#effort');
    const chosen=selected?(edits[model?.id]??data.settings.gptEfforts?.[model?.id]):'';
    const pinned=!!chosen&&levels.includes(chosen);
    const index=Math.max(0,levels.indexOf(pinned?chosen:model?.defaultEffort));
    const text=$('#effortHint');
    $('#effortTrack').hidden=levels.length<2;
    $('#autoEffort').disabled=!pinned;
    $('#autoEffort').hidden=levels.length<2;
    $('#intensity').textContent=pinned?name(chosen):'跟随 Codex';
    if(levels.length<2){
      text.textContent=levels.length?'这个模型只有「'+name(levels[0])+'」一档。':
        data.links.gpt?.checking||data.links.gpt?.loading?'正在读取可用的思考强度…':
        !selected&&list.length?'选择具体的 GPT 模型后可调整思考强度。':'客户端没有提供可调档位，将沿用 Codex 设置。';
      return;
    }
    const max=levels.length-1;
    range.max=max;range.value=index;
    range.style.setProperty('--progress',(100*index/max)+'%');
    range.setAttribute('aria-valuetext',pinned?name(chosen):'跟随 Codex，建议档位 '+name(levels[index]));
    const steps=$('#steps');
    if(steps.key!==levels.join('|')){
      steps.key=levels.join('|');
      steps.replaceChildren(...levels.map((value,i)=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=name(value);b.title=labels[value]?.[1]||value;
        b.onclick=()=>set(i);
        return b;
      }));
    }
    for(const [i,b] of Array.from(steps.children).entries()){
      b.classList.toggle('current',i===index);
      b.setAttribute('aria-pressed',String(i===index&&pinned));
    }
    text.textContent=pinned?(labels[chosen]?.[1]||'将使用所选强度。'):
      (selected?'':('调整后将选用 '+model.name+'。'))+(model.defaultEffort?'模型建议「'+name(model.defaultEffort)+'」，当前沿用 Codex 设置。':'当前沿用 Codex 设置。');
  }
  function set(i){
    if(!model)return;
    const id=model.id;
    $('#pick-gpt').value=id;
    edits[id]=model.efforts[i]||'';
    update();
  }
  function init(){
    edits={};
    $('#pick-gpt').onchange=update;
    $('#effort').oninput=e=>set(Number(e.target.value));
    $('#autoEffort').onclick=()=>set(-1);
  }
  function summary(settings){
    const id=settings.gptModel,v=settings.gptEfforts?.[id];
    const supported=data.models.gpt.find(m=>m.id===id)?.efforts;
    return id&&v&&supported?.includes(v)?' · '+name(v):'';
  }
  function actual(c,who){
    if(who!=='gpt')return '';
    if(c.effortFallback)return ' · 已回退到 Codex 默认强度';
    return c.gptEffort?' · '+name(c.gptEffort):'';
  }
  return {markup,init,update,summary,actual,changes:()=>({...edits})};
})();
