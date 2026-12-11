@echo off
rem Wolf TV: back to the TV mode after using the Windows desktop.
rem Makes Wolf TV the screen again (instead of the desktop) and signs out.
reg add "HKCU\Software\Microsoft\Windows NT\CurrentVersion\Winlogon" /v Shell /t REG_SZ /d "C:\WolfTV\WolfShell.exe" /f >nul
echo A voltar para a Wolf TV...
shutdown /l
