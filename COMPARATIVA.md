# Supremesa contra Soft Restaurant y otros sistemas

Supremesa es un sistema original: tiene su propio nombre, diseño y textos. Esta tabla compara **funciones**, no copia la interfaz de nadie.

Fuentes de la revisión (diciembre 2026): fichas públicas y reseñas de Soft Restaurant en Capterra y ComparaSoftware, Parrot en Capterra, y guías de POS para restaurantes de Unilever Food Solutions, G2 y Toast. Algunas funciones de los competidores no se pudieron confirmar en esas fuentes y vienen del conocimiento general del mercado. Lo marco con «≈».

Leyenda: ✅ sí · ◐ parcial · ✗ no · ≈ no confirmado en las fuentes

## 1. Paridad con Soft Restaurant (lo que faltaba y se agregó)

| Función | Soft Restaurant | Supremesa antes | Supremesa ahora |
|---|---|---|---|
| Mesas, áreas, comandas, modificadores | ✅ | ✅ | ✅ |
| Cocina por estación (KDS / impresión) | ✅ | ✅ | ✅ con sonido, «total por preparar» e impresión por estación |
| Tiempos de servicio (entrada / fuerte / postre) | ✅ | ✗ | ✅ retiene y «marcha» cada tiempo |
| Paquetes / combos que descuentan receta de cada componente | ✅ | ✗ | ✅ |
| Promociones automáticas (2x1, % por día y horario) | ✅ | ✗ | ✅ |
| Cortesías y descuento por platillo con autorización | ✅ | ◐ (solo a la cuenta) | ✅ |
| Platillos agotados / disponibles | ✅ | ✗ | ✅ con contador que baja solo |
| Clientes, monedero de puntos | ✅≈ | ◐ (solo domicilio) | ✅ |
| Crédito a clientes con límite y abonos | ✅≈ | ✗ | ✅ |
| Datos fiscales y solicitud de factura | ✅ (CFDI timbrado) | ✗ | ◐ datos y CSV; el timbrado necesita un PAC |
| Reservaciones y lista de espera | ✅≈ | ✗ | ✅ |
| Compras: proveedores, órdenes, recepción | ✅ | ✗ | ✅ con sugerido por stock mínimo |
| Checador de personal y propinas por mesero | ✅≈ | ✗ | ✅ |
| Canales de delivery con comisión | ✅ (integraciones) | ✗ | ◐ registro manual con comisión; sin conexión automática |
| Caja, cortes X/Z, inventario por receta, reportes | ✅ | ✅ | ✅ |
| Multisucursal / corporativo | ✅ | ✗ | ✗ |
| Terminal bancaria integrada | ✅≈ | ✗ | ✗ |

## 2. Lo que Supremesa hace mejor

| Ventaja | Soft Restaurant | Parrot | Loyverse | Toast / Square | Supremesa |
|---|---|---|---|---|---|
| Misma app en PC, tableta y celular, instalable | ◐ (Windows + apps aparte) | ✅ | ✅ | ✅ | ✅ |
| Funciona sin internet **y** en la web, sin instalar nada | ◐ | ◐≈ | ◐ | ◐ | ✅ |
| Menú QR en la mesa: pedir, llamar mesero, pedir la cuenta | ◐≈ (módulo aparte) | ✅≈ | ✗ | ✅ | ✅ incluido |
| Ingeniería de menú (estrella / caballo / rompecabezas / perro) | ✗≈ | ✗≈ | ✗ | ◐≈ | ✅ |
| Comparación automática contra la semana pasada | ◐ | ◐≈ | ◐ | ✅ | ✅ en Inicio y Reportes |
| Tiempos de preparación por platillo | ◐≈ | ◐≈ | ✗ | ✅ | ✅ |
| Pantalla para el cliente sin hardware extra | ◐ | ≈ | ✅ | ✅ | ✅ (segunda ventana o monitor) |
| Buscador universal (Ctrl K) | ✗ | ✗≈ | ✗ | ✗≈ | ✅ |
| Temas: oscuro, claro, automático, 6 colores, modo táctil grande | ✗≈ | ◐≈ | ◐ | ◐ | ✅ |
| Licencia / mensualidad | De pago | De pago | Gratis + extras de pago | De pago + hardware | Código propio, sin mensualidad |
| Instalación | Instalador Windows y soporte | Nube | Nube | Nube + hardware | Navegador, app o instalador de Windows; se actualiza sola |

## 3. Límites que siguen

- **CFDI 4.0:** guarda los datos fiscales y marca las cuentas facturables. Para timbrar hay que conectar un PAC (Facturama, SW Sapien u otro), y eso requiere contrato y certificados del negocio.
- **Delivery:** Rappi, Uber Eats y DiDi Food se capturan como canal y se calcula la comisión. No hay conexión automática porque esas plataformas solo dan acceso a socios aprobados.
- **Terminal bancaria, multisucursal e impresión ESC/POS directa:** no están. Hoy se imprime con el diálogo del navegador (80 mm).
- **Edición simultánea de la misma cuenta en dos equipos:** gana el último cambio. Las ventas en cuentas distintas sí se fusionan sin perder inventario ni repetir folios.
- **Escala:** los datos viven en un archivo JSON con respaldo diario. Va bien para un restaurante. Para una cadena con miles de cuentas diarias convendría pasar a una base de datos.
- **Marca:** antes de usar «Supremesa» comercialmente, busca el nombre en IMPI (marcanet.impi.gob.mx) y en USPTO.

## 4. Cómo se verificó

Pruebas automáticas con navegador real (Chromium):

- Flujo completo en modo local: abrir caja, comanda, cocina, cobro mixto, corte Z con diferencia $0.00 y datos que siguen después de recargar.
- 25 casos de las funciones nuevas: 2x1, tiempos, cortesía, crédito y monedero, agotados, combos, reservaciones, menú QR (incluye rechazo de pedidos inválidos y que no se expongan PINs), compras, Ctrl K, temas y celular sin desbordes.
- Sincronización entre PC y celular: folios únicos, stock correcto, trabajo sin conexión y reenvío al volver. 10 cuentas en paralelo convergen.
