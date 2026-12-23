# Supremesa

Punto de venta para restaurantes: mesas, comandas a cocina, cobro, corte de caja, inventario y reportes. Funciona en PC y celular, sin internet, y opcionalmente sincroniza por la red del local o por Supabase (plan gratuito).

- Sitio y demo: https://lukoffmon.github.io/supremesa/
- Demo: https://lukoffmon.github.io/supremesa/app/
- Guía completa: [LEEME.md](LEEME.md) · Comparativa: [COMPARATIVA.md](COMPARATIVA.md)
- Instalador de Windows: https://lukoffmon.github.io/supremesa/descargas/Supremesa-Instalar.exe

Cada push a `main` corre las pruebas (`npm test`), arma el instalador y publica todo en GitHub Pages. Las apps y PC ya instaladas toman de ahí la versión nueva: **lo que llega a `main` llega a los restaurantes**. Al publicar cambios sube `version` en `package.json`.
