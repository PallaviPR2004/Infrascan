@echo off
echo =============================================
echo  InfraScan Backend (Flask + YOLOv8 AI)
echo  Running at http://localhost:5000
echo =============================================
cd /d "%~dp0infrascan-frontend\infrascan-backend"
python app.py
pause
