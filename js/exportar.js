// Documentos de la cotización (paso 7): definición común, PDF y Excel con membrete.
//
// Dos documentos con las opciones que la persona eligió y confirmó (repuestos nuevos):
// la cotización interna (costos reales, proveedor, enlace de compra y ganancia; uso interno)
// y la comercial (precio final para el cliente, sin ganancia ni proveedor).

import { resumen, dinero, r2, TIPO } from './calculo.js';
import { dataUrlImagen } from './almacen.js';
import { urlSegura } from './plataforma.js';
import { NOMBRE_TIPO } from './fuentes.js';

export const DOCUMENTOS = [
  { id: 'comercial', tipo: TIPO, modo: 'comercial', nombre: 'Cotización comercial', detalle: 'Repuestos originales nuevos', uso: 'Para el cliente' },
  { id: 'interna', tipo: TIPO, modo: 'interna', nombre: 'Cotización interna', detalle: 'Repuestos originales nuevos · costos y proveedores', uso: 'Uso interno' },
];

const LIBS = {
  jspdf: { url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', sri: 'sha512-qZvrmS2ekKPF2mSznTQsxqPgnpkI4DNTlrdUmTzrDgektczlKNRRhy5X5AAOnx5S09ydFYWWNSfcEqDTTHgtNA==', listo: () => !!(window.jspdf && window.jspdf.jsPDF) },
  autotable: { url: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js', sri: 'sha512-2/YdOMV+YNpanLCF5MdQwaoFRVbTmrJ4u4EpqS/USXAQNUDgI5uwYi6J98WVtJKcfe1AbgerygzDFToxAlOGEQ==', listo: () => !!(window.jspdf && window.jspdf.jsPDF && window.jspdf.jsPDF.API && window.jspdf.jsPDF.API.autoTable) },
  exceljs: { url: 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js', sri: 'sha512-dlPw+ytv/6JyepmelABrgeYgHI0O+frEwgfnPdXDTOIZz+eDgfW07QXG02/O8COfivBdGNINy+Vex+lYmJ5rxw==', listo: () => !!window.ExcelJS },
};
const cargas = new Map();

function cargarUna(nombre) {
  const lib = LIBS[nombre];
  if (lib.listo()) return Promise.resolve();
  if (!cargas.has(nombre)) {
    cargas.set(nombre, new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = lib.url;
      // El navegador solo ejecuta el archivo si coincide exactamente con la versión verificada.
      s.integrity = lib.sri;
      s.crossOrigin = 'anonymous';
      s.onload = () => (lib.listo() ? ok() : mal(new Error('La biblioteca no se inició.')));
      s.onerror = () => mal(new Error('No se pudo cargar el generador de archivos. Revisa tu conexión y vuelve a intentar.'));
      document.head.appendChild(s);
    }).catch((e) => { cargas.delete(nombre); throw e; }));
  }
  return cargas.get(nombre);
}

/** Carga (una sola vez) las bibliotecas de exportación. */
export async function prepararExportacion(formato) {
  if (formato === 'xlsx') { await cargarUna('exceljs'); return; }
  await cargarUna('jspdf');
  await cargarUna('autotable');
}

const sumaDias = (iso, dias) => {
  const d = new Date(iso || Date.now());
  d.setDate(d.getDate() + Number(dias || 0));
  return d;
};
const fecha = (d) => d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Arma el contenido de un documento a partir de la cotización.
 * La vista previa, el PDF y el Excel salen de esta misma definición.
 */
export function definirDocumento(cot, docId, aj) {
  const d = DOCUMENTOS.find((x) => x.id === docId) || DOCUMENTOS[0];
  const { tipo, modo } = d;
  const interna = modo === 'interna';
  const r = resumen(cot, tipo);
  const moneda = aj.moneda || '$us';
  const u = cot.unidad || {};
  const hoy = new Date();
  const validez = Number((cot.doc && cot.doc.validezDias) || aj.validezDias || 7);
  const numero = `${cot.numero}${interna ? '-I' : ''}`;
  // Si alguna opción elegida no es original (cargada a mano o de una búsqueda anterior), el documento no lo afirma.
  const conAlterno = r.lineas.some(({ linea }) => linea && /altern|aftermarket|no original|non[- ]?oem/i.test(linea.condicion || ''));
  const detalle = conAlterno ? d.detalle.replace('originales nuevos', 'nuevos') : d.detalle;

  const columnas = interna
    ? [
        { clave: 'n', titulo: 'N.º', alin: 'centro', ancho: 26 },
        { clave: 'repuesto', titulo: 'Repuesto', ancho: 150 },
        { clave: 'oem', titulo: 'Código OEM', ancho: 82, mono: true },
        { clave: 'cant', titulo: 'Cant.', alin: 'der', ancho: 32 },
        { clave: 'precio', titulo: 'Precio', alin: 'der', ancho: 62, dinero: true },
        { clave: 'envio', titulo: 'Envío', alin: 'der', ancho: 56, dinero: true },
        { clave: 'subtotal', titulo: 'Subtotal', alin: 'der', ancho: 66, dinero: true },
        { clave: 'margen', titulo: 'Margen', alin: 'der', ancho: 44 },
        { clave: 'ganancia', titulo: 'Ganancia', alin: 'der', ancho: 62, dinero: true },
        { clave: 'final', titulo: 'Precio final', alin: 'der', ancho: 68, dinero: true },
        { clave: 'proveedor', titulo: 'Proveedor', ancho: 92 },
        { clave: 'enlace', titulo: 'Enlace', ancho: 40, alin: 'centro' },
      ]
    : [
        { clave: 'n', titulo: 'N.º', alin: 'centro', ancho: 30 },
        { clave: 'repuesto', titulo: 'Repuesto', ancho: 200 },
        { clave: 'oem', titulo: 'Código OEM', ancho: 96, mono: true },
        { clave: 'cant', titulo: 'Cant.', alin: 'der', ancho: 38 },
        { clave: 'precio', titulo: 'Precio', alin: 'der', ancho: 68, dinero: true },
        { clave: 'envio', titulo: 'Envío', alin: 'der', ancho: 60, dinero: true },
        { clave: 'subtotal', titulo: 'Subtotal', alin: 'der', ancho: 76, dinero: true },
      ];

  const filas = r.lineas.map(({ n, rep, linea, calc }) => {
    const sin = !calc.tienePrecio;
    const base = {
      n,
      repuesto: rep.nombreEs || rep.nombreEn || 'Repuesto',
      repuestoEn: rep.nombreEn || '',
      oem: rep.oem || '',
      cant: calc.cant,
      sinPrecio: sin,
      // Precio cargado pero sin dato de envío: se muestra «Por cotizar», no un cero.
      envioPendiente: !sin && (linea.envio === null || linea.envio === undefined || linea.envio === ''),
      estado: linea.condicion || '',
      imagen: linea.imagen || rep.imagen || null,
    };
    if (interna) {
      return {
        ...base,
        precio: sin ? null : calc.precio,
        envio: sin ? null : calc.envio,
        subtotal: sin ? null : calc.costo,
        margen: calc.margen,
        ganancia: sin ? null : calc.ganancia,
        final: sin ? null : calc.subtotalCliente,
        proveedor: linea.proveedor || linea.plataforma || '',
        url: urlSegura(linea.url),
        verificado: !!linea.verificado,
      };
    }
    return {
      ...base,
      precio: sin ? null : calc.precioCliente,
      envio: sin ? null : calc.envioCliente,
      subtotal: sin ? null : calc.subtotalCliente,
    };
  });

  const extras = r.extras.filter((e) => e.monto > 0);
  const totales = interna
    ? [
        { rotulo: 'Repuestos', valor: r.costoRepuestos },
        { rotulo: 'Envíos', valor: r.envios },
        ...extras.map((e) => ({ rotulo: e.concepto || 'Gasto adicional', valor: e.monto })),
        { rotulo: 'Costo total', valor: r.costoTotal, medio: true },
        { rotulo: `Ganancia (margen ${r.margen} %)`, valor: r.ganancia },
        { rotulo: 'Precio final al cliente', valor: r.precioFinal, fuerte: true },
      ]
    : [
        { rotulo: 'Repuestos y envío', valor: r.subtotalCliente },
        ...extras.map((e) => ({ rotulo: e.concepto || 'Gasto adicional', valor: e.cliente })),
        { rotulo: 'Total', valor: r.precioFinal, fuerte: true },
      ];

  const ocultos = (cot.danosOcultos || []).filter((o) => !o.revisado && (o.zona || o.sospecha));
  const notas = [];
  if (interna) {
    notas.push('Documento de uso interno: muestra costos reales, proveedores y margen. No se entrega al cliente.');
    const sinVer = filas.filter((f) => !f.sinPrecio && !f.verificado).length;
    if (sinVer) notas.push(`${sinVer} precio${sinVer === 1 ? '' : 's'} sin verificar en el sitio del proveedor.`);
  } else {
    notas.push(`Repuestos ${conAlterno ? 'nuevos' : 'originales nuevos'} cotizados con proveedores de Estados Unidos.`);
    notas.push(`Cotización válida por ${validez} día${validez === 1 ? '' : 's'}, hasta el ${fecha(sumaDias(hoy, validez))}.`);
    if (aj.condiciones) notas.push(aj.condiciones);
  }
  if (r.sinPrecio) notas.push(`${r.sinPrecio} repuesto${r.sinPrecio === 1 ? '' : 's'} de la lista aún no tiene${r.sinPrecio === 1 ? '' : 'n'} precio y no suma${r.sinPrecio === 1 ? '' : 'n'} al total.`);
  const sinEnvio = filas.filter((f) => f.envioPendiente).length;
  if (sinEnvio) notas.push(`El envío de ${sinEnvio} repuesto${sinEnvio === 1 ? '' : 's'} está por cotizar y no está incluido en el total.`);
  if (cot.doc && cot.doc.notas && cot.doc.notas.trim() && !interna) notas.push(cot.doc.notas.trim());

  const datos = [
    { rotulo: 'Cliente', valor: (cot.cliente && cot.cliente.nombre) || 'Sin especificar' },
    { rotulo: 'Contacto', valor: (cot.cliente && cot.cliente.contacto) || '—' },
    { rotulo: 'Fecha', valor: fecha(hoy) },
    { rotulo: 'Unidad', valor: [u.anio, u.marca, u.modelo, u.version].filter(Boolean).join(' ') || 'Sin registrar' },
    { rotulo: 'Tipo de unidad', valor: NOMBRE_TIPO[u.tipo] || '—' },
    { rotulo: u.tipo === 'maquinaria' ? 'Número de serie' : 'VIN', valor: (cot.vin && cot.vin.valor) || '—', mono: true },
  ];

  return {
    id: d.id, tipo, modo, interna,
    titulo: `${d.nombre} · ${detalle}`,
    nombre: d.nombre,
    detalle,
    sello: interna ? 'USO INTERNO' : 'COTIZACIÓN',
    numero,
    moneda,
    empresa: aj,
    ejemplo: !!cot.ejemplo,
    datos, columnas, filas, totales, extras, notas,
    ocultos: ocultos.map((o) => ({ zona: o.zona, sospecha: o.sospecha, inspeccion: o.inspeccion })),
    resumen: r,
    incluirFotos: !(cot.doc && cot.doc.incluirFotos === false),
    fotosUnidad: (cot.fotos || []).slice(0, 6),
    archivo: `${cot.numero}_${modo}`.replace(/[^A-Za-z0-9_-]+/g, '-'),
  };
}

export function textoCelda(f, c, moneda) {
  const v = f[c.clave];
  if (c.clave === 'repuesto') return f.repuestoEn && f.repuestoEn !== f.repuesto ? `${f.repuesto}\n${f.repuestoEn}` : f.repuesto;
  if (c.clave === 'margen') return `${v} %`;
  if (c.clave === 'enlace') return f.url ? 'Abrir' : '—';
  if (c.clave === 'envio' && f.envioPendiente) return 'Por cotizar';
  if (c.dinero) return v === null || v === undefined ? (c.clave === 'precio' ? 'Sin precio' : '—') : dinero(v, moneda);
  if (c.clave === 'oem') return v || '—';
  return v === null || v === undefined || v === '' ? '—' : String(v);
}

const lineasContacto = (e) => [
  [e.direccion, e.ciudad].filter(Boolean).join(', '),
  [e.telefono, e.email].filter(Boolean).join(' · '),
  [e.web, e.nit ? `NIT ${e.nit}` : ''].filter(Boolean).join(' · '),
].filter(Boolean);

/** Imágenes del documento: fotos de repuestos (con su número de línea) y de la unidad. */
async function reunirImagenes(def) {
  if (!def.incluirFotos) return [];
  const out = [];
  for (const f of def.filas) {
    if (!f.imagen) continue;
    const img = await dataUrlImagen(f.imagen, 800);
    if (img) out.push({ ...img, pie: `N.º ${f.n} · ${f.repuesto}${f.oem ? ` · ${f.oem}` : ''}` });
  }
  let i = 0;
  for (const ref of def.fotosUnidad) {
    i += 1;
    const img = await dataUrlImagen(ref, 800);
    if (img) out.push({ ...img, pie: `Unidad · foto ${i}` });
  }
  return out;
}

// ------------------------------------------------------------------ PDF

const REEMPLAZOS = { '—': '-', '–': '-', '−': '-', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '·', '→': '>', '≥': '>=', '≤': '<=', '\u00a0': ' ' };
/** Las fuentes base del PDF solo cubren Latin-1: se sustituye lo demás. */
const T = (s) => String(s ?? '').replace(/[^\x00-\xff]/g, (c) => REEMPLAZOS[c] ?? '');

const MARINO = [11, 42, 102];

export async function generarPDF(def) {
  await prepararExportacion('pdf');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: def.interna ? 'landscape' : 'portrait', unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 36;
  const e = def.empresa;
  const imagenes = await reunirImagenes(def);
  const logo = e.logo ? await dataUrlImagen(e.logo, 400) : null;

  // Membrete
  doc.setFillColor(...MARINO);
  doc.rect(0, 0, W, 72, 'F');
  let x = M;
  if (logo) {
    const alto = 44;
    const ancho = Math.min(120, (logo.w / logo.h) * alto);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x - 2, 12, ancho + 4, alto + 4, 3, 3, 'F');
    doc.addImage(logo.url, 'JPEG', x, 14, ancho, alto);
    x += ancho + 14;
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(T(e.nombre || 'LAM GROUP IMPORT'), x, 36, { charSpace: 1 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(201, 215, 245);
  if (e.lema) doc.text(T(e.lema), x, 52);
  doc.setTextColor(219, 230, 255);
  doc.setFontSize(8.5);
  lineasContacto(e).forEach((l, i) => doc.text(T(l), W - M, 28 + i * 12, { align: 'right' }));

  let y = 72;
  if (def.ejemplo) {
    doc.setFillColor(255, 245, 214);
    doc.rect(0, y, W, 18, 'F');
    doc.setTextColor(107, 74, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('EJEMPLO DE MUESTRA: precios referenciales leídos en diciembre de 2026. No válido como oferta.', M, y + 12);
    y += 18;
  }

  // Título y sello
  y += 26;
  doc.setTextColor(...MARINO);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(T(def.nombre), M, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(68, 81, 107);
  doc.text(T(`${def.detalle} · N.º ${def.numero}`), M, y + 15);
  const sello = T(def.sello);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  const anchoSello = doc.getTextWidth(sello) + 16;
  if (def.interna) doc.setFillColor(253, 236, 234); else doc.setFillColor(230, 244, 236);
  doc.roundedRect(W - M - anchoSello, y - 11, anchoSello, 18, 3, 3, 'F');
  if (def.interna) doc.setTextColor(168, 38, 44); else doc.setTextColor(11, 107, 52);
  doc.text(sello, W - M - anchoSello / 2, y + 1.5, { align: 'center' });

  // Datos
  y += 28;
  const porFila = 3;
  const altoDatos = Math.ceil(def.datos.length / porFila) * 28 + 10;
  doc.setFillColor(243, 246, 252);
  doc.roundedRect(M, y, W - 2 * M, altoDatos, 4, 4, 'F');
  const anchoCol = (W - 2 * M - 20) / porFila;
  def.datos.forEach((d, i) => {
    const cx = M + 10 + (i % porFila) * anchoCol;
    const cy = y + 16 + Math.floor(i / porFila) * 28;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(90, 104, 132);
    doc.text(T(d.rotulo), cx, cy);
    doc.setFont(d.mono ? 'courier' : 'helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 26, 46);
    const recorte = doc.splitTextToSize(T(d.valor), anchoCol - 10)[0] || '';
    doc.text(recorte, cx, cy + 12);
  });
  y += altoDatos + 14;

  // Tabla
  const cols = def.columnas;
  const anchoBase = cols.reduce((s, c) => s + c.ancho, 0);
  const escala = (W - 2 * M) / anchoBase;
  const alin = (c) => (c.alin === 'der' ? 'right' : c.alin === 'centro' ? 'center' : 'left');
  doc.autoTable({
    startY: y,
    margin: { left: M, right: M, bottom: 46, top: 40 },
    head: [cols.map((c) => T(c.titulo))],
    body: def.filas.length
      ? def.filas.map((f) => cols.map((c) => T(textoCelda(f, c, def.moneda))))
      : [[{ content: 'Sin repuestos en esta cotización.', colSpan: cols.length, styles: { halign: 'center', textColor: [90, 104, 132] } }]],
    styles: { font: 'helvetica', fontSize: 8, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 }, textColor: [17, 26, 46], lineColor: [227, 233, 244], lineWidth: 0.5, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: MARINO, textColor: 255, fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [248, 250, 254] },
    columnStyles: Object.fromEntries(cols.map((c, i) => [i, { cellWidth: c.ancho * escala, halign: alin(c), font: c.mono ? 'courier' : 'helvetica' }])),
    didParseCell: (d) => {
      const c = cols[d.column.index];
      if (!c) return;
      if (d.section === 'head') d.cell.styles.halign = alin(c);
      if (d.section === 'body' && def.filas[d.row.index]) {
        const f = def.filas[d.row.index];
        if (c.clave === 'enlace' && f.url) d.cell.styles.textColor = [21, 80, 204];
        if (c.clave === 'final' || (!def.interna && c.clave === 'subtotal')) d.cell.styles.fontStyle = 'bold';
        if (f.sinPrecio && c.dinero) d.cell.styles.textColor = [168, 90, 5];
      }
    },
    didDrawCell: (d) => {
      const c = cols[d.column.index];
      const f = def.filas[d.row.index];
      if (d.section === 'body' && c && c.clave === 'enlace' && f && f.url) doc.link(d.cell.x, d.cell.y, d.cell.width, d.cell.height, { url: f.url });
    },
  });
  y = doc.lastAutoTable.finalY + 16;

  const salto = (alto) => {
    if (y + alto > H - 50) { doc.addPage(); y = 50; }
  };

  // Totales
  const anchoTot = 250;
  salto(def.totales.length * 16 + 18);
  def.totales.forEach((t) => {
    if (t.fuerte) {
      doc.setDrawColor(...MARINO);
      doc.setLineWidth(1.2);
      doc.line(W - M - anchoTot, y - 6, W - M, y - 6);
      y += 9;
    }
    doc.setFont('helvetica', t.fuerte || t.medio ? 'bold' : 'normal');
    doc.setFontSize(t.fuerte ? 11.5 : 9);
    if (t.fuerte) doc.setTextColor(...MARINO); else doc.setTextColor(17, 26, 46);
    doc.text(T(t.rotulo), W - M - anchoTot, y);
    doc.text(T(dinero(t.valor, def.moneda)), W - M, y, { align: 'right' });
    y += t.fuerte ? 18 : 15;
  });
  y += 8;

  // Notas e inspección
  const bloque = (titulo, lineas) => {
    if (!lineas.length) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const partes = lineas.map((l) => doc.splitTextToSize(T(`· ${l}`), W - 2 * M));
    const alto = 16 + partes.reduce((s, p) => s + p.length * 11, 0);
    salto(Math.min(alto, 120));
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(17, 26, 46);
    doc.text(T(titulo), M, y);
    y += 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(68, 81, 107);
    for (const p of partes) {
      for (const l of p) {
        if (y > H - 50) { doc.addPage(); y = 50; }
        doc.text(l, M, y);
        y += 11;
      }
    }
    y += 8;
  };
  bloque('Condiciones y notas', def.notas);
  bloque('Posibles daños ocultos sujetos a inspección física', def.ocultos.map((o) => [o.zona, o.sospecha].filter(Boolean).join(': ')));

  // Anexo de fotografías
  if (imagenes.length) {
    doc.addPage();
    y = 50;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...MARINO);
    doc.text('Fotografías', M, y);
    y += 16;
    const nCols = def.interna ? 4 : 3;
    const hueco = 12;
    const anchoCelda = (W - 2 * M - hueco * (nCols - 1)) / nCols;
    const altoImg = anchoCelda * 0.75;
    let col = 0;
    for (const img of imagenes) {
      if (y + altoImg + 26 > H - 46) { doc.addPage(); y = 50; col = 0; }
      const cx = M + col * (anchoCelda + hueco);
      const esc = Math.min(anchoCelda / img.w, altoImg / img.h);
      const w = img.w * esc, h = img.h * esc;
      doc.setFillColor(243, 246, 252);
      doc.rect(cx, y, anchoCelda, altoImg, 'F');
      doc.addImage(img.url, 'JPEG', cx + (anchoCelda - w) / 2, y + (altoImg - h) / 2, w, h);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(68, 81, 107);
      doc.text(doc.splitTextToSize(T(img.pie), anchoCelda).slice(0, 2), cx, y + altoImg + 10);
      col += 1;
      if (col >= nCols) { col = 0; y += altoImg + 30; }
    }
  }

  // Pie de página
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(227, 233, 244);
    doc.setLineWidth(0.6);
    doc.line(M, H - 32, W - M, H - 32);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(90, 104, 132);
    doc.text(T(`${e.nombre || 'LAM GROUP IMPORT'} · ${def.titulo} · N.º ${def.numero}`), M, H - 20);
    doc.text(`Página ${i} de ${paginas}`, W - M, H - 20, { align: 'right' });
  }
  return doc.output('blob');
}

// ------------------------------------------------------------------ Excel

const letra = (i) => String.fromCharCode(65 + i);

export async function generarXLSX(def) {
  await prepararExportacion('xlsx');
  const ExcelJS = window.ExcelJS;
  const wb = new ExcelJS.Workbook();
  const e = def.empresa;
  wb.creator = e.nombre || 'LAM GROUP IMPORT';
  wb.created = new Date();
  const ws = wb.addWorksheet('Cotización', {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: def.interna ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
  });
  const formatoDinero = `"${String(def.moneda).replace(/"/g, '')}" #,##0.00`;
  const cols = def.interna
    ? [['N.º', 6], ['Repuesto', 34], ['Código OEM', 18], ['Cant.', 8], ['Precio', 14], ['Envío', 13], ['Subtotal', 15], ['Margen %', 11], ['Precio final', 16], ['Ganancia', 14], ['Proveedor', 24], ['Estado', 18], ['Enlace', 12]]
    : [['N.º', 6], ['Repuesto', 40], ['Código OEM', 20], ['Cant.', 8], ['Precio', 15], ['Envío', 14], ['Subtotal', 16]];
  ws.columns = cols.map(([, width]) => ({ width }));
  const ultima = letra(cols.length - 1);
  const marino = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B2A66' } };
  const claro = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F6FC' } };
  const borde = { style: 'thin', color: { argb: 'FFE3E9F4' } };

  // Membrete
  ws.mergeCells(`A1:${ultima}1`);
  Object.assign(ws.getCell('A1'), { value: e.nombre || 'LAM GROUP IMPORT', fill: marino, font: { name: 'Calibri', size: 18, bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { vertical: 'middle', indent: 1 } });
  ws.getRow(1).height = 32;
  ws.mergeCells(`A2:${ultima}2`);
  Object.assign(ws.getCell('A2'), { value: [e.lema, ...lineasContacto(e)].filter(Boolean).join('   ·   '), fill: marino, font: { name: 'Calibri', size: 9.5, color: { argb: 'FFDBE6FF' } }, alignment: { vertical: 'middle', indent: 1 } });
  ws.getRow(2).height = 20;
  let fila = 3;
  if (def.ejemplo) {
    ws.mergeCells(`A${fila}:${ultima}${fila}`);
    Object.assign(ws.getCell(`A${fila}`), { value: 'EJEMPLO DE MUESTRA: precios referenciales leídos en diciembre de 2026. No válido como oferta.', fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF5D6' } }, font: { bold: true, size: 9, color: { argb: 'FF6B4A00' } }, alignment: { indent: 1 } });
    fila += 1;
  }
  fila += 1;
  ws.mergeCells(`A${fila}:${letra(Math.min(cols.length - 1, 4))}${fila}`);
  Object.assign(ws.getCell(`A${fila}`), { value: def.titulo, font: { size: 14, bold: true, color: { argb: 'FF0B2A66' } } });
  const cSello = ws.getCell(`${ultima}${fila}`);
  Object.assign(cSello, { value: def.sello, font: { bold: true, size: 9, color: { argb: def.interna ? 'FFA8262C' : 'FF0B6B34' } }, alignment: { horizontal: 'right' } });
  fila += 1;
  ws.getCell(`A${fila}`).value = `N.º ${def.numero}`;
  ws.getCell(`A${fila}`).font = { size: 10, color: { argb: 'FF44516B' } };
  fila += 2;
  for (const d of def.datos) {
    ws.getCell(`A${fila}`).value = d.rotulo;
    ws.getCell(`A${fila}`).font = { size: 9, color: { argb: 'FF5A6884' } };
    ws.mergeCells(`A${fila}:B${fila}`);
    ws.mergeCells(`C${fila}:${letra(Math.min(cols.length - 1, 6))}${fila}`);
    Object.assign(ws.getCell(`C${fila}`), { value: d.valor, font: { bold: true, size: 10, name: d.mono ? 'Consolas' : 'Calibri' }, alignment: { horizontal: 'left' } });
    fila += 1;
  }
  fila += 1;

  // Encabezado de la tabla
  const filaCab = fila;
  cols.forEach(([titulo], i) => {
    const c = ws.getCell(`${letra(i)}${fila}`);
    Object.assign(c, { value: titulo, fill: marino, font: { bold: true, size: 10, color: { argb: 'FFFFFFFF' } }, alignment: { vertical: 'middle', horizontal: i >= 3 && i <= 9 ? 'right' : 'left', wrapText: true } });
  });
  ws.getRow(fila).height = 22;
  fila += 1;
  const primera = fila;
  for (const f of def.filas) {
    const n = fila;
    const set = (col, value, extra = {}) => {
      const c = ws.getCell(`${col}${n}`);
      c.value = value;
      c.border = { bottom: borde };
      c.alignment = { vertical: 'top', wrapText: true, ...(extra.alignment || {}) };
      if (extra.numFmt) c.numFmt = extra.numFmt;
      if (extra.font) c.font = extra.font;
      return c;
    };
    set('A', f.n, { alignment: { horizontal: 'center' } });
    set('B', f.repuestoEn && f.repuestoEn !== f.repuesto ? `${f.repuesto}\n${f.repuestoEn}` : f.repuesto);
    set('C', f.oem || '', { font: { name: 'Consolas', size: 10 } });
    set('D', f.cant, { alignment: { horizontal: 'right' } });
    set('E', f.sinPrecio ? null : f.precio, { numFmt: formatoDinero });
    set('F', f.sinPrecio || f.envioPendiente ? null : f.envio, { numFmt: formatoDinero });
    if (def.interna) {
      set('G', { formula: `ROUND(D${n}*E${n}+F${n},2)`, result: f.subtotal || 0 }, { numFmt: formatoDinero });
      set('H', f.margen, { numFmt: '0.##" %"' });
      set('I', { formula: `ROUND(ROUND(E${n}*(1+H${n}/100),2)*D${n}+ROUND(F${n}*(1+H${n}/100),2),2)`, result: f.final || 0 }, { numFmt: formatoDinero, font: { bold: true } });
      set('J', { formula: `I${n}-G${n}`, result: f.ganancia || 0 }, { numFmt: formatoDinero });
      set('K', f.proveedor || '');
      set('L', f.estado || '');
      if (f.url) set('M', { text: 'Abrir', hyperlink: f.url }, { font: { color: { argb: 'FF1550CC' }, underline: true } });
      else set('M', '');
    } else {
      set('G', { formula: `ROUND(D${n}*E${n}+F${n},2)`, result: f.subtotal || 0 }, { numFmt: formatoDinero, font: { bold: true } });
    }
    fila += 1;
  }
  const ultimaFila = fila - 1;
  const hayFilas = ultimaFila >= primera;
  ws.autoFilter = hayFilas ? { from: { row: filaCab, column: 1 }, to: { row: ultimaFila, column: cols.length } } : undefined;
  fila += 1;

  // Totales (con fórmulas que repiten el redondeo de la app)
  const r = def.resumen;
  const colRot = def.interna ? 'H' : 'F';
  const colVal = def.interna ? 'I' : 'G';
  const total = (rotulo, valor, opciones = {}) => {
    const b = ws.getCell(`${colVal}${fila}`);
    ws.mergeCells(`${letra(colRot.charCodeAt(0) - 65 - 1)}${fila}:${colRot}${fila}`);
    const rot = ws.getCell(`${letra(colRot.charCodeAt(0) - 65 - 1)}${fila}`);
    rot.value = rotulo;
    rot.alignment = { horizontal: 'right' };
    rot.font = { bold: !!opciones.fuerte, size: opciones.fuerte ? 12 : 10, color: { argb: opciones.fuerte ? 'FF0B2A66' : 'FF111A2E' } };
    b.value = valor;
    b.numFmt = formatoDinero;
    b.font = { bold: !!opciones.fuerte || !!opciones.medio, size: opciones.fuerte ? 12 : 10, color: { argb: opciones.fuerte ? 'FF0B2A66' : 'FF111A2E' } };
    if (opciones.fuerte) { b.border = { top: { style: 'medium', color: { argb: 'FF0B2A66' } } }; rot.border = b.border; b.fill = claro; }
    const usada = fila;
    fila += 1;
    return `${colVal}${usada}`;
  };
  const rango = (col) => (hayFilas ? `${col}${primera}:${col}${ultimaFila}` : null);
  if (def.interna) {
    const cRep = total('Repuestos', rango('E') ? { formula: `SUMPRODUCT(${rango('D')},${rango('E')})`, result: r.costoRepuestos } : 0);
    const cEnv = total('Envíos', rango('F') ? { formula: `SUM(${rango('F')})`, result: r.envios } : 0);
    const celdasExtra = def.extras.map((x) => total(x.concepto || 'Gasto adicional', x.monto));
    const cCosto = total('Costo total', { formula: [cRep, cEnv, ...celdasExtra].join('+'), result: r.costoTotal }, { medio: true });
    const sumaCliente = rango('I') ? `SUM(${rango('I')})` : '0';
    const extrasCliente = def.extras.map((x, i) => (x.conMargen ? `ROUND(${celdasExtra[i]}*(1+${r.margen}/100),2)` : celdasExtra[i]));
    const cFinal = `${[sumaCliente, ...extrasCliente].join('+')}`;
    total(`Ganancia (margen ${r.margen} %)`, { formula: `${cFinal}-${cCosto}`, result: r.ganancia });
    total('Precio final al cliente', { formula: cFinal, result: r.precioFinal }, { fuerte: true });
  } else {
    const cSub = total('Repuestos y envío', rango('G') ? { formula: `SUM(${rango('G')})`, result: r.subtotalCliente } : 0);
    const celdasExtra = def.extras.map((x) => total(x.concepto || 'Gasto adicional', x.cliente));
    total('Total', { formula: [cSub, ...celdasExtra].join('+'), result: r.precioFinal }, { fuerte: true });
  }
  fila += 1;

  const bloque = (titulo, lineas) => {
    if (!lineas.length) return;
    ws.getCell(`A${fila}`).value = titulo;
    ws.getCell(`A${fila}`).font = { bold: true, size: 10 };
    fila += 1;
    for (const l of lineas) {
      ws.mergeCells(`A${fila}:${ultima}${fila}`);
      Object.assign(ws.getCell(`A${fila}`), { value: `· ${l}`, font: { size: 9.5, color: { argb: 'FF44516B' } }, alignment: { wrapText: true, vertical: 'top' } });
      ws.getRow(fila).height = Math.max(15, Math.ceil(l.length / (def.interna ? 190 : 105)) * 14);
      fila += 1;
    }
    fila += 1;
  };
  bloque('Condiciones y notas', def.notas);
  bloque('Posibles daños ocultos sujetos a inspección física', def.ocultos.map((o) => [o.zona, o.sospecha].filter(Boolean).join(': ')));

  // Hoja de fotografías
  const imagenes = await reunirImagenes(def);
  if (imagenes.length) {
    const wf = wb.addWorksheet('Fotografías', { views: [{ showGridLines: false }] });
    wf.columns = [{ width: 46 }, { width: 4 }, { width: 46 }];
    wf.getCell('A1').value = `Fotografías · ${def.numero}`;
    wf.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF0B2A66' } };
    let rf = 3;
    imagenes.forEach((img, i) => {
      const col = i % 2 === 0 ? 0 : 2;
      const esc = Math.min(320 / img.w, 240 / img.h);
      const id = wb.addImage({ base64: img.url, extension: 'jpeg' });
      wf.addImage(id, { tl: { col, row: rf - 1 }, ext: { width: Math.round(img.w * esc), height: Math.round(img.h * esc) } });
      const c = wf.getCell(`${letra(col)}${rf + 13}`);
      c.value = img.pie;
      c.font = { size: 9, color: { argb: 'FF44516B' } };
      c.alignment = { wrapText: true, vertical: 'top' };
      if (i % 2 === 1) rf += 16;
    });
  }

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export { r2 };
