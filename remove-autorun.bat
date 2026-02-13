@echo off
REM Remove Dirmegle autorun from Windows startup

echo.
echo Removing Dirmegle autorun...
echo.

set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=%STARTUP_FOLDER%\Dirmegle-Dev.lnk"

if exist "%SHORTCUT%" (
    del "%SHORTCUT%"
    echo Success! Dirmegle autorun has been removed
    echo.
    echo To re-enable, run: setup-autorun.bat
) else (
    echo Autorun shortcut not found
    echo Dirmegle is not set to autorun
)

echo.
pause
