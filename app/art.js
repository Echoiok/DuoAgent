'use strict';
const paths={
  globe:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM2.5 12h19M12 2.5q-8 9.5 0 19 8-9.5 0-19Z',
  off:'M4 4l16 16M8 5a8 8 0 0 1 11 11M5 8a8 8 0 0 0 11 11',
  more:'M5 12h.1m6.9 0h.1m6.9 0h.1M4.4 12a.6.6 0 1 0 1.2 0 .6.6 0 0 0-1.2 0m7 0a.6.6 0 1 0 1.2 0 .6.6 0 0 0-1.2 0m7 0a.6.6 0 1 0 1.2 0 .6.6 0 0 0-1.2 0',
  archive:'M3 4h18v5H3zM5 9v11h14V9m-9 4h4',
  restore:'M3 4h18v5H3zM5 9v11h14V9m-7 8v-5m-2 2 2-2 2 2',
  like:'M7 10H3v11h4Zm0 0 4-5c.5-.7.8-2 .8-3 2.9 0 3.5 2.3 3 4.5L14 9h5a2 2 0 0 1 2 2.4l-1.5 7.8a2.3 2.3 0 0 1-2.3 1.8H7',
  smile:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0 M8.5 10h.1m6.8 0h.1M8.5 14.5q3.5 4 7 0',
  plus:'M12 5v14M5 12h14',down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',up:'M12 20V4m-7 7 7-7 7 7',close:'m6 6 12 12M6 18 18 6',
  panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM9 4v16',
  chat:'M21 12a9 8 0 0 1-9 8 9 8 0 0 1-4-.8L3 21l1.3-4.8A9 8 0 1 1 21 12Z',
  settings:'M14.7 3.7 14 2h-4l-.7 1.7-2.1 1.2L5.3 5 3.2 8.5l1.2 1.7v3.6l-1.2 1.7L5.3 19l1.9-.1 2.1 1.2L10 22h4l.7-1.9 2.1-1.2 1.9.1 2.1-3.5-1.2-1.7v-3.6l1.2-1.7L18.7 5l-1.9-.1Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  folder:'M3 7V5q0-1.5 1.5-1.5h5L12 6h7q2 0 2 2v10q0 2-2 2H5q-2 0-2-2Zm0 2h18',
  pair:'M15 20v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12 6.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Zm4-3a3.5 3.5 0 0 1 0 6.5m1 3q5 1 5 6v1',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm-2 14 5-5 4 4 4-5 5 5M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  bin:'M3 6h18M9 6V3h6v3m-10 0 1.5 15h11L19 6m-9 4v7m4-7v7',
  check:'M4 12l5 5L20 6',stop:'M6 6h12v12H6Z',star:'M10 3q.5 8.5 9 9-8.5.5-9 9-.5-8.5-9-9 8.5-.5 9-9Zm9-2v6m-3-3h6',
  code:'m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  eye:'M1 12Q12-5 23 12 12 29 1 12ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  retry:'M3 10a9 9 0 1 1 2 8M3 4v6h6',tune:'M3 7h6m4 0h8M3 17h11m4 0h3M13 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  copy:'M9 8h10q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2V9q0-1 1-1Zm6-3q0-2-2-2H5Q3 3 3 5v8q0 2 2 2',
  edit:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Zm10-10 4 4',
  pulse:'M2 12h5l3-8 4 16 3-8h5',info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
  pop:'M14 3h7v7m0-7L11 13M9 5H5q-2 0-2 2v12q0 2 2 2h12q2 0 2-2v-4'
};
function icon(n,z=18){return `<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[n]}"/></svg>`}
function logo(){return `<svg width="32" height="32" viewBox="0 0 36 36"><rect x="0" y="0" width="36" height="36" rx="11" fill="#116c53"/><path fill="#c3fa9e" d="M14 19Q14 13 20 13h5q6 0 6 6v3q0 3-2 4l1 4-6-2h-4q-6 0-6-6Z"/><path fill="#fff" stroke="#116c53" stroke-width="1.7" d="M5 13q0-7 7-7h6q7 0 7 7v4q0 7-7 7h-5l-7 3 1-5q-2-2-2-5Z"/><path stroke="#116c53" stroke-width="2.5" stroke-linecap="round" d="M12 13v3m6-3v3"/></svg>`}
const faces={
me:`<g stroke="#4b372d" stroke-width="2.35" stroke-linejoin="round" stroke-linecap="round">
<path fill="#ffb454" d="M15 95q2-24 32-24t34 24"/><path fill="#f7a340" d="M40 86Q20 86 21 74q1-6 16-6h26q15 1 11 10-2 6-19 8Z"/>
<path fill="#ffddba" d="M17 44Q14 18 47 18t32 26v4q10-4 8 7-1 8-10 7-5 17-29 17T19 62q-11 1-10-10 1-6 8-4Z"/>
<path fill="#433936" d="M18 51Q7 39 14 25q4-8 12-8Q35 3 53 10q15-6 19 5 16 1 10 28l-5 8-3-14q-11-1-17-12-9 14-27 11l3-5q-6 6-12 7Z"/>
<path stroke="#715444" stroke-width="3" fill="none" d="M25 25q7-8 15-9m20 1 4 3"/>
<path d="M34 49v5m28-5v5" stroke-width="4.3"/><path d="M45 64q4 3 8 0" fill="none"/>
<path fill="none" stroke="#4c4339" d="M45 51a11 10.5 0 1 1-22 0 11 10.5 0 1 1 22 0Zm28 0a11 10.5 0 1 1-22 0 11 10.5 0 1 1 22 0Zm-28-1h6m-28 0-5-2m55 2 4-2"/>
<path stroke="#f39279" stroke-width="3" d="M25 63h5m36 0h5"/><path stroke="#fff1cf" d="M42 86v6m12-6v6"/></g>`};
function avatar(w,photo=''){
  if(w==='gpt'||w==='gem')return `<span class="av ${w}" title="右键 @${w==='gpt'?'GPT':'Gemini'}"><img draggable="false" src="${w==='gpt'?'gpt':'gemini'}.png" alt=""></span>`;
  return `<span class="av ${w}">${w==='me'&&photo?`<img src="${photo}" alt="">`:`<svg viewBox="0 0 96 94" aria-hidden="true">${faces[w]}</svg>`}</span>`;
}
function portrait(photo){
  return `<div class="portrait">
  <svg class="flourish" viewBox="0 0 420 154" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path stroke="#98cbb3" stroke-width="1.6" stroke-dasharray="3 6" d="M22 107C-7 49 89 35 62 67c-14 18-18-13 13-26M341 125c79 6 34-59 20-30-13 25 42 12 46-24"/>
    <g fill="#faca56" stroke="#da9d31" stroke-width="1"><path d="M31 26q2 11 12 13-10 1-12 13-1-12-11-13 10-2 11-13Z"/><path d="M368 39q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9Z"/></g>
    <circle cx="55" cy="123" r="3" fill="#8cd2af"/><circle cx="390" cy="65" r="3.6" fill="#bcaaee"/>
    <g class="float" stroke="#559d80" stroke-width="1.6"><path fill="#e2f7ed" d="M87 17q-2-9 8-11l26-4q10-1 11 8l2 9q1 9-7 10l-9 1-5 9-5-7-10 2q-9 1-10-8Z"/><path d="m102 15-4 5 5 3m5 1 4-12m5 1 5 4-3 5" stroke="#187457" stroke-width="2.4"/></g>
    <g class="float2"><path fill="#eee8ff" stroke="#9882cc" stroke-width="1.5" d="M283 11q1-9 11-8l25 4q10 1 8 10l-1 8q-2 10-12 8l-8-1-7 7-3-9-7-1q-9-1-7-11Z"/>
    <path d="M299 8q1 9 9 10-8 1-10 9 0-8-8-10 8 0 9-9Zm14 5q1 4 5 6-5 0-6 4 0-4-4-5 4 0 5-5Z" fill="#8464c7"/></g>
    <path d="m190 19-4-7m14 4V6m10 11 4-7" stroke="#efa640" stroke-width="3"/>
  </svg>
  <div class="p-group">${avatar('gpt')}${avatar('me',photo)}${avatar('gem')}</div></div>`;
}
