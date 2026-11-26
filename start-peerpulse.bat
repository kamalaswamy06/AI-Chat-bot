@echo off
rem Starts PeerPulse in two windows: backend (this computer only) and web app (this computer + same network).
rem Phones, laptops and the extension/Android app all use the web app's address; it forwards /api to the backend.
rem Close the two windows to stop it.
start "PeerPulse backend" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python -m uvicorn app.main:app --port 8000"
start "PeerPulse web app" cmd /k "cd /d "%~dp0frontend" && npm run start -- -p 3000 -H 0.0.0.0"
echo.
echo Starting PeerPulse...
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress"`) do set PPIP=%%i
echo.
echo   On this computer:                    http://localhost:3000
echo   On phones/laptops on the same Wi-Fi:  http://%PPIP%:3000
echo   Server address for the extension/app: http://%PPIP%:3000/api
echo.
timeout /t 8 /nobreak >nul
start "" http://localhost:3000
