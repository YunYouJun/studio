@echo off
setlocal
cd /d "%~dp0"
if not defined BLENDER set "BLENDER=%ProgramFiles%\Blender Foundation\Blender 5.3\blender.exe"
if not exist "%BLENDER%" set "BLENDER=blender.exe"
"%BLENDER%" -b Gaze.blend --python-exit-code 1 -P resume.py -- %1
if errorlevel 1 goto failed
if /I "%1"=="verify" node encode.mjs
if errorlevel 1 goto failed
echo Done.
pause
exit /b 0
:failed
echo Failed. See the log above.
pause
exit /b 1
