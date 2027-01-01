@echo off
rem Stops the site and the tunnel that start-adhan.bat started. Other tunnels on this PC keep running.
setlocal
set "TOKEN=%USERPROFILE%\.cloudflared\adhan.token"
set "START=%~dp0start-adhan.bat"
powershell -NoProfile -Command "$all = Get-CimInstance Win32_Process; $site = $all | Where-Object { $_.Name -eq 'cmd.exe' -and $_.CommandLine -match [regex]::Escape($env:START) }; $tunnel = $all | Where-Object { $_.Name -eq 'cloudflared.exe' -and $_.CommandLine -match [regex]::Escape($env:TOKEN) }; $tunnel | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }; $site | ForEach-Object { taskkill /PID $_.ProcessId /T /F 2>&1 | Out-Null }; if ($site) { 'The site is off.' } else { 'The site was not started with start-adhan.bat.' }; if ($tunnel) { 'The tunnel is off.' } else { 'The tunnel was not running.' }"
echo.
pause
