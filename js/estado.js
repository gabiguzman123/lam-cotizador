// Estado de la interfaz: vista actual, cotización abierta y avisos.

import * as almacen from './almacen.js';
import { idCorto } from './plataforma.js';
import { resumen, seleccion, margenDefinido, cotizacionLista, TIPO } from './calculo.js';
import { useReducer, useEffect } from './ui.js';

export const VISTAS = ['panel', 'cotizaciones', 'cotizacion', 'proveedores', 'ajustes'];

export const ui = {
  vista: 'panel',
  paso: 1,
  cot: null,          // copia de trabajo de la cotización abierta
  busqueda: '',
  menu: false,
  tostadas: [],
  modal: null,
  ia: { disponible: false, pendiente: true, imagenes: null, webSearch: false },
};

const oyentes = new Set();
let programado = false;
let version = 0;

export function avisar() {
  version += 1;
  if (programado) return;
  programado = true;
  queueMicrotask(() => {
    programado = false;
    for (const f of oyentes) f();
  });
}

/** Vuelve a dibujar el componente cuando cambia el estado o el almacén. */
export function useEstado() {
  const [, forzar] = useReducer((x) => x + 1, 0);
  const vista = version;
  useEffect(() => {
    oyentes.add(forzar);
    // Un cambio entre el dibujo y la suscripción no debe perderse.
    if (version !== vista) forzar();
    return () => oyentes.delete(forzar);
  }, []);
  return ui;
}

/** Enlaza el almacén con la interfaz. Se llama una vez al arrancar. */
export function conectarAlmacen() {
  return almacen.suscribir(() => { reconciliar(); avisar(); });
}

export function poner(parcial) {
  Object.assign(ui, parcial);
  avisar();
}

export function tostada(msg, tono = '') {
  const id = idCorto('t');
  ui.tostadas = [...ui.tostadas, { id, msg, tono }].slice(-3);
  avisar();
  setTimeout(() => cerrarTostada(id), tono === 'mal' ? 9000 : 5000);
}

export function cerrarTostada(id) {
  ui.tostadas = ui.tostadas.filter((t) => t.id !== id);
  avisar();
}

/** Pide confirmación antes de una acción que no se puede deshacer. */
export function confirmar({ titulo, texto, etiqueta = 'Confirmar', peligro = false, accion }) {
  ui.modal = { tipo: 'confirmar', titulo, texto, etiqueta, peligro, accion };
  avisar();
}

export function cerrarModal() {
  ui.modal = null;
  avisar();
}

// ------------------------------------------------------------------ navegación

export function irA(vista) {
  if (!VISTAS.includes(vista)) vista = 'panel';
  ui.vista = vista;
  ui.menu = false;
  try {
    if (location.hash.slice(1) !== vista) history.replaceState(null, '', `#${vista}`);
  } catch { /* la vista sigue aunque no cambie la dirección */ }
  const c = document.querySelector('.contenido');
  if (c) c.scrollTop = 0;
  avisar();
}

export function abrirCotizacion(id, paso) {
  const cot = almacen.cotizacion(id);
  if (!cot) { tostada('Esa cotización ya no existe.', 'mal'); return; }
  ui.cot = ponerAlDia(structuredClone(cot));
  ui.paso = paso || cot.paso || 1;
  try { sessionStorage.setItem('lam.abierta', id); } catch { /* sin memoria de sesión */ }
  irA('cotizacion');
}

const extrasBase = () => [
  { id: idCorto('x'), concepto: 'Transporte', monto: 0, conMargen: false },
  { id: idCorto('x'), concepto: 'Impuestos', monto: 0, conMargen: false },
  { id: idCorto('x'), concepto: 'Otros costos', monto: 0, conMargen: false },
];

/** Deja una línea sin opción elegida (conserva las opciones encontradas). */
export function quitarEleccion(linea) {
  Object.assign(linea, { precio: null, envio: null, proveedor: '', plataforma: '', url: '', condicion: '', disponibilidad: '', imagenUrl: '', verificado: false, origen: '', elegida: null });
}

