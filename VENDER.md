# Cómo vender las apps (guía del vendedor)

**App principal: Caja Fácil** (`/caja-facil/`). Para mostrarla a un cliente sin que inicie sesión, usa el modo demo: `/caja-facil/?demo=1`.
Fiado Fácil y Junta Fácil quedan como "Otros servicios".

## El flujo de venta
1. **El cliente usa gratis.** En Caja Fácil, lo gratis incluye todo lo básico; PRO agrega los gráficos de varios meses y la exportación a Excel. En Fiado y Junta, cada mensaje de WhatsApp que manda la versión gratis lleva el link de la app, así que la app se promociona sola con cada cobro o recordatorio.
2. **Choca con el límite** (15 clientes en Fiado Fácil, 1 junta en Junta Fácil) o quiere quitar la publicidad. Toca **⭐ Pasar a PRO**.
3. **Página de ventas** (`/#comprar`): ve el precio y tu número Yape/Plin, paga y toca **Enviar pedido por WhatsApp**. Te llega un mensaje ya escrito con el producto, el nombre de su negocio y la captura del pago.
4. **Tú generas la licencia** en el panel de vendedor (`/vendedor/`): eliges el producto, escribes el nombre y el celular, tocas **Generar licencia** y luego **Enviar por WhatsApp**. Toma unos 20 segundos.
5. **El cliente toca el link** y su app queda en PRO al instante, sin perder sus datos.

## Panel de vendedor
- Dirección: https://rickrabanal.github.io/WEBSCR_APUESTA/vendedor/
- Entra con tu **clave de vendedor**. Guárdala en un lugar seguro y no la compartas: con ella cualquiera podría generar licencias.
- Marca "Recordar en este celular" para no escribirla cada vez.
- **Mis ventas** muestra lo vendido hoy, en el mes y en total. Puedes reenviar una licencia o exportar todo a Excel.
- Las ventas se guardan solo en ese celular. Exporta el CSV de vez en cuando.

## Cambiar precios o números
Edita `ventas/config.js` (se puede desde github.com):
- `whatsapp`: tu número para recibir pedidos. Si está vacío, la página dice "Las compras abren muy pronto".
- `yape` y `titular`: dónde te pagan y a nombre de quién.
- `precios`: en soles.
- `mercadoPago`: links de cobro opcionales, para recibir pagos con tarjeta.
- `gratis`: los límites de la versión gratis.

## Seguridad de las licencias
- Cada código lleva una firma digital. Las apps solo tienen la clave **pública**, así que pueden comprobar un código pero no inventarlo.
- La clave **privada** está en `vendedor/clave.json`, cifrada con tu clave de vendedor (PBKDF2, 600 000 iteraciones, AES-GCM). Sin tu clave, ese archivo no sirve.
- Si pierdes la clave de vendedor, se puede generar una nueva. Agrega la nueva clave pública en `ventas/licencia.js` sin borrar la antigua, para que las licencias ya vendidas sigan funcionando.
- Límite honesto: el código de las apps es público, así que alguien con conocimientos de programación podría saltarse el PRO modificando su copia. Para clientes normales (bodegas, juntas) no es un problema real.

## Lo que todavía no es automático
Confirmar que el pago llegó a tu Yape. Yape y Plin no avisan a otras apps cuando recibes dinero. Para un cobro 100 % automático se necesita una cuenta de Mercado Pago (o Culqi/Izipay) más un pequeño servidor que reciba su aviso de pago y envíe la licencia solo.

## Caja Fácil y Firebase
- Login con Google y datos en Firestore (proyecto `caja-facil-9db2d`, plan gratis Spark).
- Las reglas de seguridad están en `caja-facil/firestore.rules`. Se pegan en Firebase → Firestore → Reglas → Publicar.
- El dominio `rickrabanal.github.io` debe estar en Authentication → Configuración → Dominios autorizados.

## Pruebas
```
node ventas/test.js
node fiado-facil/test.js
node junta-facil/test.js
node caja-facil/test.js
```
