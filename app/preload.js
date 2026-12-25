const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('duo',{
  call:async(cmd,params)=>{const r=await ipcRenderer.invoke('duo',cmd,params);if(r.error)throw Error(r.error);return r.value},
  onAppend:cb=>ipcRenderer.on('append',(_,s)=>cb(s)),
  onChange:cb=>ipcRenderer.on('change',(_,s)=>cb(s)),
  onProblem:cb=>ipcRenderer.on('problem',(_,s)=>cb(s))
});
