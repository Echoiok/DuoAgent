'use strict';
const fs=require('node:fs');

// Keep desk.json readable by 0.3.0. Cache the serialized inactive rooms, and
// combine bursts of writes. There is never more than one async writer.
class DeskStore{
  constructor(file,db,problem){
    this.file=file;this.db=db;this.problem=problem;
    this.cache=new WeakMap();
    this.pending=null;this.closed=false;this.dirty=false;
  }
  mark(...rooms){
    for(const room of rooms)if(room)this.cache.delete(room);
    this.dirty=true;
  }
  schedule(ms){
    if(this.closed)return;
    const due=Date.now()+ms;
    if(this.timer&&this.due<=due)return;
    clearTimeout(this.timer);
    this.due=due;
    this.timer=setTimeout(()=>this.flush(),ms);
  }
  serialize(){
    const {settings,chats,current}=this.db;
    const rows=chats.map(c=>{
      if(!this.cache.has(c))this.cache.set(c,JSON.stringify(c));
      return this.cache.get(c);
    });
    return '{"settings":'+JSON.stringify(settings)+',"current":'+JSON.stringify(current)+',"chats":['+rows.join(',')+']}';
  }
  flush(){
    clearTimeout(this.timer);this.timer=null;
    if(this.closed||!this.dirty)return this.pending;
    if(this.pending){this.again=true;return this.pending}
    this.dirty=false;
    const temp=this.file+'.saving';
    this.pending=(async()=>{
      try{
        await fs.promises.writeFile(temp,this.serialize(),'utf8');
        // No await between checking the close barrier and the atomic rename.
        if(!this.closed)fs.renameSync(temp,this.file);
        else await fs.promises.unlink(temp).catch(()=>{});
      }catch(e){
        this.dirty=true;this.problem(e);
      }finally{
        this.pending=null;
        if(this.again&&!this.closed){this.again=false;this.schedule(0)}
      }
    })();
    return this.pending;
  }
  close(){
    clearTimeout(this.timer);this.closed=true;
    try{
      fs.writeFileSync(this.file+'.tmp',this.serialize(),'utf8');
      fs.renameSync(this.file+'.tmp',this.file);
    }catch(e){this.closed=false;this.problem(e);return false}
    return true;
  }
}

// One packet per streaming message, keyed by message ID and text offset.
// A complete state update always supersedes the buffered patches.
class StreamBatch{
  constructor(){this.items=new Map()}
  add(row,delta){
    const item=this.items.get(row.id);
    if(item)item.text+=delta;
    else this.items.set(row.id,{id:row.id,at:row.text.length-delta.length,text:delta});
  }
  take(){
    const updates=[...this.items.values()];
    this.items.clear();
    return updates;
  }
}
module.exports={DeskStore,StreamBatch};
