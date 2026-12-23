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

La primera vez abre la bienvenida: configurar el restaurante propio (nombre, mesas, lista de precios pegada y PIN), unirse con un código o ver un ejemplo. PIN del ejemplo: Admin `1234`, Caja `2222`, Mesera `1111`, Cocina `4444`.

## Formas de usarlo

| Modo | Para qué | Cómo |
|---|---|---|
| **Navegador o app instalada** | Un local con una sola caja, celular o tableta | Abre https://lukoffmon.github.io/supremesa/app/ y toca «Instalar en este equipo». Los datos viven en ese equipo. |
| **PC de la caja (Windows)** | Caja + celulares + cocina por wifi, con o sin internet | Descarga `Supremesa-Instalar.exe`. En los demás equipos: Configuración → «Vincular celular o cocina» y escanear el QR. |
| **Nube** | Caja, meseros, cocina y dueño desde casa, sin PC encendida | Proyecto gratuito de Supabase con `supabase/supremesa.sql`. Ver «Modo nube». |
| **Mac, Linux o servidor propio** | Alternativa técnica | Node.js 20+ y `./iniciar.sh` o `npm start`. No se actualiza solo. |

## Instalación y actualizaciones

**App (PWA).** El service worker guarda cada versión completa. La nueva se descarga en segundo plano (al abrir, al volver a la app y cada 30 minutos) y se aplica sola en la pantalla de PIN o tras 10 minutos sin tocarla. Con una cuenta abierta o en la pantalla de cocina solo aparece «Actualizar ahora»; al usarlo regresa a la misma cuenta.

**PC con Windows.** Se instala en `%LOCALAPPDATA%\Supremesa` sin permisos de administrador (solo los pide para el Firewall), incluye su propio Node y se enciende con Windows. `arranque.js`:

- busca versión en `canal/version.json` cada 4 horas, la descarga y comprueba su SHA-256;
- la aplica al encender o tras 15 minutos sin movimientos, con copia previa en `datos/respaldos/antes-de-actualizar.json`;
- si la versión nueva no arranca, regresa sola a la anterior y no la vuelve a intentar;
- si el puerto 3000 está ocupado usa el siguiente. Bitácora: `datos/arranque.log`.

Reinstalar conserva los datos; desinstalar pregunta si se borran. `arranque.js` y Node solo cambian al reinstalar, así que el formato de `canal/` no debe romperse.

El instalador no tiene firma digital: Windows muestra «editor desconocido» la primera vez. Se quita con un certificado de firma de código, que es de pago.

**Construir en Linux:** `./instalador/construir.sh` (necesita `nsis`).

**Celulares por wifi:** como la PC no tiene HTTPS, el navegador no permite service worker: el ícono en la pantalla de inicio es un acceso directo y necesita ver a la PC para abrir.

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

El servidor crea su propia clave (`datos/clave.txt`). La PC donde corre entra directo; los demás equipos la reciben en el QR de vinculación. Así los clientes que usan el wifi para el menú QR no pueden ver ventas ni PIN. Rechaza peticiones de otras páginas web. Para internet define `SUPREMESA_CLAVE` y sirve con HTTPS. `SUPREMESA_ABIERTO=1` quita la clave: solo para pruebas.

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
