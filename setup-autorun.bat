@echo off
REM Setup Dirmegle to autorun on Windows startup

echo.
echo Setting up Dirmegle autorun...
echo.

REM Get the current directory
set "SCRIPT_DIR=%~dp0"
set "START_SCRIPT=%SCRIPT_DIR%start-dev.bat"

REM Create a shortcut in the Startup folder
set "STARTUP_FOLDER=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "SHORTCUT=%STARTUP_FOLDER%\Dirmegle-Dev.lnk"

REM Use PowerShell to create shortcut
powershell -Command "$WshShell = New-Object -ComObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut('%SHORTCUT%'); $Shortcut.TargetPath = '%START_SCRIPT%'; $Shortcut.WorkingDirectory = '%SCRIPT_DIR%'; $Shortcut.Description = 'Start Dirmegle Development Environment'; $Shortcut.Save()"

if exist "%SHORTCUT%" (
    echo Success! Dirmegle will now start automatically on Windows startup
    echo.
    echo Shortcut created at: %SHORTCUT%
    echo.
    echo To disable autorun, delete the shortcut from:
    echo %STARTUP_FOLDER%
    echo.
    echo Or run: remove-autorun.bat
) else (
    echo Failed to create startup shortcut
    echo Please check if you have write permissions
)

echo.
pause
