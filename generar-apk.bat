@echo off
setlocal
cd /d "%~dp0"
set ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk
set ANDROID_SDK_ROOT=%ANDROID_HOME%

echo [1/3] Compilando web...
call npm run build
if errorlevel 1 exit /b 1

REM Los iconos y el splash ya estan hechos a mano en android/app/src/main/res (logo de Postres Mor).
REM No se regeneran aqui: capacitor-assets los reemplazaba y el APK pasaba de 8 a 25 MB.

echo [2/3] Sincronizando Capacitor...
call npx cap sync android
if errorlevel 1 exit /b 1

echo [3/3] Generando APK debug...
cd android
call .\gradlew.bat assembleDebug
if errorlevel 1 exit /b 1

copy /Y "app\build\outputs\apk\debug\app-debug.apk" "..\..\PostresMor-debug.apk"
echo.
echo APK listo: %~dp0..\PostresMor-debug.apk
endlocal
