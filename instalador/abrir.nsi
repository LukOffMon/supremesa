; Supremesa.exe: abre la ventana sin mostrar la consola de Node. Toda la lógica está en arranque.js.
Unicode true
Name "Supremesa"
OutFile "../dist/Supremesa.exe"
Icon "supremesa.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
VIProductVersion "2.0.0.0"
VIAddVersionKey "ProductName" "Supremesa"
VIAddVersionKey "FileDescription" "Supremesa, punto de venta"
VIAddVersionKey "LegalCopyright" "LKM'r Company"
VIAddVersionKey "FileVersion" "2.0.0"
!include FileFunc.nsh
!include LogicLib.nsh
Section
  ${GetParameters} $R0
  SetOutPath $EXEDIR
  ${If} $R0 == "/fondo"
    ExecShell "open" "$EXEDIR\node.exe" '"$EXEDIR\arranque.js"' SW_HIDE
  ${Else}
    ExecShell "open" "$EXEDIR\node.exe" '"$EXEDIR\arranque.js" --abrir' SW_HIDE
  ${EndIf}
SectionEnd
