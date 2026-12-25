'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {fresh,startRoom,front,target,firstTitle,manage}=require('../app/history');
const {DeskStore,StreamBatch}=require('../app/store');
const rooms=(...chats)=>({current:chats[0].id,chats,settings:{name:'本地用户',photo:'data:image/png;base64,AA=='}});
function tmp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'DuoAgent-store-'));
  t.after(()=>{
    assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));
    assert.match(path.basename(dir),/^DuoAgent-store-[\w-]+$/);
    fs.rmSync(dir,{recursive:true,force:true});
  });
  return path.join(dir,'desk.json');
}
test('A custom title is validated and preserved even before the first message',()=>{
  for(const group of [false,true]){
    const c=fresh('',group),db=rooms(c);
    for(const title of [null,' ','',123,'大'.repeat(61),'a\0b'])assert.throws(()=>manage(db,'rename',{id:c.id,title}));
    const title='🎈'.repeat(60);
    manage(db,'rename',{id:c.id,title:' '+title+'  '});
    firstTitle(c,'original');
    assert.equal(c.title,title);
    startRoom(db,c,group);
    assert.notEqual(db.current,c.id);
    assert.equal(target(db,c.id),c);
    assert.throws(()=>manage(db,'remove',{id:'missing'}));
    assert.throws(()=>manage(db,'rename',{id:'missing',title:'change'}));
  }
});
test('Blank tabs with drafts, archives and renamed tabs are never reused or discarded',()=>{
  const draft=fresh('a'),named=fresh('a'),old=fresh('a'),other=fresh('b');
  const db=rooms(draft,named,old,other);
  manage(db,'rename',{id:named.id,title:'一份\n  草稿'});
  manage(db,'archive',{id:old.id});
  startRoom(db,draft,false,[draft.id]);
  assert.equal(db.chats.length,5);
  assert.equal(db.chats[0].folder,'a');
  assert.equal(named.title,'一份 草稿');
  const newId=db.current;
  startRoom(db,draft,false,[draft.id]);assert.equal(db.current,newId);
  front(db,draft);assert.equal(db.chats.length,5);
  manage(db,'restore',{id:old.id});assert.equal(db.current,old.id);assert.equal(old.archived,undefined);
});
test('Deleting or archiving the last room keeps the same space and leaves other rooms intact',()=>{
  for(const group of [true,false])for(const cmd of ['archive','remove']){
    const c=fresh('workspace',group),other=fresh('',!group);
    const db=rooms(c,other);other.messages=[{text:'retained'}];
    const initial=JSON.stringify(db);
    assert.throws(()=>manage(db,cmd,{id:c.id},c.id));
    assert.equal(JSON.stringify(db),initial);
    manage(db,cmd,{id:c.id});
    const next=target(db,db.current);
    assert.equal(next.mode,c.mode);assert.notEqual(c.id,next.id);assert.equal(next.folder,'');
    assert.equal(other.messages[0].text,'retained');
    if(cmd==='archive'){
      assert.ok(c.archived);manage(db,'remove',{id:c.id});assert.equal(db.current,next.id);
    }
    assert.equal(db.chats.length,2);
  }
});
test('Renaming a non-current archived room invalidates the correct cached entry',async t=>{
  const file=tmp(t),c=fresh(),d=fresh('',true),db=rooms(c,d),errors=[];
  const store=new DeskStore(file,db,e=>errors.push(e));
  store.mark(c,d);await store.flush();
  for(const cmd of ['archive','rename']){
    const touched=manage(db,cmd,{id:d.id,title:'上周的灵感'});
    store.mark(touched);await store.flush();
    assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),db);
  }
  assert.equal(store.close(),true);assert.deepEqual(errors,[]);
});
test('Closing during an async save cannot replace the newer state or resurrect deleted chats',async t=>{
  const file=tmp(t),c=fresh(),d=fresh(),db=rooms(c,d),errors=[];
  c.messages=[{text:'x'.repeat(300000)}];
  const store=new DeskStore(file,db,e=>errors.push(e));
  store.mark(c,d);const first=store.flush();
  manage(db,'remove',{id:c.id});d.messages.push({text:'final'});store.mark(d);store.flush();
  assert.equal(store.close(),true);await first;
  assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')),db);
  assert.equal(fs.existsSync(file+'.saving'),false);assert.deepEqual(errors,[]);
});
test('Streaming packets coalesce multiple participants and use UTF-16 offsets',()=>{
  const b=new StreamBatch(),a={id:'one',text:'🍑一'};
  b.add(a,'一');b.add({id:'two',text:'乙'},'乙');a.text+='二';b.add(a,'二');
  assert.deepEqual(b.take(),[{id:'one',at:2,text:'一二'},{id:'two',at:0,text:'乙'}]);
  assert.deepEqual(b.take(),[]);
});
