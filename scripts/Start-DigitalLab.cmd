@echo off
setlocal
title Digital Lab - Qwen3 on this PC
set "OLLAMA_HOST=127.0.0.1:11434"
set "OLLAMA_ORIGINS=https://chenyihan24.github.io"
set "OLLAMA_NO_CLOUD=1"
set "OLLAMA_KEEP_ALIVE=3m"
set "DL_EXE=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
if exist "%~dp0models\manifests\registry.ollama.ai\library\qwen3\0.6b" if exist "%~dp0ollama.exe" (
  set "DL_EXE=%~dp0ollama.exe"
  set "OLLAMA_MODELS=%~dp0models"
)
if not exist "%DL_EXE%" (
  echo Please install Ollama from https://ollama.com/download and run ollama pull qwen3:0.6b.
  pause
  exit /b 1
)
set "PSModulePath=%SystemRoot%\System32\WindowsPowerShell\v1.0\Modules"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -Command "$s=Get-AuthenticodeSignature -LiteralPath $env:DL_EXE; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch '^CN=Ollama Inc\.,') {exit 1}"
if errorlevel 1 (
  echo Could not validate the Ollama publisher. No program started.
  pause
  exit /b 1
)
if "%DL_EXE%"=="%~dp0ollama.exe" (
  set "USERPROFILE=%~dp0."
  set "HOME=%~dp0."
)
echo Keep this window open while using Ollama. Close it to stop.
echo If the port is busy, quit Ollama from the system tray first.
echo In Digital Lab choose Ollama, then detect available models.
echo Site: https://chenyihan24.github.io/Digital-Lab/classic.html?v=0.6.0
"%DL_EXE%" serve
if errorlevel 1 pause
endlocal
