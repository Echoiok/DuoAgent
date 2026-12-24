'use strict';
const {status,catalog}=require('./rpc');
const members=['gpt','gem'];

// Detection is independent per member. A slow login or catalog should never
// hold up the other member, or a conversation which only needs the executable.
class Connections {
  constructor(pathFor,notify,{check=status,read=catalog,now=Date.now}={}){
    this.pathFor=pathFor;this.notify=notify;this.check=check;this.read=read;this.now=now;
    this.links={gpt:{checking:true},gem:{checking:true}};
    this.models={gpt:[],gem:[]};
    this.pending={};this.checked={};
  }
  refresh(){
    return Promise.all(members.map(w=>this.probe(w)));
  }
  retryFailed(){
    for(const who of members){
      if(this.links[who].ok===false && !this.pending[who] && this.now()-this.checked[who]>=5000)this.probe(who);
    }
  }
  // Tasks keep the executable selected when they started. A late result for
  // a previous custom path must not replace the user's new selection.
  forTask(who,override){
    if(override!==this.pathFor(who))return this.check(who,override);
    return this.probe(who,false);
  }
  probe(who,refreshModels=true){
    const override=this.pathFor(who);
    const pending=this.pending[who];
    if(pending && pending.path===override){
      if(refreshModels)pending.refresh=true;
      return pending.auth;
    }
    const old=this.links[who];
    const entry={path:override,refresh:refreshModels};
    this.pending[who]=entry;
    entry.auth=Promise.resolve().then(()=>this.check(who,override))
      .catch(()=>({ok:false,label:'客户端检测失败'}));
    if(refreshModels||!old.ok){
      this.links[who]={checking:true};
      this.notify();
    }
    const current=()=>this.pending[who]===entry && this.pathFor(who)===override;
    entry.auth.then(async link=>{
      if(!current())return;
      const changed=old.file!==link.file || old.version!==link.version;
      if(!link.ok || changed)this.models[who]=[];
      const loading=link.ok && (entry.refresh||changed||!this.models[who].length);
      this.links[who]={...link,loading};
      this.checked[who]=this.now();
      this.notify();
      if(!loading)return;
      let rows=[];
      try{rows=await this.read(who,link)}catch{}
      if(!current())return;
      if(rows.length)this.models[who]=rows;
      this.links[who]={...link,loading:false,catalogError:!rows.length};
      this.notify();
    }).finally(()=>{if(this.pending[who]===entry)delete this.pending[who]});
    return entry.auth;
  }
}
module.exports={Connections};
