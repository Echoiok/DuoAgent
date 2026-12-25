const fs=require('node:fs'),path=require('node:path'),res=require('resedit');
const root=path.resolve(__dirname,'..');
const out=process.argv.includes('--stage') ? path.join(root,'.qa','release','DuoAgent') : path.join(root,'dist','DuoAgent');
const runtime=path.dirname(require('electron'));
const appDir=path.join(out,'resources','app');
fs.mkdirSync(appDir,{recursive:true});
fs.cpSync(runtime,out,{recursive:true,filter:f=>!['electron.exe','default_app.asar'].includes(path.basename(f))});
const exe=res.NtExecutable.from(fs.readFileSync(path.join(runtime,'electron.exe')),{ignoreCert:true});
const resources=res.NtExecutableResource.from(exe);
const png=fs.readFileSync(path.join(root,'tools','logo.png'));
const ico=Buffer.alloc(22+png.length);
ico.writeUInt16LE(1,2);ico.writeUInt16LE(1,4);ico.writeUInt16LE(1,10);ico.writeUInt16LE(32,12);
ico.writeUInt32LE(png.length,14);ico.writeUInt32LE(22,18);png.copy(ico,22);
const icon=res.Data.IconFile.from(ico);
const icons=res.Resource.IconGroupEntry.fromEntries(resources.entries);
for(const g of icons)res.Resource.IconGroupEntry.replaceIconsForResource(resources.entries,g.id,g.lang,icon.icons.map(i=>i.data));
const meta=require('../package.json');
for(const vi of res.Resource.VersionInfo.fromEntries(resources.entries)){
  // Keep Windows' numeric version fields in sync with the displayed text.
  vi.setFileVersion(meta.version);
  vi.setProductVersion(meta.version);
  for(const lang of vi.getAllLanguagesForStringValues()){
    vi.setStringValues(lang,{FileDescription:'DuoAgent',ProductName:'DuoAgent',OriginalFilename:'DuoAgent.exe',InternalName:'DuoAgent',CompanyName:'DuoAgent',ProductVersion:meta.version,FileVersion:meta.version});
  }
  vi.outputToResourceEntries(resources.entries);
}
resources.outputResource(exe);
fs.writeFileSync(path.join(out,'DuoAgent.exe'),Buffer.from(exe.generate()));
fs.writeFileSync(path.join(out,'DuoAgent.ico'),ico);
fs.cpSync(path.join(root,'app'),path.join(appDir,'app'),{recursive:true,filter:f=>path.basename(f)!=='dragon.png'});
fs.writeFileSync(path.join(appDir,'package.json'),JSON.stringify({name:meta.name,productName:meta.productName,version:meta.version,main:meta.main}));
if(fs.existsSync(path.join(root,'README.md')))fs.copyFileSync(path.join(root,'README.md'),path.join(out,'使用说明.md'));
if(fs.existsSync(path.join(root,'CHANGELOG.md')))fs.copyFileSync(path.join(root,'CHANGELOG.md'),path.join(out,'CHANGELOG.md'));
console.log('Packaged',out);
