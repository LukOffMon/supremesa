# Supremesa POS

Punto de venta para restaurantes: mesas, comandas, cocina, cobro, caja, inventario por receta, clientes, reservaciones, compras, personal y reportes.
Una sola app para **PC y celular**, que funciona **en local (sin internet)** y **en la web**.

Comparación con Soft Restaurant y otros sistemas: [COMPARATIVA.md](COMPARATIVA.md).

## Módulos

| Módulo | Qué hace |
|---|---|
| **Inicio** | Venta de hoy contra el mismo día de la semana pasada, venta por hora, alertas (agotados, stock bajo, reservaciones, pedidos QR) y recomendaciones. |
| **Mesas** | Plano por áreas, estados de color, avisos de pedidos y llamadas desde el menú QR, mesas reservadas. |
| **Comanda** | Modificadores, paquetes/combos, tiempos (entrada, fuerte, postre) con «Marchar», promociones automáticas (2x1, % por horario y día), descuento y cortesía por platillo con autorización, agotados con contador. |
| **Llevar / Domicilio** | Canal de venta (propio, Rappi, Uber Eats, DiDi Food) con su comisión. |
| **Cocina (KDS)** | Comandas por estación, sonido al llegar, total por preparar, tiempo promedio. |
| **Cobro** | Pagos mixtos: efectivo, tarjeta, transferencia, vales, monedero de puntos, crédito de cliente y pagado en app. Solicitud de factura. Pantalla para el cliente. |
| **Caja** | Apertura, entradas/salidas, corte X y corte Z con diferencia. |
| **Clientes** | Monedero (% configurable), crédito con límite y abonos, datos fiscales, cumpleaños, historial. |
| **Reservaciones** | Agenda, lista de espera, «Llegó» abre la mesa con sus comensales. |
| **Inventario y Compras** | Recetas, mermas, sugerido de compra, órdenes de compra por proveedor y recepción que suma al stock. |
| **Reportes** | Comparación con el periodo anterior, ingeniería de menú (estrella, caballo, rompecabezas, perro), tiempos de cocina, canales con comisión, facturas pendientes en CSV. |
| **Personal** | Checador de entrada/salida, horas y propinas por mesero. |
| **Menú QR** | `/menu.html?mesa=ID`: el comensal ve el menú, pide, llama al mesero o pide la cuenta; el mesero acepta y se manda a cocina. Hoja de QR imprimible en *Configuración*. Requiere el modo con servidor. |

Atajos: `Ctrl K` busca mesas, cuentas, platillos y pantallas. Apariencia (oscuro, claro o automático; 6 colores; tamaño grande para pantallas táctiles) desde el ícono de luna.

PINs de demostración: Admin `1234` · Caja `2222` · Mesera `1111` · Cocina `4444` (cámbialos en *Usuarios*).

## Formas de usarlo

| Modo | Para qué | Cómo |
|---|---|---|
| **Un solo equipo** | Probar o un local con una sola caja | Abre `public/index.html` con doble clic. Los datos se guardan en ese navegador. |
| **Local en red (recomendado)** | PC de caja + celulares de meseros + pantalla de cocina, todos sincronizados | En la PC de caja: Windows → doble clic en `iniciar-windows.bat`; Mac/Linux → `./iniciar.sh`. La ventana muestra una dirección como `http://192.168.1.20:3000`: ábrela en los celulares conectados al mismo wifi. |
| **Nube (recomendado con internet)** | Caja, meseros, cocina y dueño desde casa, sin PC encendida | App publicada gratis (`node construir-web.js` → sube `web/` a Cloudflare Pages o GitHub Pages) + proyecto gratuito de Supabase con `supabase/supremesa.sql`. Ver «Modo nube». |
| **Servidor propio en internet** | Alternativa a la nube | Hosting con Node 18+ y `SUPREMESA_CLAVE=tu-clave npm start`, con HTTPS. |

