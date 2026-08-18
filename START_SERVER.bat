@echo off
title Taostats Explorer - Local Server
echo ==========================================
echo   Taostats Data Explorer - Local Server
echo ==========================================
echo.
echo Starting server on http://localhost:8080
echo Press Ctrl+C to stop the server.
echo.

cd /d "%~dp0"
python server.py

pause
