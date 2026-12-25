'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {status}=require('../app/rpc');

const exe='C:\\Tools\\agy.exe';
const privateText='duo-probe@example.invalid';
const signedIn='Signed in with Google OAuth';

// Supply every process boundary, even on retries. No local CLI or login is used.
async function probe({found=true,versionError,loginError,login=signedIn,stderr=false}={}){
  const calls=[];
  const result=await status('gem','',{
    find:()=>found?exe:'',
    pause:async()=>{},
    execute:async(file,args)=>{
      const command=args.join(' ');
      calls.push({file,command});
      const version=command==='--version';
      const error=version?versionError:loginError;
      if(error)throw Object.assign(new Error(privateText),{stderr:privateText},error);
      if(version)return {stdout:'1.6.4\n',stderr:privateText};
      const output=login+'\r\n'+privateText;
      return stderr?{stdout:'',stderr:output}:{stdout:output,stderr:''};
    }
  });
  assert.equal(calls.some(c=>c.command==='login --status'),found);
  if(!found)assert.equal(calls.length,0);
  assert.doesNotMatch(JSON.stringify(result),/duo-probe|example\.invalid/);
  assert.equal(result.file,found?exe:'');
  if(found)assert.doesNotMatch(result.label,/未找到/);
  return result;
}

for(const [name,versionError] of [
  ['exit code 1',{code:1}],
  ['timeout',{killed:true,signal:'SIGTERM'}],
  ['spawn ENOENT',{code:'ENOENT'}]
]){
  test('Gemini login stays valid when --version fails with '+name,async()=>{
    const result=await probe({versionError});
    assert.equal(result.ok,true);
    assert.equal(result.label,'已登录');
  });
}

test('Gemini recognizes a colored, spaced login status on stderr',async()=>{
  const result=await probe({stderr:true,login:'\x1b[32mSigned in with Google\x1b[0m  \tOAuth\r\n'});
  assert.equal(result.ok,true);
});

for(const negative of ['Not signed in','Not logged in']){
  test('Gemini rejects a successful process reporting '+negative,async()=>{
    const result=await probe({login:negative+'. Please authenticate with Google OAuth.'});
    assert.equal(result.ok,false);
    assert.notEqual(result.label,'已登录');
  });
}

test('Login spawn ENOENT is not a missing CLI if the executable remains present',async()=>{
  const result=await probe({loginError:{code:'ENOENT'}});
  assert.equal(result.ok,false);
});

test('A genuinely missing agy.exe has no path and launches no command',async()=>{
  const result=await probe({found:false});
  assert.equal(result.ok,false);
  assert.match(result.label,/未找到 agy\.exe/);
});
