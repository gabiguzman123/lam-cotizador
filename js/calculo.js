// Cálculo de precios de una cotización. Funciones puras: no tocan el DOM ni la red.
//
// Regla de negocio (documento de LAM GROUP IMPORT, paso 6):
//   costo de la línea   = precio unitario × cantidad + envío
//   ganancia            = costo × margen %   (margen de la cotización, o el propio del repuesto)
//   precio al cliente   = costo + ganancia
// La cotización comercial muestra precio y envío ya con el margen incluido, de
// modo que el cliente nunca ve el margen. Todo se redondea a centavos por línea
// para que el documento interno y el comercial sumen exactamente lo mismo.
//
// Se cotizan solo repuestos nuevos. Cada repuesto tiene una línea con la opción de
// compra que la persona eligió; la cotización se arma recién cuando confirma su selección.

export const TIPO = 'nuevos';
export const TIPOS_COTIZACION = [TIPO];

export const r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function num(v, porDefecto = 0) {
  if (v === null || v === undefined || v === '') return porDefecto;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : porDefecto;
}

/** Margen que aplica a una línea: el propio si se fijó, si no el de la cotización. */
export function margenDeLinea(linea, margenGlobal) {
  const propio = linea && linea.margen;
  if (propio === null || propio === undefined || propio === '') return num(margenGlobal);
  return num(propio);
}

/** Calcula una línea. `rep` aporta la cantidad; `linea` precio, envío y margen propio. */
export function calcularLinea(rep, linea, margenGlobal) {
  const cant = Math.max(0, num(rep && rep.cant, 1));
  const precio = Math.max(0, num(linea && linea.precio));
  const envio = Math.max(0, num(linea && linea.envio));
  const margen = margenDeLinea(linea, margenGlobal);
  const factor = 1 + margen / 100;

  const costoRepuestos = r2(precio * cant);
  const costo = r2(costoRepuestos + envio);
  const precioCliente = r2(precio * factor);
  const envioCliente = r2(envio * factor);
  const subtotalCliente = r2(precioCliente * cant + envioCliente);

  return {
    cant, precio, envio, margen,
    margenPropio: !(linea == null || linea.margen == null || linea.margen === ''),
    costoRepuestos,          // precio × cantidad
    costo,                   // subtotal de costo: precio × cantidad + envío
    precioCliente,           // precio unitario que ve el cliente
    envioCliente,            // envío que ve el cliente
    subtotalCliente,         // subtotal que ve el cliente
    ganancia: r2(subtotalCliente - costo),
    tienePrecio: precio > 0,
  };
}

/** Líneas de una cotización, en el orden de los repuestos incluidos. */
export function lineasDe(cot, tipo) {
  const q = (cot.cotizaciones && cot.cotizaciones[tipo]) || {};
  const lineas = q.lineas || {};
  const margen = num(q.margen);
  const out = [];
  let n = 0;
  for (const rep of cot.repuestos || []) {
    if (rep.incluir === false) continue;
    const linea = lineas[rep.id] || {};
    if (linea.incluir === false) continue;
    n += 1;
    out.push({ n, rep, linea, calc: calcularLinea(rep, linea, margen) });
  }
  return out;
}

/** Gastos adicionales (transporte, impuestos, otros) con su importe al cliente. */
export function extrasDe(cot, tipo) {
  const q = (cot.cotizaciones && cot.cotizaciones[tipo]) || {};
  const margen = num(q.margen);
  return (q.extras || []).map((e) => {
    const monto = Math.max(0, num(e.monto));
    const conMargen = !!e.conMargen;
    const cliente = r2(monto * (conMargen ? 1 + margen / 100 : 1));
    return { ...e, monto, conMargen, cliente, ganancia: r2(cliente - monto) };
  });
}

/** Totales de la cotización con las opciones elegidas. */
export function resumen(cot, tipo = TIPO) {
  const q = (cot.cotizaciones && cot.cotizaciones[tipo]) || {};
  const lineas = lineasDe(cot, tipo);
  const extras = extrasDe(cot, tipo);
  const suma = (arr, f) => r2(arr.reduce((s, x) => s + f(x), 0));

  const costoRepuestos = suma(lineas, (l) => l.calc.costoRepuestos);
  const envios = suma(lineas, (l) => l.calc.envio);
  const subtotalCosto = r2(costoRepuestos + envios);
  const subtotalCliente = suma(lineas, (l) => l.calc.subtotalCliente);
  const gananciaRepuestos = r2(subtotalCliente - subtotalCosto);

  const extrasCosto = suma(extras, (e) => e.monto);
  const extrasCliente = suma(extras, (e) => e.cliente);
  const gananciaExtras = r2(extrasCliente - extrasCosto);

  const costoTotal = r2(subtotalCosto + extrasCosto);
  const ganancia = r2(gananciaRepuestos + gananciaExtras);
  const precioFinal = r2(subtotalCliente + extrasCliente);

  return {
    tipo,
    margen: num(q.margen),
    lineas, extras,
    items: lineas.length,
    conPrecio: lineas.filter((l) => l.calc.tienePrecio).length,
    sinPrecio: lineas.filter((l) => !l.calc.tienePrecio).length,
    costoRepuestos, envios, subtotalCosto,
    subtotalCliente, gananciaRepuestos,
    extrasCosto, extrasCliente, gananciaExtras,
    costoTotal, ganancia, precioFinal,
    margenEfectivo: costoTotal > 0 ? r2((ganancia / costoTotal) * 100) : 0,
  };
}

