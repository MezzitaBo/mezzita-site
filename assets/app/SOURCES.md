# Captures of the app (assets/app)

All from the public demo (`https://mezzita.com/demo/?rubro=pizzeria&abrir=1`, «Pizzería La Esquina», Plan Crece, light
theme, «Datos de ejemplo»), made by `tools/shot-app.js` on 2026-12-17. No client, no staging, no `app.mezzita.com`.
Cropped to the app: no demo-page bars, no address bar, no plan price. The team-side shots drop the app's top bar
(venue name plus the seat's person). The people in the images are the demo's invented staff and customers (first names
or sample names); no phone number, no bank name (the sample QR says «QR de ejemplo») and no client appears.
Phone files are 780 px wide (390 at 2x), tablet 1600, desktop 2000, except `mesa-menu`, which is 390 px wide (made in an earlier pass at 1x). Format WebP, each at most 120 KB.

| File | Seat | Route | Shows |
|---|---|---|---|
| `whatsapp-chat` | guest, WhatsApp | demo guest chat | scripted sample chat that ends with an order confirmed by the customer |
| `whatsapp-tablero` | owner, desktop | `/whatsapp` (Tablero) | counters and the columns «En conversación» |
| `whatsapp-quien-responde` | owner | `/whatsapp` (Conversaciones, one chat) | the «IA / Persona» switch, «Responde: Persona» |
| `menu-web` | guest | public menu page | «La carta», categories, search, first pizzas |
| `menu-web-articulo` | guest | menu page, tap an item | Margarita with sizes, half and half |
| `menu-web-checkout` | guest | «Confirma tu pedido» | pickup or delivery, name, optional WhatsApp |
| `pedido-estado` | guest | «Mis pedidos» after «Ya pagué» | order card, steps, sample QR, «La caja está revisando tu pago» |
| `mesa-menu` | guest, table QR | menu page with the table link (390 px wide) | «Estás en Mesa 1: pide desde aquí» |
| `pedido-nuevo` | waiter | `/pos` new order | carta with two items added and the order bar |
| `pedido-opciones` | waiter | `/pos` new order, item with options | Margarita: variant, half and half, border, extras |
| `cocina` | kitchen, tablet layout | `/kds` | «Barra y cocina» cards with «Por persona / Todos» |
| `cobrar-formas` | cashier | `/pay/<order>` | payment forms: cash, verified QR, card, own QR, courtesy |
| `cobrar-qr` | cashier | `/pay/<order>` | the same screen with «QR verificado» chosen (the demo never shows a full-screen QR) |
| `pagos-por-verificar` | cashier | `/pagos` | one web payment waiting: «Confirmar pago» / «No llegó» |
| `caja-cierre` | cashier | `/shift` «Cerrar caja» | expected per form of payment, per channel, counted cash |
| `caja-abrir` | cashier | `/shift` after closing | «Caja cerrada, cuadra» and the «Abrir caja» form |
| `compra` | owner | `/inventory` Compras | register a purchase |
| `conteo` | owner | `/inventory` Conteo | count: «Debería haber» per supply |
| `stock` | owner | `/inventory` Stock | stock per supply |
| `finanzas` | owner | `/finanzas` | monthly summary, real profit |
| `empleados` | owner | `/staff` | staff with role and commission |
| `reporte-descuentos` | owner | `/reports` Descuentos | discount report and «Quién dio descuentos» |
| `en-vivo` | owner, phone | `/dashboard` | «En vivo», real profit card |
| `en-vivo-desktop` | owner, desktop | `/dashboard` | the same with the side menu and the 7-day chart |
| `articulos` | owner | `/catalog` | items with price and «Disponible» switch |
| `articulo-editar` | owner | `/catalog`, «Editar Margarita» | edit dialog: photo, color, description |

## Not captured (the pages fall back to the pending placeholder)

- `mesa-cuenta`: the guest's table bill screen was not found in the demo in the time available.
- `pedidos-por-confirmar`: the screen only exists while a WhatsApp order waits for the cashier; the demo's scripted order was already accepted in the shared sandbox.
- `mesas-plano`: the capture reached the settings page instead of the live floor plan; dropped, not shipped.
