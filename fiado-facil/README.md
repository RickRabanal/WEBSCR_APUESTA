# Fiado Fácil — cuaderno digital de fiados para bodegas

Micro app web (PWA) para bodegas, puestos de mercado y negocios de barrio en Lima que venden "al fiado".
Reemplaza el cuaderno de papel: anota quién debe cuánto y cobra por WhatsApp con un clic, con tu número Yape/Plin.

## Qué hace
- Clientes con saldo y **total por cobrar** del negocio, ordenados por deuda.
- Botones **+ Fiado** y **− Pagó** con detalle opcional ("2 panes, 1 leche").
- **Cobrar por WhatsApp**: abre el chat con un mensaje ya escrito (monto + número Yape/Plin).
- Funciona **sin internet**, se instala en el celular como app y no necesita servidor ni base de datos.
- Copia de seguridad (descargar y restaurar) y exportación a Excel (CSV).
- Los montos se calculan en céntimos, así que no hay errores de redondeo.

## Probar en tu PC
```
cd fiado-facil
python3 -m http.server 8000
# abre http://localhost:8000
node test.js   # pruebas
```

## Publicarla gratis (5 minutos)
1. **Netlify Drop**: entra a app.netlify.com/drop y arrastra la carpeta `fiado-facil`. Te da un link https.
2. O **GitHub Pages**: Settings → Pages → rama `main`, y abre `/fiado-facil/`.
3. En el celular abre el link y, desde el menú del navegador, elige "Agregar a pantalla de inicio".

## Cómo generar ingresos con esto (realista)
No hay ganancias garantizadas: depende de cuántos negocios visites y convenzas. Un plan concreto:
- **Instalación en persona**: S/ 20–40 por bodega. Instalas la app, configuras el nombre y el Yape, y pasas los clientes del cuaderno.
- **Versión personalizada** (logo, color y nombre de la bodega): S/ 50–80.
- **Soporte mensual** (copia de seguridad semanal y ayuda): S/ 10–15 al mes.
- Empieza por tu cuadra o mercado. Muéstrales el botón de WhatsApp: cobrar sin tener que pedir la plata en persona es lo que más convence.
- Si cobras S/ 30 y haces 5 instalaciones al día, son S/ 150. Es un ejemplo, no una promesa.

## Importante
Los datos se guardan **solo en el celular** donde se usa. Si se borran los datos del navegador o se cambia de celular, se pierden si no hay copia.
Recomienda descargar la copia cada semana (Ajustes → Descargar copia).
