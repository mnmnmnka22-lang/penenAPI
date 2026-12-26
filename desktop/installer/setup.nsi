; Установщик (NSIS). Сборка:  makensis installer/setup.nsi   (из папки desktop, после npm run pack)
Unicode true
Name "penenAPI"
OutFile "..\out\penenAPI-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\penenAPI"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "..\src\icon.ico"
UninstallIcon "..\src\icon.ico"
AutoCloseWindow true
ShowInstDetails nevershow
Page instfiles
UninstPage instfiles

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "..\out\penenAPI-win32-x64\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\penenAPI.lnk" "$INSTDIR\penenAPI.exe" "" "$INSTDIR\penenAPI.exe" 0
  CreateShortcut "$SMPROGRAMS\penenAPI.lnk" "$INSTDIR\penenAPI.exe" "" "$INSTDIR\penenAPI.exe" 0
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\penenAPI" "DisplayName" "penenAPI"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\penenAPI" "DisplayIcon" "$INSTDIR\penenAPI.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\penenAPI" "UninstallString" "$\"$INSTDIR\Uninstall.exe$\""
  Exec '"$INSTDIR\penenAPI.exe"'
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\penenAPI.lnk"
  Delete "$SMPROGRAMS\penenAPI.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\penenAPI"
SectionEnd
