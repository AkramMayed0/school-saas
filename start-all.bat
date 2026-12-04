@echo off
chcp 65001 >nul
title School SaaS Launcher

cd /d "%~dp0"

echo ==========================================
echo   Starting School SaaS Platform...
echo ==========================================
echo.

REM Check if MySQL (port 3306) is running; if not, try starting XAMPP MySQL
powershell -Command "if (-not (Test-NetConnection -ComputerName localhost -Port 3306 -InformationLevel Quiet)) { exit 1 }"
if %errorlevel% neq 0 (
    if exist "C:\xampp\mysql_start.bat" (
        echo [1/4] Starting XAMPP MySQL...
        start "XAMPP MySQL" /min cmd /c "C:\xampp\mysql_start.bat"
        timeout /t 4 /nobreak >nul
    ) else (
        echo [WARNING] MySQL on port 3306 is not running. Please start MySQL in XAMPP!
        pause
    )
) else (
    echo [1/4] MySQL is already running on port 3306.
)

echo [2/4] Starting Backend API (http://localhost:3001/api)...
start "School SaaS - API (3001)" cmd /k "cd /d "%~dp0" && pnpm dev:api"

echo [3/4] Starting Admin Web (http://localhost:3000)...
start "School SaaS - Admin Web (3000)" cmd /k "cd /d "%~dp0" && pnpm dev:admin"

echo [4/4] Starting User App (Expo Web)...
start "School SaaS - User App (Expo)" cmd /k "cd /d "%~dp0" && pnpm --filter @school-saas/app web"

echo.
echo Waiting 5 seconds for servers to initialize...
timeout /t 5 /nobreak >nul

start http://localhost:3000

echo All services launched! Close the individual windows to stop each service.
pause
