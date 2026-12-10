@echo off
setlocal
cd /d "%~dp0"
if not exist ".tools\backup-python\Scripts\python.exe" (
    echo O ambiente de backup nao esta instalado neste computador. Consulte docs\BACKUP.md.
    pause
    exit /b 1
)
".tools\backup-python\Scripts\python.exe" -u "scripts\backup\backup-loja.py" %*
if errorlevel 1 (
    echo.
    echo O processo nao foi concluido. Nao envie arquivos parciais ao Drive.
    pause
    exit /b 1
)
echo.
pause
