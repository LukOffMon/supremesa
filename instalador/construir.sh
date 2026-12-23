#!/usr/bin/env bash
# Arma dist/Supremesa-Instalar.exe (Windows 10 u 11 de 64 bits). Corre en Linux.
# Necesita: node, curl y NSIS (sudo apt-get install nsis).
set -euo pipefail
cd "$(dirname "$0")/.."
NODE_V=v24.24.0
mkdir -p dist/node
if [ ! -f "dist/node/$NODE_V.exe" ]; then
  curl -fsS --retry 3 "https://nodejs.org/dist/$NODE_V/SHASUMS256.txt" -o dist/node/SHASUMS256.txt
  curl -fsS --retry 3 "https://nodejs.org/dist/$NODE_V/win-x64/node.exe" -o dist/node/descarga.exe
  esperado=$(awk '$2=="win-x64/node.exe"{print $1}' dist/node/SHASUMS256.txt)
  echo "$esperado  dist/node/descarga.exe" | sha256sum -c -
  mv dist/node/descarga.exe "dist/node/$NODE_V.exe"
fi
cp "dist/node/$NODE_V.exe" dist/node/node.exe
export SUPREMESA_BUILD=${SUPREMESA_BUILD:-$(git diff --quiet HEAD && git log -1 --format=%ct || date +%s)}  # el mismo número en las dos pasadas
node construir-web.js
VERSION=$(node -p "require('./package.json').version")
makensis -V2 -WX instalador/abrir.nsi
makensis -V2 -WX -DVERSION="$VERSION" instalador/supremesa.nsi
rm -f dist/node/node.exe
node construir-web.js   # segunda pasada: ya copia el instalador a web/descargas/
ls -la dist/*.exe