/**
 * Pone al día una cotización guardada con una versión anterior, cuando había dos cotizaciones
 * (usados y nuevos), la ganancia venía puesta y la primera oferta se elegía sola.
 * Ahora elegir cada opción y escribir la ganancia son decisiones de la persona.
 */
export function ponerAlDia(cot) {
  cot.cotizaciones = cot.cotizaciones || {};
  let q = cot.cotizaciones[TIPO];
  if (!q) q = cot.cotizaciones[TIPO] = { margen: null, extras: extrasBase(), lineas: {}, busqueda: { fecha: null, fuentes: [], avisos: [] } };
  q.lineas = q.lineas || {};
  q.extras = q.extras || [];
  if (q.confirmada === undefined) {
    q.confirmada = null;
    q.margen = null;
    for (const l of Object.values(q.lineas)) {
      if (l && l.origen === 'ia' && !l.verificado && !l.elegida) quitarEleccion(l);
    }
  }
  // Solo se cotizan originales: las opciones alternas que quedaron guardadas dejan de ofrecerse.
  // Si una ya estaba elegida se conserva, rotulada, para que la persona decida si la cambia.
  for (const l of Object.values(q.lineas)) {
    if (l && Array.isArray(l.ofertas) && l.ofertas.some((o) => o.tipo === 'alterno')) {
      l.ofertas = l.ofertas.filter((o) => o.tipo !== 'alterno' || (l.precio > 0 && l.elegida === o.id));
    }
  }
  return cot;
}

export function cotizacionVacia() {
  const aj = almacen.ajustes();
  const ahora = new Date().toISOString();
  return {
    id: idCorto('c'),
    numero: almacen.siguienteNumero(),
    creada: ahora,
    actualizada: ahora,
    ejemplo: false,
    paso: 1,
    cliente: { nombre: '', contacto: '' },
    unidad: { tipo: 'auto', marca: '', modelo: '', version: '', anio: '' },
    vin: { valor: '', decod: null },
    fotos: [],
    descripcionDanos: '',
    investigacion: { estado: 'pendiente', profundidad: 'profunda', fecha: null, resumen: '', fuentes: [], avisos: [], pendientes: [], webSearch: null, llamadas: 0 },
    repuestos: [],
    danosOcultos: [],
    // Una sola cotización, de repuestos nuevos. El porcentaje de ganancia empieza vacío:
    // se escribe a mano después de confirmar la selección de opciones.
    cotizaciones: {
      [TIPO]: { margen: null, extras: extrasBase(), lineas: {}, busqueda: { fecha: null, fuentes: [], avisos: [] }, confirmada: null },
    },
    doc: { validezDias: aj.validezDias, notas: '', incluirFotos: true },
  };
}

export function nuevaCotizacion() {
  const cot = almacen.guardarCotizacion(cotizacionVacia(), { ya: true });
  ui.cot = structuredClone(cot);
  ui.paso = 1;
  try { sessionStorage.setItem('lam.abierta', cot.id); } catch { /* sin memoria de sesión */ }
  irA('cotizacion');
}

export function duplicarCotizacion(id) {
  const base = almacen.cotizacion(id);
  if (!base) return;
  const copia = structuredClone(base);
  const ahora = new Date().toISOString();
  Object.assign(copia, { id: idCorto('c'), numero: almacen.siguienteNumero(), creada: ahora, actualizada: ahora, ejemplo: false });
  // Las fotos pertenecen a la original: la copia empieza sin ellas para no compartir archivos.
  copia.fotos = [];
  for (const r of copia.repuestos || []) delete r.imagen;
  for (const q of Object.values(copia.cotizaciones || {})) {
    for (const l of Object.values((q && q.lineas) || {})) delete l.imagen;
    // Los precios de la copia hay que volver a revisarlos: la selección queda sin confirmar.
    if (q) q.confirmada = null;
  }
  almacen.guardarCotizacion(copia, { ya: true });
  tostada(`Se creó la copia ${copia.numero} (sin fotos).`);
  abrirCotizacion(copia.id, 1);
}

