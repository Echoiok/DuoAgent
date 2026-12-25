@echo off
setlocal EnableExtensions DisableDelayedExpansion
rem Run the current checkout. No Node.js, npm, admin rights or policy changes.
set "DUO_SOURCE=%~dp0."
set "ELECTRON_RUN_AS_NODE="
set "NODE_OPTIONS="
set "ELECTRON_NO_ASAR="
set "DUO_PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%DUO_PS%" goto failed
for /f "tokens=2 delims=:" %%C in ('chcp') do set "DUO_CP=%%C"
chcp 65001 >nul
echo 正在启动 DuoAgent ...
"%DUO_PS%" -NoLogo -NoProfile -NonInteractive -Command ^
  "$ErrorActionPreference='Stop'; $ProgressPreference='SilentlyContinue';" ^
  "$root=[IO.Path]::GetFullPath($env:DUO_SOURCE); $v='45.1.0';" ^
  "$hash='55eaba17abff7b5bba6c3bbc85068967379024fe742fe9c7fdba9118922ccbe2';" ^
  "$binHash='c579acaab64b1c456bda1693cdf1a2ec7e4de7738b0e2d1b6349d60e8087143c';" ^
  "$entryHash='eac55d6cfcf4eab7e31a45356567f549ef7eb669e3699226b48a8492ad34f510';" ^
  "function Get-DuoHash($file) {" ^
  "  $inputStream=[IO.File]::OpenRead($file); $sha=[Security.Cryptography.SHA256]::Create();" ^
  "  try{return [BitConverter]::ToString($sha.ComputeHash($inputStream)).Replace('-','')} finally {$inputStream.Dispose(); $sha.Dispose()}" ^
  "};" ^
  "function Test-Runtime($dir) {" ^
  "  foreach($file in @('electron.exe','version','resources\default_app.asar','resources.pak','icudtl.dat','locales\en-US.pak','v8_context_snapshot.bin')){if(![IO.File]::Exists((Join-Path $dir $file))){return $false}};" ^
  "  if([IO.Directory]::Exists((Join-Path $dir 'resources\app')) -or [IO.File]::Exists((Join-Path $dir 'resources\app.asar'))){return $false};" ^
  "  return ([IO.File]::ReadAllText((Join-Path $dir 'version')).Trim() -eq $v -and (Get-DuoHash (Join-Path $dir 'electron.exe')) -eq $binHash -and (Get-DuoHash (Join-Path $dir 'resources\default_app.asar')) -eq $entryHash)" ^
  "};" ^
  "try {" ^
  "  if(![Environment]::Is64BitOperatingSystem){throw '需要 Windows x64 系统。'};" ^
  "  $pkg=ConvertFrom-Json -InputObject ([IO.File]::ReadAllText((Join-Path $root 'package.json')));" ^
  "  if($pkg.name -ne 'duoagent' -or $pkg.devDependencies.electron -ne $v -or ![IO.File]::Exists((Join-Path $root 'app\main.js'))){throw '源码或运行环境版本不匹配，请完整拉取项目或解压 ZIP。'};" ^
  "  $archive='electron-v'+$v+'-win32-x64.zip'; $base=Join-Path $env:LOCALAPPDATA 'DuoAgent\Runtime';" ^
  "  $runtime=Join-Path $root 'node_modules\electron\dist';" ^
  "  if(!(Test-Runtime $runtime)){$runtime=Join-Path $base ('electron-'+$v+'-win32-x64')};" ^
  "  if(!(Test-Runtime $runtime)){" ^
  "    [void][IO.Directory]::CreateDirectory($base);" ^
  "    $temp=Join-Path $base ([Guid]::NewGuid().ToString('N')); $download=$temp+'.zip';" ^
  "    $local=Join-Path $root $archive; $url='https://github.com/electron/electron/releases/download/v'+$v+'/'+$archive;" ^
  "    if([IO.File]::Exists($local)){Write-Host '使用源码目录中的离线运行包'; $zip=$local} else {" ^
  "      Write-Host '首次启动需要从 Electron 官方下载运行环境。完成后将自动复用。'; Write-Host $url;" ^
  "      $zip=$download; $curl=Join-Path $env:SystemRoot 'System32\curl.exe';" ^
  "      if([IO.File]::Exists($curl)){" ^
  "        & $curl -q --proto '=https' --proto-redir '=https' -fL --retry 2 --connect-timeout 20 --max-time 900 --progress-bar --output $zip $url;" ^
  "        if($LASTEXITCODE){throw ('下载失败，也可手动下载 '+$archive+' 放在启动文件旁重试。')}" ^
  "      } else {[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip -TimeoutSec 900}" ^
  "    };" ^
  "    Write-Host '正在校验并解压运行环境 ...';" ^
  "    if((Get-DuoHash $zip) -ne $hash){throw '运行包 SHA-256 不匹配，已停止。请重新下载。'};" ^
  "    Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($zip,$temp);" ^
  "    if(!(Test-Runtime $temp)){throw '解压后的运行文件校验未通过。'};" ^
  "    if([IO.Directory]::Exists($runtime) -and !(Test-Runtime $runtime)){[IO.Directory]::Move($runtime,($temp+'.old'))};" ^
  "    if(![IO.Directory]::Exists($runtime)){[IO.Directory]::Move($temp,$runtime)};" ^
  "    if(!(Test-Runtime $runtime)){throw '运行环境未就绪，请重试。'}" ^
  "  };" ^
  "  Write-Host ('DuoAgent v'+$pkg.version+'  '+$root);" ^
  "  Start-Process -FilePath (Join-Path $runtime 'electron.exe') -WorkingDirectory $root -ArgumentList '.'" ^
  "} catch {Write-Host $_.Exception.Message -ForegroundColor Red; exit 1} finally {" ^
  "  if($download -and [IO.File]::Exists($download)){[IO.File]::Delete($download)}" ^
  "}"
if errorlevel 1 goto failed
if defined DUO_CP chcp %DUO_CP% >nul
exit /b 0

:failed
echo DuoAgent could not start. Windows x64 ZIP and setup guide:
echo https://github.com/Echoiok/DuoAgent/releases/latest
if defined DUO_CP chcp %DUO_CP% >nul
if not defined DUO_TEST_DIR pause
exit /b 1
