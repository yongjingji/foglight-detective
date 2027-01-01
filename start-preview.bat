@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 雾灯档案 · 本地预览
echo.
echo   雾灯档案 · 本地预览
echo   关闭本窗口即可停止预览。
echo.
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY (
  where python >nul 2>nul && set "PY=python"
)
if not defined PY (
  echo   没有找到 Python，正在直接打开 index.html ...
  start "" "index.html"
  pause
  exit /b 0
)
echo   正在启动本地服务器：http://localhost:8080
start "" cmd /c "timeout /t 1 /nobreak >nul & start http://localhost:8080"
%PY% -m http.server 8080
if errorlevel 1 (
  echo.
  echo   本地服务器启动失败。请检查 8080 端口是否被占用，或直接双击 index.html 打开。
  pause
)
