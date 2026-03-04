@echo off
chcp 65001 >nul
color 0B
echo ==========================================
echo    🚀 ЗАПУСК FOMO BUTTON СЕРВЕРА 🚀
echo ==========================================
echo.
:: Запускаємо Node.js сервер у фоновому режимі
start /b node server.js

:: Чекаємо 2 секунди
timeout /t 2 /nobreak >nul

echo.
echo 🌐 СТВОРЕННЯ СТАБІЛЬНОГО NGROK ТУНЕЛЮ...
echo ==========================================

:: Запускаємо ngrok
npx ngrok http 3000

pause
