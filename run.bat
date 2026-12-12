@echo off
setlocal EnableExtensions
title Liner

rem ============================================================
rem  Liner - run script
rem  Usage:  run.bat            Start the app (pnpm dev)
rem          run.bat staging    Start against the staging API
rem ============================================================

cd /d "%~dp0"

rem --- Check Node.js -------------------------------------------
where node >nul 2>&1
if not errorlevel 1 goto :node_ok
echo [ERROR] Node.js was not found on PATH.
echo Install Node.js v22 or newer from https://nodejs.org and run this again.
echo.
pause
exit /b 1
:node_ok
for /f "tokens=*" %%v in ('node --version') do echo Using Node %%v

rem --- Ensure pnpm ---------------------------------------------
where pnpm >nul 2>&1
if not errorlevel 1 goto :pnpm_ok
echo pnpm not found - trying Corepack...
where corepack >nul 2>&1 && call corepack enable >nul 2>&1
where pnpm >nul 2>&1
if not errorlevel 1 goto :pnpm_ok
echo Installing pnpm via npm...
call npm install -g pnpm@10
if errorlevel 1 goto :pnpm_fail
rem npm's global bin dir may not be on this session's PATH yet
set "PATH=%APPDATA%\npm;%PATH%"
goto :pnpm_ok
:pnpm_fail
echo.
echo [ERROR] Could not install pnpm. Install it manually with:
echo   npm install -g pnpm
echo.
pause
exit /b 1
:pnpm_ok
for /f "tokens=*" %%v in ('pnpm --version') do echo Using pnpm %%v

rem --- .env ----------------------------------------------------
rem No .env file needed: without one the app uses the production API.
rem Only create one (see .env.example) if you run the local backend
rem yourself - .env.example points VITE_API_URL at localhost:1337.

rem --- Install dependencies on first run -----------------------
rem Checking for vite.cmd also catches a previously interrupted install
if exist "node_modules\.bin\vite.cmd" goto :deps_ok
echo.
echo Installing dependencies - this only happens on the first run...
call pnpm install
if not errorlevel 1 goto :deps_ok
echo.
echo [ERROR] "pnpm install" failed. See the output above.
echo.
pause
exit /b 1
:deps_ok

rem --- Clear stale GPU caches ----------------------------------
rem A corrupted/locked Dawn GPU cache makes the (transparent,
rem frameless) window render completely see-through. These are
rem pure caches - Electron recreates them on launch.
for %%d in (GPUPersistentCache DawnGraphiteCache DawnWebGPUCache GPUCache GrShaderCache ShaderCache) do (
  if exist "%APPDATA%\@liner\client\%%d" rd /s /q "%APPDATA%\@liner\client\%%d" 2>nul
)

rem --- Rust core sidecar (optional; JS fallback when absent) ---
if exist "resources\liner-core\liner-core.exe" goto :native_ok
if exist "resources\liner-core\liner-core" goto :native_ok
where cargo >nul 2>&1
if errorlevel 1 goto :native_ok
echo Building Rust core...
call node scripts\build-native.mjs
:native_ok

rem --- Pick the start command ----------------------------------
set "SCRIPT=dev"
if /I "%~1"=="staging" set "SCRIPT=dev:staging"

echo.
echo Starting Liner: pnpm %SCRIPT%   ^(close this window to stop^)
echo.
call pnpm %SCRIPT% %2 %3 %4 %5
set "EXITCODE=%ERRORLEVEL%"

if "%EXITCODE%"=="0" exit /b 0
echo.
echo Liner exited with errors ^(code %EXITCODE%^). See the output above.
echo.
pause
exit /b %EXITCODE%
