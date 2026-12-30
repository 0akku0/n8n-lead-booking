@echo off
rem Imports the workflow and starts n8n on this computer only.
rem Needs Ollama running with llama3.2 pulled.
setlocal
cd /d "%~dp0"
set "N8N_USER_FOLDER=%~dp0.n8n-demo"
if not defined BOOKING_DATA_DIR set "BOOKING_DATA_DIR=%~dp0data"
if not defined N8N_PORT set "N8N_PORT=5688"
if not defined N8N_RUNNERS_BROKER_PORT set "N8N_RUNNERS_BROKER_PORT=5689"
set "N8N_LISTEN_ADDRESS=127.0.0.1"
set "N8N_BLOCK_ENV_ACCESS_IN_NODE=false"
set "NODE_FUNCTION_ALLOW_BUILTIN=fs,path,crypto"
set "N8N_DIAGNOSTICS_ENABLED=false"
set "N8N_PERSONALIZATION_ENABLED=false"
set "GENERIC_TIMEZONE=Asia/Singapore"
if not exist "%N8N_USER_FOLDER%" mkdir "%N8N_USER_FOLDER%"
node build.js || exit /b 1
call npx -y n8n@2.46.7 import:workflow --input=workflows\lead-booking.json || exit /b 1
call npx -y n8n@2.46.7 publish:workflow --id=LeadBooking00001 || exit /b 1
echo Form: http://127.0.0.1:%N8N_PORT%/webhook/book
call npx -y n8n@2.46.7 start
