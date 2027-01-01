@echo off
rem Sets a new password for an account on the site. Double-click it and answer the questions.
cd /d "%~dp0apps\api"
call node_modules\.bin\tsx.cmd prisma\set-password.ts
echo.
pause
