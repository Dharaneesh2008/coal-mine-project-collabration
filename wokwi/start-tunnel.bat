@echo off
title SMART MINE - Wokwi Live Tunnel (Port 5000)
echo ============================================================================
echo   SMART MINE - WOKWI REAL-TIME HTTPS TUNNEL
echo ============================================================================
echo.
echo Exposing local Smart Mine backend (127.0.0.1:5000) to browser Wokwi.
echo Copy the https://*.lhr.life URL printed below and add /api/sensors/data
echo Example in Wokwi Serial Monitor:
echo    URL https://YOUR-ID.lhr.life/api/sensors/data
echo.
echo Press Ctrl+C to close the tunnel.
echo ============================================================================
echo.
ssh -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -R 80:127.0.0.1:5000 nokey@localhost.run
pause
