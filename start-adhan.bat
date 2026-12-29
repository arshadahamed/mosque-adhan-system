@echo off
rem Starts the Cloudflare tunnel "Adhan" and the finished site on http://localhost:3300.
rem To bring your newest changes to the screens, run stop-adhan.bat and then this file again.
setlocal
cd /d "%~dp0"
set "TOKEN=%USERPROFILE%\.cloudflared\adhan.token"
set "LOG=%~dp0tunnel.log"

where cloudflared >nul 2>&1
if errorlevel 1 (
  echo cloudflared is not installed. Install it with: winget install --id Cloudflare.cloudflared
  goto end
)
if not exist "%TOKEN%" (
  echo The token is missing. Save the token of the tunnel "Adhan", and nothing else, in this file:
  echo %TOKEN%
  goto end
)
netstat -an | findstr /r /c:":3300 .*LISTENING" /c:":4000 .*LISTENING" >nul
if not errorlevel 1 (
  echo The site is already running in another window. Stop it there with Ctrl+C, then start this file again.
  goto end
)

powershell -NoProfile -Command "if (Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'cloudflared.exe' -and $_.CommandLine -match [regex]::Escape($env:TOKEN) }) { exit 1 }"
if errorlevel 1 goto connected

del "%LOG%" >nul 2>&1
start "Adhan tunnel" /min cloudflared tunnel --no-autoupdate --logfile "%LOG%" run --token-file "%TOKEN%"
echo Connecting to Cloudflare...
for /l %%i in (1,1,30) do (
  findstr /c:"Registered tunnel connection" "%LOG%" >nul 2>&1 && goto connected
  ping -n 2 127.0.0.1 >nul
)
echo The tunnel could not connect. The site starts on this PC only. The last lines of tunnel.log:
powershell -NoProfile -Command "if (Test-Path $env:LOG) { Get-Content -Tail 4 $env:LOG }"
goto site

:connected
rem Cloudflare tells the tunnel which public address belongs to port 3300.
ping -n 4 127.0.0.1 >nul
set "SITE_HOST="
for /f "usebackq delims=" %%h in (`powershell -NoProfile -Command "$m = [regex]::Matches((Get-Content -Raw $env:LOG), 'hostname\W+([\w.-]+)((?!hostname).)*?:3300'); if ($m.Count) { $m[$m.Count - 1].Groups[1].Value }"`) do set "SITE_HOST=%%h"
if not defined SITE_HOST (
  echo The tunnel is on, but Cloudflare does not send visitors to port 3300 yet. In the Cloudflare
  echo dashboard, open the tunnel "Adhan", tab Routes, and add a published application with the
  echo service URL http://localhost:3300 - then stop everything and start this file again.
  goto site
)
rem Links in emails use this address.
set "APP_URL=https://%SITE_HOST%"
rem Count each visitor separately for the sign-in limit. Cloudflare passes on their address.
set "TRUST_PROXY=1"
echo Public address: %APP_URL%

:site
echo On this PC:     http://localhost:3300
echo To stop everything, run stop-adhan.bat.
echo.
call npm run live

:end
echo.
pause