/** Orden de ofertas: `gratis` = envío gratis primero y luego menor total; `total` = menor total. */
export function ordenarOfertas(ofertas, criterio = 'gratis') {
  const total = (o) => (o.precio == null ? Infinity : num(o.precio) + (o.envio == null ? 0 : num(o.envio)));
  const clase = (o) => {
    if (o.precio == null) return 3;               // sin precio publicado
    if (o.envioGratis || num(o.envio, -1) === 0) return 0;
    if (o.envio == null) return 2;                // envío por cotizar
    return 1;
  };
  return [...(ofertas || [])].sort((a, b) => {
    const ca = clase(a), cb = clase(b);
    if (criterio === 'gratis') {
      if (ca !== cb) return ca - cb;
    } else {
      // Menor total, pero un envío sin cotizar no puede ganarle a un total conocido.
      const sa = ca >= 2 ? ca - 1 : 0, sb = cb >= 2 ? cb - 1 : 0;
      if (sa !== sb) return sa - sb;
    }
    const ta = total(a), tb = total(b);
    if (ta !== tb) return ta - tb;
    return ca - cb;
  });
}

export function mejorOferta(ofertas, criterio = 'gratis') {
  const orden = ordenarOfertas(ofertas, criterio).filter((o) => o.precio != null && num(o.precio) > 0);
  return orden[0] || null;
}

// ------------------------------------------------------------------ selección

/** Un repuesto ya tiene opción elegida cuando su línea tiene precio. */
export const tienePrecio = (linea) => !!linea && num(linea.precio) > 0;

function huella(texto) {
  let h = 5381;
  for (let i = 0; i < texto.length; i += 1) h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Huella de lo elegido: cambia si cambia un precio, un envío, una cantidad o la lista de repuestos. */
export function firmaSeleccion(cot, tipo = TIPO) {
  const lineas = ((cot.cotizaciones || {})[tipo] || {}).lineas || {};
  const partes = [];
  for (const rep of cot.repuestos || []) {
    if (rep.incluir === false) continue;
    const l = lineas[rep.id] || {};
    if (l.incluir === false) continue;
    partes.push([rep.id, num(rep.cant, 1), num(l.precio), l.envio === null || l.envio === undefined || l.envio === '' ? 'x' : num(l.envio)].join(':'));
  }
  return `${partes.length}-${huella(partes.join('|'))}`;
}

/**
 * Estado de la selección de opciones de compra.
 * `confirmada` solo vale mientras nada de lo elegido cambie después de confirmar.
 */
export function seleccion(cot, tipo = TIPO) {
  const q = (cot.cotizaciones || {})[tipo] || {};
  const lineas = q.lineas || {};
  const repuestos = (cot.repuestos || []).filter((r) => r.incluir !== false);
  const dentro = repuestos.filter((r) => !(lineas[r.id] && lineas[r.id].incluir === false));
  const faltan = dentro.filter((r) => !tienePrecio(lineas[r.id]));
  const completa = dentro.length > 0 && faltan.length === 0;
  const c = q.confirmada && typeof q.confirmada === 'object' ? q.confirmada : null;
  const confirmada = !!(c && completa && c.firma === firmaSeleccion(cot, tipo));
  return {
    total: repuestos.length,
    dentro: dentro.length,
    fuera: repuestos.length - dentro.length,
    elegidos: dentro.length - faltan.length,
    faltan,
    completa,
    confirmada,
    cambio: !!(c && !confirmada),   // se confirmó, pero después cambió algo
    fecha: c ? c.fecha : null,
  };
}

/** El porcentaje de ganancia se escribe a mano: vacío significa que todavía no se definió. */
export function margenDefinido(cot, tipo = TIPO) {
  const m = ((cot.cotizaciones || {})[tipo] || {}).margen;
  return !(m === null || m === undefined || m === '');
}

/** La cotización se puede generar: selección confirmada y ganancia escrita. */
export const cotizacionLista = (cot, tipo = TIPO) => seleccion(cot, tipo).confirmada && margenDefinido(cot, tipo);

/** Formato de dinero: "$us 1,270.00". */
export function dinero(n, moneda = '$us') {
  const v = num(n);
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? '−' : ''}${moneda} ${s}`;
}

export function porcentaje(n) {
  const v = num(n);
  return `${(Math.round(v * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 })} %`;
}
