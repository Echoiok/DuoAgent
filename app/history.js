'use strict';
const {randomUUID}=require('node:crypto');
const group=c=>c.mode==='group';
function fresh(folder='',social=false){
  return {id:randomUUID(),folder:social?'':folder,title:social?'新群聊':'新对话',updated:Date.now(),
    messages:[],models:{},mode:social?'group':'duo',state:'',usage:{},activity:{},files:[]};
}
function front(db,c){
  db.chats=[c,...db.chats.filter(x=>x!==c)];
  db.current=c.id;
}
function startRoom(db,current,social,keep=[]){
  const folder=social||current.archived||group(current)?'':current.folder;
  // Reuse only a blank, unnamed tab without a draft in the same workspace.
  const blank=db.chats.find(x=>!x.archived&&!x.renamed&&!x.messages.length&&
    group(x)===social&&x.folder===folder&&!keep.includes(x.id));
  front(db,blank||fresh(folder,social));
}
function target(db,id){
  const c=db.chats.find(x=>x.id===id);
  if(!c)throw Error('这条对话已不存在');
  return c;
}
function titleOf(value){
  if(typeof value!=='string')throw Error('请输入对话名称');
  const title=value.replace(/\s+/gu,' ').trim();
  if(!title||/[\x00-\x1f\x7f]/u.test(title))throw Error('请输入对话名称');
  if([...title].length>60)throw Error('名称最多 60 个字');
  return title;
}
function firstTitle(c,text){
  if(!c.messages.length&&!c.renamed)c.title=[...text.replace(/\s+/gu,' ').trim()].slice(0,36).join('');
}
// Keep archived rooms in the same local database. Nothing in this module
// touches a project path, attachment, or provider-side history.
function manage(db,cmd,p,running){
  const c=target(db,p.id);
  if(cmd==='rename'){
    c.title=titleOf(p.title);c.renamed=true;return c;
  }
  if(c.id===running)throw Error('请先停止这条对话中的任务');
  if(cmd==='restore'){
    if(!c.archived)throw Error('这条对话未归档');
    delete c.archived;front(db,c);return c;
  }
  if(cmd==='archive'){
    if(c.archived)throw Error('这条对话已归档');
    c.archived=Date.now();
  }else if(cmd==='remove'){
    db.chats=db.chats.filter(x=>x!==c);
  }else throw Error('不支持的对话操作');
  if(db.current===c.id){
    const next=db.chats.find(x=>!x.archived&&group(x)===group(c));
    if(next)db.current=next.id;
    else front(db,fresh('',group(c)));
  }
  return c;
}
module.exports={fresh,front,startRoom,target,firstTitle,manage};