/** Aplica un cambio a la cotización abierta y lo guarda. */
export function actualizarCot(cambio) {
  if (!ui.cot) return;
  const c = structuredClone(ui.cot);
  cambio(c);
  ui.cot = almacen.guardarCotizacion(c);
  avisar();
}

export function irPaso(n) {
  const paso = Math.min(7, Math.max(1, n));
  ui.paso = paso;
  if (ui.cot && ui.cot.paso !== paso) {
    const c = structuredClone(ui.cot);
    c.paso = paso;
    ui.cot = almacen.guardarCotizacion(c);
  }
  const cont = document.querySelector('.contenido');
  if (cont) cont.scrollTop = 0;
  avisar();
}

/** Si otro dispositivo cambió la cotización abierta y aquí no hay nada pendiente, se toma la nueva. */
function reconciliar() {
  if (!ui.cot) return;
  const remota = almacen.cotizacion(ui.cot.id);
  if (!remota) return;
  if (almacen.hayCambiosPendientes(ui.cot.id)) return;
  if (String(remota.actualizada || '') > String(ui.cot.actualizada || '')) ui.cot = ponerAlDia(structuredClone(remota));
}

// ------------------------------------------------------------------ derivados

export const ETAPAS = [
  { id: 'registro', nombre: 'Registro', clase: 'c1', paso: 1 },
  { id: 'identificacion', nombre: 'Identificación', clase: 'c2', paso: 4 },
  { id: 'cotizacion', nombre: 'Cotización', clase: 'c3', paso: 5 },
  { id: 'documentos', nombre: 'Documentos listos', clase: 'c4', paso: 7 },
];

export function etapaDe(cot) {
  const tieneRepuestos = (cot.repuestos || []).some((r) => r.incluir !== false);
  if (tieneRepuestos) return cotizacionLista(cot) ? 'documentos' : 'cotizacion';
  if ((cot.fotos || []).length || (cot.descripcionDanos || '').trim() || (cot.vin && cot.vin.valor)) return 'identificacion';
  return 'registro';
}

/** Estado de cada paso del asistente para la cotización dada. */
export function progreso(cot) {
  const u = cot.unidad || {};
  const incluidos = (cot.repuestos || []).filter((r) => r.incluir !== false);
  const r = resumen(cot);
  const s = seleccion(cot);
  const conMargen = margenDefinido(cot);
  return [
    { n: 1, titulo: 'Unidad', hecho: !!(u.marca && u.modelo && u.anio), nota: u.marca ? `${u.marca} ${u.modelo || ''}`.trim() : 'Tipo, marca y año' },
    { n: 2, titulo: 'VIN', hecho: !!(cot.vin && cot.vin.valor && cot.vin.decod && cot.vin.decod.valido), nota: cot.vin && cot.vin.valor ? cot.vin.valor : 'Número de serie' },
    { n: 3, titulo: 'Fotos', hecho: (cot.fotos || []).length > 0, nota: `${(cot.fotos || []).length} foto${(cot.fotos || []).length === 1 ? '' : 's'}` },
    { n: 4, titulo: 'Identificación', hecho: incluidos.length > 0, nota: incluidos.length ? `${incluidos.length} repuesto${incluidos.length === 1 ? '' : 's'}` : 'Repuestos y códigos OEM' },
    { n: 5, titulo: 'Opciones', hecho: s.confirmada, nota: s.confirmada ? 'Selección confirmada' : s.elegidos ? `${s.elegidos} de ${s.dentro} elegidos` : 'Elegir y confirmar' },
    { n: 6, titulo: 'Ganancia', hecho: s.confirmada && conMargen, nota: conMargen ? `${r.margen} %` : 'Porcentaje a mano' },
    { n: 7, titulo: 'Documentos', hecho: false, nota: 'PDF y Excel' },
  ];
}
