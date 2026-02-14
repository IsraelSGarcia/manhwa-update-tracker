@echo off
REM Start Firefox Nightly with Remote Debugging for MCP Browser Extension
REM This allows the AI assistant to connect to your existing Firefox instance

echo Starting Firefox Nightly with remote debugging...
echo.

REM Change to Firefox Nightly directory
cd "C:\Users\Israel\AppData\Local\Nightly"

REM Check if Firefox Nightly exists
if not exist "firefox.exe" (
    echo ERROR: Firefox Nightly not found at:
    echo C:\Users\Israel\AppData\Local\Nightly\firefox.exe
    echo.
    echo Please update the path in this script to match your Firefox Nightly installation.
    pause
    exit /b 1
)

REM Start Firefox Nightly with remote debugging on port 6000
firefox.exe --start-debugger-server=6000

echo.
echo Firefox Nightly started with remote debugging on port 6000
echo You can now configure MCP browser extension to connect to this instance.
echo.
echo Press any key to close this window (Firefox will continue running)...
pause >nul
