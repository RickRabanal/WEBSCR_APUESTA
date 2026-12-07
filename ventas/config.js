// ===== DATOS DE VENTA: lo único que hay que editar para cambiar precios o números =====
window.VENTAS = {
  // Tu WhatsApp para recibir pedidos (9 dígitos, empieza con 9). Vacío = botones de compra en "Muy pronto".
  whatsapp: '',
  // Número Yape/Plin donde te pagan y nombre del titular que verá el cliente al pagar.
  yape: '',
  titular: '',
  // Precios en soles (pago único).
  precios: { caja: 19, fiado: 29, junta: 19, pack: 39 },
  // Opcional: links de cobro de Mercado Pago (tarjeta, Yape, etc.). Vacío = no se muestra el botón.
  mercadoPago: { caja: '', fiado: '', junta: '', pack: '' },
  // Dirección pública del sitio (termina en /).
  sitio: 'https://rickrabanal.github.io/WEBSCR_APUESTA/',
  // Límites de la versión gratis.
  gratis: { clientesFiado: 15, juntas: 1 }
};