Requisito para los modos con servidor: [Node.js](https://nodejs.org) 18 o superior. No hace falta `npm install`, porque no tiene dependencias.

## Instalar como app

- **Android (Chrome):** menú ⋮ → *Instalar app*.
- **iPhone (Safari):** Compartir → *Agregar a inicio*.
- **PC (Chrome/Edge):** ícono de instalar en la barra de direcciones, o *Configuración → Equipos y app → Instalar*.

Una vez instalada abre en pantalla completa y sigue funcionando aunque se caiga el internet o la red.

## Modo nube (Supabase, gratis)

1. Supabase → nuevo proyecto → SQL Editor → pega `supabase/supremesa.sql` → Run. Guarda el **código de alta** que muestra al final.
2. Copia de Project Settings → API la **Project URL** y la **publishable key** (`sb_publishable_…`). Opcional: guárdalas en `nube.json` (`{"url": "…", "key": "…"}`) antes de `node construir-web.js` para que los equipos solo pidan el código.
3. En el equipo de caja: *Conectar este equipo → Crear restaurante en la nube*. Sube sus datos y queda como primer equipo.
4. Cada equipo nuevo: *Configuración → Vincular otro equipo* muestra un QR y un código de 8 letras (un uso, 15 minutos).
5. *Configuración → Equipos vinculados* lista los equipos y permite desvincular uno perdido.

Cómo funciona: cada equipo envía sus cambios a un historial ordenado en Supabase y todos lo aplican igual, así llegan al mismo resultado (folios sin repetir, inventario exacto). Los avisos llegan por Supabase Realtime y, si falla, cada equipo consulta cada 15–30 s. Sin internet cada equipo sigue trabajando y manda sus cambios al volver, aunque se haya recargado. Las tablas están cerradas para la clave pública: todo pasa por funciones que exigen el token del equipo. Un mismo proyecto aloja varios restaurantes o sucursales.

Sitio de presentación, capacitación e instalación (5 escenarios): carpeta `sitio/`, se publica junto con la app con `node construir-web.js`. Las demos para prospectos viven aparte (ver «Demos para prospectos»).

## Sincronización

- Cada cambio (comanda, cobro, cocina, inventario) llega a los demás equipos en menos de un segundo.
- Si un equipo pierde la conexión, sigue trabajando y guarda sus cambios; al volver, los envía solo.
- Las ventas simultáneas en equipos distintos descuentan inventario correctamente y no repiten folios.
- Si dos personas editan **la misma cuenta al mismo tiempo**, gana el último cambio.

## Datos y respaldos

- En cada equipo: IndexedDB del navegador (cientos de MB), con copia inmediata en localStorage mientras quepa.
- Servidor: `data/supremesa.json`, más un respaldo diario automático en `data/respaldos/` (se guardan 30 días).
- Desde la app: *Configuración → Descargar respaldo* (JSON) y exportación de ventas a CSV en *Reportes*.
- Variables: `PORT` (3000), `HOST` (0.0.0.0), `SUPREMESA_CLAVE` (clave para conectarse), `SUPREMESA_DATOS` (carpeta de datos).

## Seguridad

Sin `SUPREMESA_CLAVE` cualquier equipo de la red puede conectarse: úsalo así solo en el wifi del restaurante.
Para internet define siempre la clave y sirve con HTTPS.

El menú QR es público por diseño (no pide clave): solo expone platillos y precios, valida cada pedido y limita a 12 solicitudes por minuto por IP y 5 pendientes por mesa.

## Pendiente

- Facturación CFDI 4.0: requiere contratar un PAC. Hoy se marcan las cuentas que piden factura con los datos fiscales del cliente y se exportan en CSV.
- Plataformas de delivery: se registran a mano con su comisión; no hay conexión automática con Rappi, Uber Eats o DiDi.
- Terminal bancaria integrada, multisucursal y app de inventario para almacén.
- Impresión directa ESC/POS a impresoras de red de cocina (hoy se imprime con el diálogo del navegador, ticket de 80 mm, uno por estación si se activa).

## Demos para prospectos

Cada prospecto tiene su página aparte, fuera del sitio oficial y sin enlaces desde él (no se indexa):

| Prospecto | Página | Datos |
|---|---|---|
| Las Milpas | `sitio/milpas/` → `/milpas/` | `demos/las-milpas.json` (se genera con `node demos/crear-las-milpas.js`) |

La app carga una demo con `app/?demo=<id>`: menú, mesas, usuarios y ventas de ejemplo marcadas, con las fechas recorridas a hoy. Se borran en Configuración → «Borrar ventas de ejemplo».
