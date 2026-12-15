@echo off
setlocal
cd /d "%~dp0"
set "PORT=4173"
where node >nul 2>&1 || (echo Please install Node.js 20 or newer. & pause & exit /b 1)
start "Dream Star Quest - close to stop" /min node server.mjs
node --input-type=module -e "for(let i=0;i<50;i++){try{const r=await fetch('http://127.0.0.1:4173/',{method:'HEAD',signal:AbortSignal.timeout(500)});if(r.ok&&r.headers.has('x-game-assets'))process.exit(0)}catch{} await new Promise(done=>setTimeout(done,100))} process.exit(1)"
if errorlevel 1 (echo Game server did not start. & pause & exit /b 1)
start "" "http://127.0.0.1:4173"
