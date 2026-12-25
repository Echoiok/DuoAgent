'use strict';
// Only these two commands can be copied from a connection prompt. Neither
// command is executed by the app. Preserve spaces and quotes in Windows paths.
const CliSetup=(()=>{
  const installer="Invoke-RestMethod -Uri 'https://antigravity.google/cli/install.ps1' | Invoke-Expression";
  const login=file=>"& '"+file.replaceAll("'","''")+"' login";
  const missing=link=>link.ok===false&&!link.file&&link.label?.includes('未找到');
  function command(link,type){
    if(type==='copyInstall'&&missing(link))return installer;
    if(type==='copyLogin'&&link.ok===false&&/登录/.test(link.label)&&link.file&&
        !/[\r\n]/.test(link.file)&&/(?:^|[\\/])agy\.exe$/i.test(link.file))return login(link.file);
    throw Error('连接状态已改变，请重新检测。');
  }
  return {installer,login,missing,command};
})();
if(typeof module==='object')module.exports=CliSetup;
