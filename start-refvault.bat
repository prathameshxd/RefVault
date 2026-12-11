@echo off
cd /d "%~dp0"
echo Starting RefVault on http://localhost:4321 ...
start "" http://localhost:4321
npm start
