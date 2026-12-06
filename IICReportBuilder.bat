@echo off
rem Starts the IIC Report Builder on http://localhost:8510 and opens it in the browser.
cd /d "%~dp0"
if not exist node_modules (
  echo Installing packages, first run only...
  call npm install || goto :fail
)
call npm run dev -- --open
goto :eof

:fail
echo.
echo npm install failed. Check the internet connection and try again.
pause
