# Junta Fácil — organiza tu junta o pandero

Micro app web (PWA) para organizar **juntas / panderos**, el ahorro en grupo que se usa en todo el Perú.
Resuelve las peleas de siempre: quién pagó, a quién le toca, en qué fecha y cuánto se recaudó.

## Qué hace
- Crea una junta con cuota (S/), frecuencia semanal, quincenal o mensual y la fecha de la primera entrega.
- Agrega participantes y **sortea los turnos al azar** (o los ordena a mano).
- Calcula la fecha de cada turno y respeta el fin de mes (31 ene → 28 feb → 31 mar).
- Lleva una lista de quién pagó en cada turno, con barra de avance y monto recaudado.
- Tiene un botón **💬 Recordar** que envía por WhatsApp un mensaje de cobro con el número Yape/Plin.
- Tiene un botón **Enviar calendario al grupo** que comparte por WhatsApp todos los turnos con sus fechas.
- Cuando ya hay pagos, bloquea cambios de participantes y orden, para que nadie se mueva de turno.
- Permite indicar si el que cobra también paga su cuota ese turno.
- Funciona sin internet, se instala en el celular y tiene copia de seguridad.

## Probar
```
cd junta-facil
python3 -m http.server 8000   # abre http://localhost:8000
node test.js                  # pruebas
```

## Cómo generar ingresos (realista, sin garantías)
- Ofrécela a organizadoras de juntas en mercados, trabajos y grupos de vecinos.
- Cobra S/ 10–20 por configurar la junta y enviar el calendario al grupo, o S/ 5 al mes por llevarla tú.
- Puedes venderla junto con **Fiado Fácil** a la misma bodega o mercado.

Los datos se guardan solo en el celular de la organizadora. Recomiéndale descargar la copia después de cada turno.
