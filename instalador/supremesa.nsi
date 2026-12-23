; Instalador de Supremesa para Windows. Se instala una vez; después se actualiza sola (ver arranque.js).
; No pide permisos de administrador, salvo para abrir el paso a los celulares en el Firewall.
Unicode true
!define APP "Supremesa"
!define UN "Software\Microsoft\Windows\CurrentVersion\Uninstall\Supremesa"
Name "${APP}"
OutFile "../dist/Supremesa-Instalar.exe"
InstallDir "$LOCALAPPDATA\Supremesa"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Supremesa ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Supremesa"
VIAddVersionKey "FileDescription" "Instalador de Supremesa"
VIAddVersionKey "LegalCopyright" "LKM'r Company"
VIAddVersionKey "FileVersion" "${VERSION}"

!include MUI2.nsh
!include LogicLib.nsh
!include x64.nsh
!define MUI_ICON "supremesa.ico"
!define MUI_UNICON "supremesa.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "lateral.bmp"
!define MUI_WELCOMEPAGE_TITLE "Supremesa en esta computadora"
!define MUI_WELCOMEPAGE_TEXT "Se instala una sola vez. Después se actualiza sola cuando nadie la está usando y sigue funcionando sin internet.$\r$\n$\r$\nEsta PC guardará los datos del restaurante. Instálala en la computadora de la caja; los celulares y la cocina se conectan a ella con un código QR.$\r$\n$\r$\nHaz clic en Siguiente para continuar."
!define MUI_FINISHPAGE_TITLE "Listo"
!define MUI_FINISHPAGE_TEXT "Supremesa quedó en el escritorio y se enciende junto con Windows."
!define MUI_FINISHPAGE_RUN "$INSTDIR\Supremesa.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir Supremesa"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SpanishInternational"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "Supremesa necesita Windows de 64 bits. En esta PC puedes usarla desde el navegador."
    Abort
  ${EndIf}
FunctionEnd

Section "Supremesa" S1
  SectionIn RO
  ; Si ya estaba instalada se apaga guardando todo. Los datos no se tocan.
  ${If} ${FileExists} "$INSTDIR\arranque.js"
    DetailPrint "Cerrando la versión anterior"
    nsExec::Exec '"$INSTDIR\node.exe" "$INSTDIR\arranque.js" --detener'
    Pop $0
    Sleep 500
  ${EndIf}
  SetOutPath "$INSTDIR"
  File "../dist/node/node.exe"
  File "../dist/Supremesa.exe"
  File "supremesa.ico"
  File /r "../dist/pc/*.*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  CreateDirectory "$SMPROGRAMS\Supremesa"
  CreateShortcut "$SMPROGRAMS\Supremesa\Supremesa.lnk" "$INSTDIR\Supremesa.exe" "" "$INSTDIR\supremesa.ico"
  CreateShortcut "$SMPROGRAMS\Supremesa\Desinstalar Supremesa.lnk" "$INSTDIR\Desinstalar.exe"
  CreateShortcut "$DESKTOP\Supremesa.lnk" "$INSTDIR\Supremesa.exe" "" "$INSTDIR\supremesa.ico"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Supremesa" '"$INSTDIR\Supremesa.exe" /fondo'
  WriteRegStr HKCU "${UN}" "DisplayName" "Supremesa"
  WriteRegStr HKCU "${UN}" "DisplayIcon" "$INSTDIR\supremesa.ico"
  WriteRegStr HKCU "${UN}" "Publisher" "LKM'r Company"
  WriteRegStr HKCU "${UN}" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegStr HKCU "${UN}" "QuietUninstallString" '"$INSTDIR\Desinstalar.exe" /S'
  WriteRegDWORD HKCU "${UN}" "NoModify" 1
  WriteRegDWORD HKCU "${UN}" "NoRepair" 1
SectionEnd

Section "Conectar celulares y cocina por wifi" S2
  ; Una sola regla, limitada a este programa y a la red del local.
  DetailPrint "Permitiendo celulares de la red local (Windows pedirá permiso)"
  ExecShell "runas" "$SYSDIR\netsh.exe" 'advfirewall firewall add rule name="Supremesa" dir=in action=allow program="$INSTDIR\node.exe" protocol=TCP remoteip=localsubnet profile=any' SW_HIDE
SectionEnd

LangString D1 ${LANG_SPANISHINTERNATIONAL} "El programa, su acceso directo y el encendido automático con Windows."
LangString D2 ${LANG_SPANISHINTERNATIONAL} "Permite que los equipos de tu wifi entren a Supremesa en esta PC. Windows pedirá permiso de administrador. Quítalo si solo usarás esta computadora."
!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${S1} $(D1)
  !insertmacro MUI_DESCRIPTION_TEXT ${S2} $(D2)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  nsExec::Exec '"$INSTDIR\node.exe" "$INSTDIR\arranque.js" --detener'
  Pop $0
  Sleep 500
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Supremesa"
  DeleteRegKey HKCU "${UN}"
  Delete "$DESKTOP\Supremesa.lnk"
  RMDir /r "$SMPROGRAMS\Supremesa"
  RMDir /r "$INSTDIR\versiones"
  Delete "$INSTDIR\node.exe"
  Delete "$INSTDIR\Supremesa.exe"
  Delete "$INSTDIR\supremesa.ico"
  Delete "$INSTDIR\arranque.js"
  Delete "$INSTDIR\actual.json"
  Delete "$INSTDIR\Desinstalar.exe"
  ; Las ventas y respaldos se conservan salvo que se pida borrarlos. En modo silencioso, siempre se conservan.
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "¿Borrar también las ventas, el menú y los respaldos de este restaurante?$\r$\n$\r$\nSi eliges No, se quedan en $INSTDIR\datos y vuelven a aparecer al reinstalar." /SD IDNO IDNO conservar
    RMDir /r "$INSTDIR\datos"
  conservar:
  RMDir "$INSTDIR"
SectionEnd
