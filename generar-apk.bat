@echo off
setlocal
cd /d "%~dp0"
set ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk
set ANDROID_SDK_ROOT=%ANDROID_HOME%

echo [1/4] Compilando web...
call npm run build
if errorlevel 1 exit /b 1

echo [2/4] Generando icono del launcher...
if exist resources\icon.png (
  if not exist resources\splash.png copy /Y resources\icon.png resources\splash.png >nul
  call npx capacitor-assets generate --android --iconBackgroundColor "#d6156f" --splashBackgroundColor "#fdf4eb"
)

echo [3/4] Sincronizando Capacitor...
call npx cap sync android
if errorlevel 1 exit /b 1

echo [4/4] Generando APK debug...
cd android
call gradlew.bat assembleDebug
if errorlevel 1 exit /b 1

copy /Y "app\build\outputs\apk\debug\app-debug.apk" "..\..\PostresMor-debug.apk"
echo.
echo APK listo: %~dp0..\PostresMor-debug.apk
endlocal
