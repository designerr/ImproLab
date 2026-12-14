@echo off
cd /d "%~dp0"
if not exist node_modules\electron (
  echo Installing Electron, one time only...
  call npm install
)
call npm start
