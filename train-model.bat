@echo off
echo ============================================
echo  InfraScan - Train YOLOv8 Crack Model
echo  63 train images / 112 test images
echo  Output: ai-model\runs\infrascan-crack-model\weights\best.pt
echo ============================================
cd /d "%~dp0infrascan-frontend\ai-model"
python train.py
pause
