// Investigación con IA (pasos 4 y 5).
//
// Paso 4 — investigación profunda, en fases encadenadas:
//   1. Análisis visual: Claude mira las fotos y lista piezas dañadas y daños ocultos probables.
//   2. Catálogos OEM: varias búsquedas web en paralelo, una por grupo de piezas, para hallar
//      el código original en diagramas y catálogos publicados.
//   3. Revisión de completitud: qué falta para dejar la unidad operativa.
//   4. Verificación cruzada: segunda fuente para lo que quedó sin confirmar.
// Paso 5 — búsqueda de opciones de compra de repuestos NUEVOS en EE. UU., por lotes de piezas:
//   al menos tres opciones por repuesto, cada una con tienda, precio, envío, enlace y foto si la hay.
//   Aquí no se elige nada: la persona elige una opción por repuesto y confirma su selección.
//
// Dentro de Claude cada llamada usa la cuenta de quien mira la página. Fuera de Claude usa
// el proveedor que la persona conectó con su propia clave (ver conexion.js).

import { enClaude, usarConLimite, urlSegura, idCorto, dominio } from './plataforma.js';
import { capacidadPropia } from './conexion.js';
import { fuentesPara, NOMBRE_TIPO } from './fuentes.js';

export const PROFUNDIDADES = {
  rapida: { nombre: 'Rápida', detalle: 'Fotos y una ronda de catálogos', lote: 6, revision: false, verificacion: false, nivel: 'default' },
  estandar: { nombre: 'Estándar', detalle: 'Agrega revisión de piezas faltantes', lote: 4, revision: true, verificacion: false, nivel: 'default' },
  profunda: { nombre: 'Profunda', detalle: 'Agrega una segunda fuente por cada código', lote: 3, revision: true, verificacion: true, nivel: 'complex' },
};

const FATALES = new Set([
  'not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed', 'rate_limited', 'session_expired', 'cancelled', 'images_unavailable',
  // con clave propia: errores que se repetirían igual en cada consulta
  'clave_invalida', 'sin_saldo', 'sin_cuota', 'sin_permiso', 'modelo_no_disponible', 'sin_conexion', 'solicitud_invalida',
]);

const COPIA = {
  not_granted: 'No se dio permiso para usar Claude en esta página. Puedes cargar los repuestos a mano.',
  sampling_disabled: 'Claude no está disponible para esta cuenta u organización.',
  not_declared: 'Esta página ya no tiene acceso a Claude.',
  capability_disabled: 'Claude no está disponible en esta vista.',
  capability_removed: 'Claude no está disponible en esta vista.',
  rate_limited: 'Se alcanzó el límite de uso de Claude. Espera unos minutos y vuelve a intentar.',
  session_expired: 'Tu sesión venció. Vuelve a iniciar sesión en Claude y repite la acción.',
  image_rejected: 'Una foto no se pudo procesar. Usa JPG, PNG o WebP de menos de 20 MB.',
  images_unavailable: 'Esta vista no puede enviar fotos a Claude.',
  refused: 'Claude no pudo procesar este contenido. Cambia la descripción o las fotos e intenta de nuevo.',
  empty_completion: 'Claude no devolvió una respuesta. Intenta con menos piezas a la vez.',
  invalid_json: enClaude
    ? 'La IA respondió, pero no en el formato que el cotizador necesita, incluso al repetir la consulta. Vuelve a intentar.'
    : 'La IA respondió, pero no en el formato que el cotizador necesita, incluso al repetir la consulta. Vuelve a intentar; si se repite, elige otro modelo en Ajustes.',
  prompt_too_large: 'Hay demasiada información para una sola consulta. Reduce la descripción o el número de piezas.',
  upstream_error: 'Hubo una falla temporal del servicio. Vuelve a intentar.',
};

export function mensajeError(e) {
  if (!e) return 'Ocurrió un error.';
  if (e.mensaje) return e.mensaje; // error de un proveedor con clave propia, ya redactado
  if (e.code === 'rate_limited' && e.reason === 'usage_limit') return 'Alcanzaste el límite de uso de tu plan de Claude. Vuelve a intentar más tarde.';
  if (e.code && COPIA[e.code]) return COPIA[e.code];
  if (e.code) return COPIA.upstream_error;
  return e.message || 'Ocurrió un error.';
}

/** Qué puede hacer la IA en esta vista. No gasta uso ni pide permiso. */
export async function capacidadIA(espera = 12000) {
  if (!enClaude) return capacidadPropia();
  const sample = await usarConLimite('sample', espera);
  if (!sample) return { disponible: false, pendiente: sample === undefined, imagenes: null, webSearch: false };
  let lim = null;
  try { lim = await sample.limits(); } catch { /* sin límites declarados */ }
  return {
    disponible: true,
    pendiente: false,
    sample,
    imagenes: (lim && lim.images) || null,
    webSearch: !!(lim && lim.webSearch),
    niveles: (lim && lim.modelTiers) || ['default', 'complex', 'quick'],
  };
}

// ------------------------------------------------------------------ utilidades

const esObjeto = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const jsonONada = (s) => { try { return JSON.parse(s); } catch { return undefined; } };

/** Posición donde cierra la llave o el corchete que abre en `i` (respeta las comillas), o -1. */
function cierreDe(t, i) {
  let nivel = 0;
  let enCadena = false;
  for (let k = i; k < t.length; k++) {
    const c = t[k];
    if (enCadena) {
      if (c === '\\') k++;
      else if (c === '"') enCadena = false;
    } else if (c === '"') enCadena = true;
    else if (c === '{' || c === '[') nivel++;
    else if (c === '}' || c === ']') {
      nivel--;
      if (nivel === 0) return k;
    }
  }
  return -1;
}

/** Tramos de una respuesta que podrían ser el JSON pedido, del más amplio al más acotado. */
function tramosJson(t) {
  const out = [];
  const ver = (s) => {
    const x = String(s || '').trim();
    if (x && !out.includes(x)) out.push(x);
  };
  ver(t);
  for (const m of t.matchAll(/```[a-z]*\s*([\s\S]*?)```/gi)) ver(m[1]);
  // La respuesta puede traer texto alrededor, incluso con corchetes: se prueba desde cada apertura.
  const finLlave = t.lastIndexOf('}');
  const finCorchete = t.lastIndexOf(']');
  let vistas = 0;
  for (let i = 0; i < t.length && vistas < 16; i++) {
    const c = t[i];
    if (c !== '{' && c !== '[') continue;
    vistas += 1;
    const fin = c === '{' ? finLlave : finCorchete;
    if (fin > i) ver(t.slice(i, fin + 1));
    const cierre = cierreDe(t, i);
    if (cierre > i && cierre !== fin) ver(t.slice(i, cierre + 1));
  }
  return out;
}

const SIGUE_VALOR = /^(?:["{[\-0-9]|true|false|null)/;

/**
 * Corrige los descuidos más comunes de un modelo al escribir JSON: comillas sin escapar dentro
 * de un texto (18"), saltos de línea dentro de un texto, comas colgantes y escapes que no existen.
 */
function repararJson(s) {
  let out = '';
  let enCadena = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (!enCadena) {
      if (c === '"') enCadena = true;
      else if (c === ',') {
        let k = i + 1;
        while (k < s.length && /\s/.test(s[k])) k++;
        if (s[k] === '}' || s[k] === ']') continue; // coma colgante
      }
      out += c;
      continue;
    }
    if (c === '\\') {
      const sig = s[i + 1];
      if (sig !== undefined && '"\\/bfnrtu'.includes(sig)) out += c + sig;
      else if (sig !== undefined) out += sig; // escape que JSON no admite (\' por ejemplo)
      i += 1;
      continue;
    }
    if (c === '"') {
      let k = i + 1;
      while (k < s.length && /\s/.test(s[k])) k++;
      const sig = s[k];
      let cierra = sig === undefined || sig === '}' || sig === ']' || sig === ':';
      if (sig === ',') {
        let m = k + 1;
        while (m < s.length && /\s/.test(s[m])) m++;
        cierra = m >= s.length || s[m] === '}' || s[m] === ']' || SIGUE_VALOR.test(s.slice(m, m + 5));
      }
      if (cierra) { enCadena = false; out += c; } else out += '\\"';
      continue;
    }
    if (c === '\n') out += '\\n';
    else if (c === '\t') out += '\\t';
    else if (c >= ' ') out += c;
  }
  return out;
}

/**
 * De un JSON que llegó cortado conserva lo que quedó completo: corta en el último elemento
 * entero de una lista (o en el último campo del objeto principal) y cierra lo que quedó abierto.
 */
function cerrarJsonCortado(s) {
  const pila = [];
  let enCadena = false;
  let corte = -1;
  let cierres = '';
  const anotar = (pos) => { corte = pos; cierres = [...pila].reverse().join(''); };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (enCadena) {
      if (c === '\\') i++;
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') enCadena = true;
    else if (c === '{') pila.push('}');
    else if (c === '[') pila.push(']');
    else if (c === '}' || c === ']') {
      pila.pop();
      if (!pila.length) return s.slice(0, i + 1);
      if (pila[pila.length - 1] === ']' || pila.length === 1) anotar(i + 1);
    } else if (c === ',' && (pila[pila.length - 1] === ']' || pila.length === 1)) anotar(i);
  }
  return corte > 0 ? s.slice(0, corte) + cierres : null;
}

/**
 * Extrae el objeto JSON de una respuesta, aunque venga con texto alrededor, en un bloque de
 * código o con descuidos de formato.
 * @param {string} texto
 * @param {object} [o]
 * @param {string[]} [o.claves]   el objeto debe traer al menos una de estas claves
 * @param {boolean} [o.tolerante] acepta también una respuesta cortada y rescata la parte completa
 */
export function extraerJson(texto, { claves = null, tolerante = false } = {}) {
  const t = String(texto || '').replace(/^\uFEFF/, '').trim();
  const sirve = (v) => (claves ? esObjeto(v) && claves.some((k) => k in v) : !!v && typeof v === 'object');
  const tramos = tramosJson(t);
  // Una respuesta que es solo una lista, sin el objeto que la envuelve, se toma como la primera
  // clave esperada. No vale una lista interior de un objeto que no se pudo leer.
  const soloLista = !!claves && /^(?:```[a-z]*\s*)?\[/i.test(t);
  let listaSuelta = null;
  for (const arreglar of [(s) => s, repararJson]) {
    for (const s of tramos) {
      const v = jsonONada(arreglar(s));
      if (sirve(v)) return v;
      if (soloLista && !listaSuelta && Array.isArray(v) && v.length && v.every(esObjeto)) listaSuelta = v;
    }
  }
  if (listaSuelta) return { [claves[0]]: listaSuelta };
  if (tolerante) {
    let vistas = 0;
    for (let i = t.indexOf('{'); i >= 0 && vistas < 4; i = t.indexOf('{', i + 1)) {
      vistas += 1;
      const cerrado = cerrarJsonCortado(repararJson(t.slice(i)));
      const v = cerrado ? jsonONada(cerrado) : undefined;
      if (sirve(v)) return v;
    }
  }
  const err = new Error('invalid_json');
  err.code = 'invalid_json';
  err.text = t;
  throw err;
}

const txt = (v, max = 400) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const numero = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const unoDe = (v, lista, def) => (lista.includes(String(v || '').toLowerCase()) ? String(v).toLowerCase() : def);
const oemLimpio = (v) => txt(v, 40).toUpperCase().replace(/^(N\/A|NA|NONE|NULL|DESCONOCIDO|NO ENCONTRADO|-+|—+)$/i, '');

async function enParalelo(items, n, fn) {
  const res = new Array(items.length);
  let i = 0;
  const obrero = async () => {
    while (i < items.length) {
      const k = i++;
      res[k] = await fn(items[k], k);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(n, items.length)) }, obrero));
  return res;
}

function trocear(lista, n) {
  const out = [];
  for (let i = 0; i < lista.length; i += n) out.push(lista.slice(i, i + n));
  return out;
}

function agregarFuentes(destino, nuevas) {
  for (const f of nuevas || []) {
    const url = urlSegura(f.url);
    if (!url || destino.some((x) => x.url === url)) continue;
    destino.push({ url, titulo: txt(f.titulo || f.title || dominio(url), 140) });
  }
}

/** Una consulta a Claude. Devuelve texto y fuentes web citadas. */
async function preguntar(cap, prompt, { imagenes, web, nivel, signal, forzar, alEsperar, fotosWeb } = {}) {
  const opts = {};
  if (signal) opts.signal = signal;
  if (forzar) opts.cache = false;
  if (nivel && (!cap.niveles || cap.niveles.includes(nivel))) opts.modelTier = nivel;
  if (imagenes && imagenes.length) opts.images = imagenes;
  if (web && cap.webSearch) opts.webSearch = true;
  if (cap.propia) opts.json = true; // todas las consultas piden un objeto JSON
  if (cap.propia && alEsperar) opts.alEsperar = alEsperar;
  if (cap.propia && fotosWeb && opts.webSearch) opts.webImages = true; // fotos junto con los resultados, si el proveedor las da
  const r = await cap.sample(prompt, opts);
  const fuentes = [];
  agregarFuentes(fuentes, (r && r.sources) || []);
  return { texto: (r && r.text) || '', truncado: !!(r && r.truncated), fuentes, imagenes: (r && Array.isArray(r.images) && r.images) || [] };
}

const REFUERZO = `

IMPORTANTE: una respuesta anterior a esta misma consulta no se pudo leer. Responde únicamente con el objeto JSON, sin texto antes ni después y sin bloque de código. Dentro de los textos no uses comillas dobles (para medidas escribe la palabra pulgadas) ni saltos de línea.`;

/**
 * Consulta que espera un objeto JSON. Si la respuesta no se puede leer, repite la consulta una
 * vez; como último recurso rescata la parte completa de una respuesta que llegó cortada.
 * @param {function} pedir   (prompt, opts) => {texto, truncado, fuentes}
 * @returns {Promise<{j: object, parcial: boolean}>}
 */
async function consultarJson(pedir, prompt, opts, { claves, log = () => {}, que = 'Consulta' } = {}) {
  const leer = (r, tolerante) => {
    try { return extraerJson(r.texto, { claves, tolerante }); } catch { return null; }
  };
  const primera = await pedir(prompt, opts);
  let j = leer(primera, false);
  if (j) return { j, parcial: false };
  if (primera.truncado) {
    j = leer(primera, true);
    if (j) { log(`${que}: la respuesta llegó cortada; se usa la parte completa.`); return { j, parcial: true }; }
  }
  log(`${que}: la respuesta no llegó en el formato pedido. Se repite la consulta.`);
  const segunda = await pedir(prompt + REFUERZO, { ...opts, forzar: true });
  j = leer(segunda, false);
  if (j) return { j, parcial: false };
  for (const r of [segunda, primera]) {
    j = leer(r, true);
    if (j) { log(`${que}: la respuesta llegó cortada; se usa la parte completa.`); return { j, parcial: true }; }
  }
  log(`${que}: no se pudo leer la respuesta (${segunda.texto.length} caracteres${segunda.truncado ? ', cortada' : ''}). Empieza así: ${txt(segunda.texto, 260) || '(vacía)'}`);
  const err = new Error('invalid_json');
  err.code = 'invalid_json';
  err.text = segunda.texto;
  throw err;
}

const avisoEspera = (cap, seg) => `${cap.proveedor || 'La IA'} pidió esperar ${seg} s por su límite de solicitudes. La consulta se reintenta sola.`;

const AVISO_CORTADA = 'llegó cortada y se usó solo la parte completa: puede faltar algún dato. Repite la consulta o complétalo a mano.';

export function descripcionUnidad(cot, { paraWeb = false } = {}) {
  const u = cot.unidad || {};
  let v = (cot.vin && cot.vin.valor) || '';
  // En las consultas con búsqueda web el texto puede llegar a buscadores externos:
  // de un VIN se envía solo la parte que describe el modelo, no el número de la unidad.
  if (paraWeb && v.length === 17) v = `${v.slice(0, 11)}****** (serie de la unidad omitida)`;
  const partes = [
    `- Tipo: ${NOMBRE_TIPO[u.tipo] || 'Vehículo'}`,
    `- Marca: ${txt(u.marca, 60) || 'sin dato'}`,
    `- Modelo: ${txt(u.modelo, 60) || 'sin dato'}`,
    `- Versión: ${txt(u.version, 80) || 'sin dato'}`,
    `- Año de fabricación: ${txt(u.anio, 8) || 'sin dato'}`,
    `- ${u.tipo === 'maquinaria' ? 'Número de serie / PIN' : 'VIN'}: ${v || 'sin dato'}`,
  ];
  const d = cot.vin && cot.vin.decod;
  if (d && (d.fabricante || d.pais || d.anio)) {
    partes.push(`- Lectura local del VIN: fabricante ${d.fabricante || 's/d'}, país de ensamble ${d.pais || 's/d'}, año modelo ${d.anio || 's/d'}, planta (pos. 11) ${d.planta || 's/d'}`);
  }
  return partes.join('\n');
}

const titulo = (cot) => {
  const u = cot.unidad || {};
  return [u.anio, u.marca, u.modelo, u.version].filter(Boolean).join(' ');
};

function pistaFuentes(cot, clase) {
  const lista = fuentesPara(cot.unidad || {}, clase).slice(0, 10).map((f) => f.dominio);
  return lista.length ? lista.join(', ') : 'catálogos oficiales del fabricante';
}

// ------------------------------------------------------------------ prompts

function promptVision(cot, fotos, desde) {
  const lista = fotos.map((f, i) => `${desde + i + 1}. [${f.catNombre}]${f.nota ? ' ' + txt(f.nota, 200) : ''}`).join('\n');
  return `Eres perito en daños de vehículos y especialista en catálogos de repuestos originales. Trabajas para una importadora que compra repuestos en Estados Unidos.

UNIDAD
${descripcionUnidad(cot)}

DESCRIPCIÓN DEL DAÑO SEGÚN EL CLIENTE
${txt(cot.descripcionDanos, 1500) || '(sin descripción)'}

FOTOGRAFÍAS ADJUNTAS, EN ESTE ORDEN
${lista || '(sin fotografías: trabaja solo con la descripción)'}

TAREA
Identifica todos los repuestos que hay que reemplazar para dejar la unidad completamente operativa.

REGLAS
- Lista cada pieza dañada que se vea en las fotos o que la descripción mencione. Una fila por pieza; si son dos lados, dos filas.
- "lado": "izquierdo" es el del conductor con volante a la izquierda (LH en inglés), "derecho" el del acompañante (RH). Usa "centro" o "n/a" cuando no aplique.
- Agrega como piezas de tipo "soporte", "tornilleria", "clip" o "accesorio" lo que necesariamente acompaña al reemplazo (soportes, guías, absorbedores, grapas, emblemas) y enlázalas con "padre" al "ref" de la pieza principal.
- No escribas códigos OEM en este paso: se buscan después en los catálogos.
- Lo que no se ve pero es probable por la zona del golpe va en "danos_ocultos", no en "repuestos".
- "confianza" es un número entre 0 y 1: qué tan seguro es que la pieza debe reemplazarse.
- Si las fotos no permiten ver algo, dilo en "pendientes".

Responde solo con un objeto JSON, sin texto alrededor, con esta forma:
{"resumen":"dos o tres frases sobre el daño","repuestos":[{"ref":"p1","nombre_es":"Capó","nombre_en":"Hood panel","grupo":"Carrocería frontal","lado":"centro","tipo":"principal","padre":null,"accion":"reemplazar","cantidad":1,"dano":"qué se ve dañado","fotos":[1],"confianza":0.9}],"danos_ocultos":[{"zona":"Radiador y condensador","sospecha":"qué podría estar dañado","motivo":"por qué se sospecha","inspeccion":"qué revisar físicamente","prioridad":"alta"}],"pendientes":["dato que falta"]}

Valores permitidos: tipo = principal | soporte | tornilleria | clip | accesorio | otro. accion = reemplazar | reparar | inspeccionar. prioridad = alta | media | baja.`;
}

function promptCatalogo(cot, piezas, conWeb) {
  const lista = piezas.map((p) => ({ id: p.id, nombre_es: p.nombreEs, nombre_en: p.nombreEn, lado: p.lado, cantidad: p.cant, dano: p.dano }));
  return `Eres especialista en catálogos electrónicos de repuestos (EPC). ${conWeb
    ? 'Usa la búsqueda web para consultar los diagramas y catálogos originales publicados en internet y encontrar el número de parte ORIGINAL DE FÁBRICA (OEM) de cada repuesto.'
    : 'No tienes búsqueda web en esta consulta: responde solo con lo que sabes con certeza y marca todo como "por_verificar".'}

UNIDAD
${descripcionUnidad(cot, { paraWeb: true })}

CATÁLOGOS RECOMENDADOS PARA ESTA UNIDAD
${pistaFuentes(cot, 'catalogo')}

REPUESTOS A INVESTIGAR
${JSON.stringify(lista)}

PARA CADA REPUESTO
1. Busca el diagrama o ilustración del catálogo donde aparece y el número OEM exacto para esta unidad (año, versión, motor y mercado). Prueba consultas como "${titulo(cot)} <nombre en inglés> OEM part number".
2. Anota supersesiones y números alternos (por color, por lado o por fecha de producción).
3. Compatibilidad: "confirmada" si un catálogo lo lista para este año y versión o para este VIN; "probable" si coincide la generación pero falta confirmar versión u opción; "por_verificar" en cualquier otro caso. Explica qué debe revisar el comprador.
4. Lista los accesorios, soportes, tornillos, grapas y componentes complementarios que el diagrama muestra como necesarios para instalarlo, con su número OEM cuando aparezca.
5. Nunca inventes un número. Si ningún resultado lo respalda, deja "oem" vacío y explica en "nota_compatibilidad" qué buscar.
6. "fuente_url" y "diagrama_url" deben ser direcciones https tomadas tal cual de los resultados.

Responde solo con un objeto JSON, sin texto alrededor:
{"repuestos":[{"id":"igual al recibido","oem":"53301-02320","oem_alternos":["..."],"nombre_catalogo":"nombre en el catálogo","diagrama_url":"https://...","fuente_url":"https://...","fuente":"sitio consultado","compatibilidad":"confirmada","nota_compatibilidad":"qué verificar","confianza":0.8,"complementarios":[{"nombre_es":"Grapa de parachoques","nombre_en":"Bumper cover retainer clip","oem":"...","cantidad":6,"tipo":"clip","nota":"..."}]}]}

Valores permitidos: compatibilidad = confirmada | probable | por_verificar. tipo = soporte | tornilleria | clip | accesorio | otro.`;
}

function promptRevision(cot, repuestos, ocultos) {
  const lista = repuestos.map((p) => ({ nombre_es: p.nombreEs, nombre_en: p.nombreEn, lado: p.lado, oem: p.oem, tipo: p.tipo, cantidad: p.cant }));
  return `Eres jefe de taller y perito de colisión. Revisa si la lista de repuestos alcanza para dejar la unidad completamente operativa.

UNIDAD
${descripcionUnidad(cot)}

DESCRIPCIÓN DEL DAÑO
${txt(cot.descripcionDanos, 1500) || '(sin descripción)'}

REPUESTOS YA IDENTIFICADOS
${JSON.stringify(lista)}

DAÑOS OCULTOS SOSPECHADOS HASTA AHORA
${JSON.stringify(ocultos.map((o) => ({ zona: o.zona, sospecha: o.sospecha })))}

TAREA
1. "faltantes": piezas que casi con seguridad hacen falta y no están en la lista (por ejemplo absorbedor y refuerzo cuando se cambia el parachoques, bisagras cuando se cambia el capó, fluidos y abrazaderas cuando se cambia el radiador). No repitas lo que ya está. Máximo 8.
2. "danos_ocultos": lista final de daños no visibles que requieren inspección física antes de comprar, sin repetir.
3. "resumen": tres o cuatro frases para el cotizador: qué se identificó, qué falta confirmar y qué riesgo hay.
4. "advertencias": puntos que el comprador debe verificar (lado, color, sensores, versión).

Responde solo con un objeto JSON, sin texto alrededor:
{"resumen":"...","faltantes":[{"nombre_es":"...","nombre_en":"...","grupo":"...","lado":"centro","tipo":"principal","cantidad":1,"motivo":"por qué hace falta"}],"danos_ocultos":[{"zona":"...","sospecha":"...","motivo":"...","inspeccion":"...","prioridad":"alta"}],"advertencias":["..."]}`;
}

function promptVerificacion(cot, piezas) {
  const lista = piezas.map((p) => ({ id: p.id, nombre_en: p.nombreEn, lado: p.lado, oem: p.oem, fuente_anterior: dominio(p.fuenteUrl) || p.fuenteNombre || '' }));
  return `Eres auditor de catálogos de repuestos. Usa la búsqueda web para verificar cada número OEM en una segunda fuente independiente de la anterior, o para encontrarlo si viene vacío.

UNIDAD
${descripcionUnidad(cot, { paraWeb: true })}

CATÁLOGOS RECOMENDADOS
${pistaFuentes(cot, 'catalogo')}

NÚMEROS A VERIFICAR
${JSON.stringify(lista)}

PARA CADA UNO
- Busca el número exacto entre comillas junto con la marca y el modelo. Confirma que corresponde a esa pieza, a ese lado y a este año y versión.
- Si la segunda fuente muestra otro número (supersesión o error), indícalo en "oem_correcto".
- Si "oem" venía vacío, busca el número y devuélvelo en "oem_correcto".
- No inventes números ni direcciones.

Responde solo con un objeto JSON, sin texto alrededor:
{"verificaciones":[{"id":"igual al recibido","coincide":true,"oem_correcto":"","fuente_url":"https://...","fuente":"sitio","compatibilidad":"confirmada","nota":"qué se confirmó o qué falta"}]}

Valores permitidos: compatibilidad = confirmada | probable | por_verificar.`;
}

export const MIN_OPCIONES = 3;   // opciones de compra que se buscan, como mínimo, por repuesto
const MAX_OPCIONES = 5;

function promptOfertas(cot, piezas, conWeb, { ampliar = false, conocidas = {} } = {}) {
  const lista = piezas.map((p) => ({
    id: p.id, nombre_en: p.nombreEn, nombre_es: p.nombreEs, oem: p.oem, oem_alternos: p.oemAlt || [], lado: p.lado, cantidad: p.cant,
    ...(ampliar && (conocidas[p.id] || []).length ? { ya_encontradas: conocidas[p.id] } : {}),
  }));
  return `Eres comprador de repuestos para una importadora. ${conWeb ? 'Usa la búsqueda web.' : 'No tienes búsqueda web en esta consulta: no puedes dar precios vigentes; devuelve listas de ofertas vacías.'}

Busca opciones de compra vigentes de repuestos ORIGINALES NUEVOS, en tiendas y vendedores ubicados en Estados Unidos. La importadora va a comparar las opciones de cada repuesto y elegir una, así que necesita varias y bien descritas.

SOLO NUEVOS. Nunca incluyas repuestos usados, de desarme (used, pre-owned, salvage, recycled), reacondicionados (refurbished, remanufactured), de exhibición (open box) ni "para repuesto". Si una publicación no deja claro que la pieza es nueva, descártala.

SOLO ORIGINALES. Únicamente piezas genuinas de fábrica (OEM, de la marca del vehículo), con el número de parte exacto o su supersesión. Nunca incluyas piezas alternas: aftermarket, equivalentes, genéricas, réplicas ni "replacement" de otras marcas, aunque tengan certificación CAPA o NSF. Si una publicación no deja claro que la pieza es original, descártala. No completes la lista con alternos.

DÓNDE BUSCAR: ${pistaFuentes(cot, 'nuevos')}, otros concesionarios de la marca con tienda en línea y minoristas de piezas genuinas. En eBay y Amazon, solo publicaciones en condición "New" que digan que la pieza es genuina de la marca.
${ampliar ? `
AMPLÍA LA BÚSQUEDA: una búsqueda anterior dejó estos repuestos con menos de ${MIN_OPCIONES} opciones. Prueba con el nombre de la pieza más el año y el modelo, con los números alternos y en concesionarios y tiendas de piezas genuinas distintos de los de "ya_encontradas". No repitas esas publicaciones y sigue buscando solo originales nuevos.
` : ''}
UNIDAD
${descripcionUnidad(cot, { paraWeb: true })}

REPUESTOS
${JSON.stringify(lista)}

REGLAS
- Entrega al menos ${MIN_OPCIONES} opciones por repuesto y hasta ${MAX_OPCIONES}, cada una de una tienda o vendedor distinto, de menor a mayor costo total (precio + envío).
- Solo publicaciones que aparezcan en los resultados de la búsqueda. Copia el precio como figura, en dólares. Si el resultado no muestra precio, usa null y dilo en "nota".
- "tienda" es el sitio donde se compra (eBay, Amazon, Kia Parts Now…). "vendedor" es el vendedor dentro de ese sitio; si no se ve, deja "". No escribas frases como "no especificado".
- "envio_usd": costo de envío dentro de EE. UU.; 0 si es gratis; null si el sitio lo calcula al pagar.
- "url": dirección https exacta de la publicación o de la página del producto, tal como aparece en el resultado. No armes direcciones.
- "imagen_url": dirección https directa de la foto del producto, solo si la viste en el resultado o en la página. Si no la viste, deja "". No inventes direcciones de imágenes.
- "tipo": "original" si la publicación es de una pieza genuina de la marca. Si dudas de que lo sea, pon "alterno": esas se descartan.
- Si de verdad no existen ${MIN_OPCIONES} opciones originales nuevas, devuelve las que haya y explica en "nota" qué se buscó. Es mejor entregar menos opciones que incluir una que no sea original.

Responde solo con un objeto JSON, sin texto alrededor:
{"repuestos":[{"id":"igual al recibido","nota":"","ofertas":[{"tienda":"Kia Parts Now","vendedor":"","titulo":"título de la publicación","tipo":"original","marca":"marca de la pieza","numero_parte":"número que muestra la publicación","precio_usd":120.5,"precio_lista_usd":null,"envio_usd":0,"envio_gratis":true,"condicion":"nuevo original","compatibilidad":"qué confirma que le queda","disponibilidad":"en stock","url":"https://...","imagen_url":"","nota":""}]}]}

Valores permitidos: tipo = original | alterno.`;
}

// ------------------------------------------------------------------ normalización

const TIPOS_PIEZA = ['principal', 'soporte', 'tornilleria', 'clip', 'accesorio', 'otro'];
const COMPAT = ['confirmada', 'probable', 'por_verificar'];

function nuevaPieza(p, extra = {}) {
  return {
    id: idCorto('r'),
    nombreEs: txt(p.nombre_es, 120) || txt(p.nombre_en, 120) || 'Repuesto',
    nombreEn: txt(p.nombre_en, 120),
    oem: oemLimpio(p.oem),
    oemAlt: [],
    cant: Math.max(1, Math.round(numero(p.cantidad) || 1)),
    grupo: txt(p.grupo, 60),
    lado: txt(p.lado, 20).toLowerCase(),
    tipo: unoDe(p.tipo, TIPOS_PIEZA, 'principal'),
    padre: null,
    accion: unoDe(p.accion, ['reemplazar', 'reparar', 'inspeccionar'], 'reemplazar'),
    dano: txt(p.dano || p.motivo || p.nota, 300),
    compat: { estado: 'por_verificar', nota: '' },
    confianza: Math.min(1, Math.max(0, numero(p.confianza) ?? 0.5)),
    diagramaUrl: '', fuenteUrl: '', fuenteNombre: '',
    verificaciones: 0,
    fotos: Array.isArray(p.fotos) ? p.fotos.map((n) => Math.round(numero(n) || 0)).filter((n) => n > 0).slice(0, 12) : [],
    origen: 'ia',
    sugerido: false,
    incluir: true,
    ...extra,
  };
}

function nuevoOculto(o) {
  return {
    id: idCorto('o'),
    zona: txt(o.zona, 100) || 'Zona por inspeccionar',
    sospecha: txt(o.sospecha, 300),
    motivo: txt(o.motivo, 300),
    inspeccion: txt(o.inspeccion, 300),
    prioridad: unoDe(o.prioridad, ['alta', 'media', 'baja'], 'media'),
    revisado: false,
  };
}

const clavePieza = (p) => `${(p.nombreEn || p.nombreEs).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${p.lado || ''}`;

function fundirPiezas(lista) {
  const vistos = new Map();
  for (const p of lista) {
    const k = clavePieza(p);
    const previo = vistos.get(k);
    if (!previo) { vistos.set(k, p); continue; }
    previo.confianza = Math.max(previo.confianza, p.confianza);
    previo.fotos = [...new Set([...previo.fotos, ...p.fotos])];
    if (!previo.dano && p.dano) previo.dano = p.dano;
  }
  return [...vistos.values()];
}

function fundirOcultos(lista) {
  const vistos = new Map();
  for (const o of lista) {
    const k = o.zona.toLowerCase().replace(/[^a-záéíóúñ0-9]+/g, ' ').trim();
    if (!vistos.has(k)) vistos.set(k, o);
  }
  return [...vistos.values()];
}

/** Orden final: cada pieza principal seguida de sus complementarios. */
export function ordenarPiezas(lista) {
  const hijos = new Map();
  for (const p of lista) {
    if (p.padre) {
      if (!hijos.has(p.padre)) hijos.set(p.padre, []);
      hijos.get(p.padre).push(p);
    }
  }
  const ids = new Set(lista.map((p) => p.id));
  const out = [];
  for (const p of lista) {
    if (p.padre && ids.has(p.padre)) continue;
    out.push(p);
    for (const h of hijos.get(p.id) || []) out.push(h);
  }
  return out;
}

// ------------------------------------------------------------------ paso 4

/**
 * Investigación profunda de repuestos.
 * @param {object} p
 * @param {object} p.cot           cotización (unidad, vin, descripción)
 * @param {Array}  p.fotos         [{blob, catNombre, nota}]
 * @param {object} p.cap           resultado de capacidadIA()
 * @param {string} p.profundidad   rapida | estandar | profunda
 * @param {function} p.emitir      recibe eventos de progreso
 * @param {AbortSignal} p.signal
 */
export async function investigar({ cot, fotos = [], cap, profundidad = 'profunda', emitir = () => {}, signal, forzar = false }) {
  const cfg = PROFUNDIDADES[profundidad] || PROFUNDIDADES.profunda;
  const fuentes = [];
  const avisos = [];
  let llamadas = 0;
  const fase = (id, estado, detalle = '') => emitir({ tipo: 'fase', id, estado, detalle });
  const log = (msg) => emitir({ tipo: 'log', msg });
  const alEsperar = (seg) => log(avisoEspera(cap, seg));
  const consulta = async (prompt, opts) => {
    llamadas += 1;
    const r = await preguntar(cap, prompt, { signal, forzar, alEsperar, ...opts });
    agregarFuentes(fuentes, r.fuentes);
    if (r.fuentes.length) emitir({ tipo: 'fuentes', lista: [...fuentes] });
    return r;
  };

  if (!cap.webSearch) {
    avisos.push('Esta vista no ofrece búsqueda web: los códigos OEM provienen de la memoria del modelo y todos quedan por verificar.');
  }

  // ---- 1. Análisis visual
  fase('vision', 'en_curso', fotos.length ? `${fotos.length} foto${fotos.length === 1 ? '' : 's'}` : 'Solo descripción');
  let piezas = [];
  let ocultos = [];
  let resumen = '';
  const pendientes = [];
  const conFotos = fotos.length > 0 && !!cap.imagenes;
  if (fotos.length && !cap.imagenes) {
    avisos.push(cap.propia
      ? 'El envío de fotos a la IA está apagado o el modelo no las admite: la identificación se hizo solo con la descripción escrita.'
      : 'Esta vista no puede enviar fotos a Claude: la identificación se hizo solo con la descripción escrita.');
  }
  const maxFotos = conFotos ? Math.max(1, cap.imagenes.maxCount || 4) : 0;
  const lotes = conFotos ? trocear(fotos, maxFotos) : [[]];
  let desde = 0;
  let lotesLeidos = 0;
  let falloVision = null;
  for (let i = 0; i < lotes.length; i++) {
    const lote = lotes[i];
    const tramo = lote.length ? `las fotos ${desde + 1} a ${desde + lote.length}` : 'la descripción';
    if (lotes.length > 1) log(`Analizando fotos ${desde + 1} a ${desde + lote.length} de ${fotos.length}`);
    let j;
    try {
      const leido = await consultarJson(consulta, promptVision(cot, lote, desde), { imagenes: lote.map((f) => f.blob), nivel: cfg.nivel }, { claves: ['repuestos', 'danos_ocultos', 'resumen'], log, que: `Análisis de ${tramo}` });
      j = leido.j;
      if (leido.parcial) avisos.push(`La respuesta del análisis de ${tramo} ${AVISO_CORTADA}`);
    } catch (e) {
      // Si falla un grupo de fotos se sigue con los demás; solo se detiene si no se pudo leer ninguno.
      if (!e || FATALES.has(e.code) || lotes.length === 1) throw e;
      falloVision = e;
      avisos.push(`No se pudieron analizar ${tramo}. ${mensajeError(e)}`);
      desde += lote.length;
      continue;
    }
    lotesLeidos += 1;
    const mapaRef = new Map();
    const nuevas = (Array.isArray(j.repuestos) ? j.repuestos : []).slice(0, 40).map((p) => {
      const n = nuevaPieza(p);
      mapaRef.set(String(p.ref || ''), n.id);
      n._padreRef = p.padre ? String(p.padre) : null;
      return n;
    });
    for (const n of nuevas) {
      n.padre = n._padreRef ? mapaRef.get(n._padreRef) || null : null;
      delete n._padreRef;
      if (n.tipo === 'principal') n.padre = null;
    }
    piezas.push(...nuevas);
    ocultos.push(...(Array.isArray(j.danos_ocultos) ? j.danos_ocultos : []).slice(0, 15).map(nuevoOculto));
    if (j.resumen) resumen = resumen ? `${resumen} ${txt(j.resumen, 600)}` : txt(j.resumen, 600);
    for (const p of Array.isArray(j.pendientes) ? j.pendientes : []) pendientes.push(txt(p, 200));
    desde += lote.length;
  }
  if (!lotesLeidos && falloVision) throw falloVision;
  piezas = fundirPiezas(piezas);
  ocultos = fundirOcultos(ocultos);
  fase('vision', 'lista', `${piezas.length} pieza${piezas.length === 1 ? '' : 's'} identificada${piezas.length === 1 ? '' : 's'}`);
  emitir({ tipo: 'parcial', repuestos: ordenarPiezas(piezas), danosOcultos: ocultos, resumen });

  if (!piezas.length) {
    fase('catalogos', 'omitida', 'Sin piezas que buscar');
    return { resumen: resumen || 'No se identificaron piezas dañadas con la información disponible.', repuestos: [], danosOcultos: ocultos, fuentes, avisos, pendientes, llamadas, webSearch: cap.webSearch };
  }

  // ---- 2. Catálogos OEM (búsquedas en paralelo, una por grupo de piezas)
  const investigarLotes = async (lista, idFase) => {
    const porGrupo = [...lista].sort((a, b) => String(a.grupo).localeCompare(String(b.grupo)));
    const grupos = trocear(porGrupo, cfg.lote);
    let hechos = 0;
    fase(idFase, 'en_curso', `0 de ${grupos.length} búsquedas`);
    await enParalelo(grupos, 2, async (grupo) => {
      log(`Catálogos: ${grupo.map((p) => p.nombreEs).join(', ')}`);
      try {
        const nombres = grupo.map((p) => p.nombreEs).join(', ');
        const { j, parcial } = await consultarJson(consulta, promptCatalogo(cot, grupo, cap.webSearch), { web: true, nivel: 'default' }, { claves: ['repuestos'], log, que: `Catálogos (${nombres})` });
        if (parcial) avisos.push(`La respuesta de catálogos para ${nombres} ${AVISO_CORTADA}`);
        for (const it of Array.isArray(j.repuestos) ? j.repuestos : []) {
          const p = grupo.find((x) => x.id === String(it.id));
          if (!p) continue;
          const oem = oemLimpio(it.oem);
          if (oem) p.oem = oem;
          p.oemAlt = (Array.isArray(it.oem_alternos) ? it.oem_alternos : []).map(oemLimpio).filter(Boolean).filter((x) => x !== p.oem).slice(0, 5);
          p.diagramaUrl = urlSegura(it.diagrama_url);
          p.fuenteUrl = urlSegura(it.fuente_url) || p.diagramaUrl;
          p.fuenteNombre = txt(it.fuente, 80) || dominio(p.fuenteUrl);
          const estado = unoDe(it.compatibilidad, COMPAT, 'por_verificar');
          p.compat = {
            estado: !p.oem || !cap.webSearch ? 'por_verificar' : estado,
            nota: [txt(it.nombre_catalogo, 120), txt(it.nota_compatibilidad, 300)].filter(Boolean).join(' · '),
          };
          if (p.oem && p.fuenteUrl) p.verificaciones = 1;
          const c = numero(it.confianza);
          if (c !== null) p.confianza = Math.min(1, Math.max(0, c));
          for (const comp of (Array.isArray(it.complementarios) ? it.complementarios : []).slice(0, 8)) {
            const n = nuevaPieza({ ...comp, grupo: p.grupo, lado: p.lado, tipo: unoDe(comp.tipo, TIPOS_PIEZA, 'accesorio') === 'principal' ? 'accesorio' : comp.tipo }, { padre: p.id });
            if (n.tipo === 'principal') n.tipo = 'accesorio';
            n.fuenteUrl = p.fuenteUrl;
            n.fuenteNombre = p.fuenteNombre;
            n.diagramaUrl = p.diagramaUrl;
            n.compat = { estado: n.oem && cap.webSearch ? 'probable' : 'por_verificar', nota: txt(comp.nota, 200) };
            if (!piezas.some((x) => (n.oem && x.oem === n.oem) || clavePieza(x) === clavePieza(n))) piezas.push(n);
          }
        }
      } catch (e) {
        if (e && FATALES.has(e.code)) throw e;
        avisos.push(`No se pudo consultar el catálogo para: ${grupo.map((p) => p.nombreEs).join(', ')}. ${mensajeError(e)}`);
      }
      hechos += 1;
      fase(idFase, 'en_curso', `${hechos} de ${grupos.length} búsquedas`);
      emitir({ tipo: 'parcial', repuestos: ordenarPiezas(piezas), danosOcultos: ocultos, resumen });
    });
  };

  await investigarLotes(piezas.filter((p) => p.tipo === 'principal' || !p.padre), 'catalogos');
  // Los complementarios que identificó el análisis visual se buscan junto a los demás.
  const sinOemVisual = piezas.filter((p) => p.padre && !p.oem && p.origen === 'ia' && !p.fuenteUrl);
  if (sinOemVisual.length && cfg.revision) await investigarLotes(sinOemVisual, 'catalogos');
  const conOem = piezas.filter((p) => p.oem).length;
  fase('catalogos', 'lista', `${conOem} de ${piezas.length} con código OEM`);

  // ---- 3. Revisión de completitud
  let advertencias = [];
  if (cfg.revision) {
    fase('revision', 'en_curso', 'Buscando piezas faltantes');
    try {
      const { j, parcial } = await consultarJson(consulta, promptRevision(cot, piezas, ocultos), { nivel: cfg.nivel }, { claves: ['faltantes', 'danos_ocultos', 'resumen', 'advertencias'], log, que: 'Revisión de piezas faltantes' });
      if (parcial) avisos.push(`La respuesta de la revisión de piezas faltantes ${AVISO_CORTADA}`);
      if (j.resumen) resumen = txt(j.resumen, 900);
      const faltantes = (Array.isArray(j.faltantes) ? j.faltantes : []).slice(0, 8)
        .map((f) => nuevaPieza(f, { sugerido: true, confianza: 0.5 }))
        .filter((n) => !piezas.some((x) => clavePieza(x) === clavePieza(n)));
      if (Array.isArray(j.danos_ocultos) && j.danos_ocultos.length) {
        ocultos = fundirOcultos([...j.danos_ocultos.slice(0, 15).map(nuevoOculto), ...ocultos]);
      }
      advertencias = (Array.isArray(j.advertencias) ? j.advertencias : []).map((a) => txt(a, 240)).filter(Boolean).slice(0, 8);
      piezas.push(...faltantes);
      fase('revision', 'lista', faltantes.length ? `${faltantes.length} pieza${faltantes.length === 1 ? '' : 's'} sugerida${faltantes.length === 1 ? '' : 's'}` : 'Lista completa');
      emitir({ tipo: 'parcial', repuestos: ordenarPiezas(piezas), danosOcultos: ocultos, resumen });
      if (faltantes.length) {
        await investigarLotes(faltantes, 'catalogos');
        fase('catalogos', 'lista', `${piezas.filter((p) => p.oem).length} de ${piezas.length} con código OEM`);
      }
    } catch (e) {
      if (e && FATALES.has(e.code)) throw e;
      avisos.push(`La revisión de piezas faltantes no se completó. ${mensajeError(e)}`);
      fase('revision', 'error', mensajeError(e));
    }
  } else {
    fase('revision', 'omitida', 'No incluida en profundidad rápida');
  }

  // ---- 4. Verificación cruzada con una segunda fuente
  if (cfg.verificacion && cap.webSearch) {
    const porVerificar = piezas.filter((p) => (p.tipo === 'principal' || !p.padre) && (p.compat.estado !== 'confirmada' || !p.oem)).slice(0, 15);
    if (porVerificar.length) {
      const grupos = trocear(porVerificar, 5);
      let hechos = 0;
      fase('verificacion', 'en_curso', `0 de ${grupos.length} verificaciones`);
      await enParalelo(grupos, 2, async (grupo) => {
        log(`Segunda fuente: ${grupo.map((p) => p.oem || p.nombreEs).join(', ')}`);
        try {
          const { j } = await consultarJson(consulta, promptVerificacion(cot, grupo), { web: true, nivel: 'default' }, { claves: ['verificaciones'], log, que: `Segunda fuente (${grupo.map((p) => p.oem || p.nombreEs).join(', ')})` });
          for (const v of Array.isArray(j.verificaciones) ? j.verificaciones : []) {
            const p = grupo.find((x) => x.id === String(v.id));
            if (!p) continue;
            const correcto = oemLimpio(v.oem_correcto);
            const url = urlSegura(v.fuente_url);
            const nota = txt(v.nota, 240);
            if (v.coincide === true && p.oem && url) {
              p.verificaciones = Math.max(p.verificaciones, 1) + (url !== p.fuenteUrl ? 1 : 0);
              p.compat = { estado: unoDe(v.compatibilidad, COMPAT, 'probable'), nota: [p.compat.nota, nota].filter(Boolean).join(' · ') };
              p.confianza = Math.max(p.confianza, 0.85);
            } else if (correcto && !p.oem) {
              p.oem = correcto;
              p.fuenteUrl = url;
              p.fuenteNombre = txt(v.fuente, 80) || dominio(url);
              p.verificaciones = url ? 1 : 0;
              p.compat = { estado: unoDe(v.compatibilidad, COMPAT, 'probable'), nota };
            } else if (correcto && correcto !== p.oem) {
              if (!p.oemAlt.includes(correcto)) p.oemAlt.unshift(correcto);
              p.compat = { estado: 'por_verificar', nota: `Otra fuente indica ${correcto}. ${nota}`.trim() };
              p.confianza = Math.min(p.confianza, 0.5);
            } else if (nota) {
              p.compat = { ...p.compat, nota: [p.compat.nota, nota].filter(Boolean).join(' · ') };
            }
          }
        } catch (e) {
          if (e && FATALES.has(e.code)) throw e;
          avisos.push(`No se pudo verificar en una segunda fuente: ${grupo.map((p) => p.nombreEs).join(', ')}. ${mensajeError(e)}`);
        }
        hechos += 1;
        fase('verificacion', 'en_curso', `${hechos} de ${grupos.length} verificaciones`);
        emitir({ tipo: 'parcial', repuestos: ordenarPiezas(piezas), danosOcultos: ocultos, resumen });
      });
      const confirmadas = piezas.filter((p) => p.compat.estado === 'confirmada').length;
      fase('verificacion', 'lista', `${confirmadas} con compatibilidad confirmada`);
    } else {
      fase('verificacion', 'lista', 'Todo confirmado en la primera ronda');
    }
  } else {
    fase('verificacion', 'omitida', cfg.verificacion ? 'Requiere búsqueda web' : 'Solo en profundidad profunda');
  }

  for (const p of piezas) {
    if (p.compat.nota.length > 420) p.compat.nota = p.compat.nota.slice(0, 417) + '…';
  }

  return {
    resumen: resumen || `Se identificaron ${piezas.length} repuestos.`,
    repuestos: ordenarPiezas(piezas),
    danosOcultos: ocultos,
    fuentes,
    avisos: [...avisos, ...advertencias],
    pendientes,
    llamadas,
    webSearch: cap.webSearch,
  };
}

// ------------------------------------------------------------------ paso 5

const SIN_DATO = /^(n\/?a|s\/?d|no (especificad|indicad|disponible|visible|aplica|se (ve|indica|muestra|especifica))|sin (dato|informaci|especificar)|desconocid|unknown|not (specified|available|shown|listed)|none|null|-+)/i;
const dato = (v, max) => { const t = txt(v, max); return SIN_DATO.test(t) ? '' : t; };

// Señales de que una publicación no es de un repuesto nuevo.
const USADO = /\b(usad[oa]s?|used|pre[- ]?owned|second[- ]?hand|salvage|recycled|desarme|refurbished|reacondicionad[oa]s?|remanufactur\w*|open[- ]?box|for parts|para repuestos?|grado [abc]|grade [abc])\b/i;
const esUsada = (o) => USADO.test(`${o.condicion || ''} ${o.titulo || ''}`) && !/\b(not|no es|never|nunca) (used|usad[oa])\b/i.test(`${o.condicion || ''} ${o.titulo || ''}`);

// Señales de que una publicación no es de un repuesto original (genuino de la marca).
const ALTERNO = /\b(aftermarket|after[- ]market|non[- ]?oem|not (genuine|oem|original)|no (es )?original|altern[oa]s?|equivalentes?|equivalent|gen[eé]ric[oa]?s?|generic|r[eé]plicas?|capa[- ]?certified|certificad[oa] capa|nsf[- ]?certified)\b/i;
// «Replacement» lo usan sobre todo las marcas alternas, pero también algún vendedor de piezas genuinas.
const ALTERNO_SUAVE = /\b(oem? replacement|replacement for)\b/i;
const GENUINA = /\b(genuine|genuin[oa]s?|original(es)? de f[aá]brica)\b/i;
const NIEGA_ALTERNO = /\b(not|no es|no son|nunca|never)\s+(an?\s+)?(aftermarket|after[- ]market|generic|gen[eé]ric[oa]|r[eé]plica|altern[oa]|equivalente?)/i;
function esAlterna(o) {
  const t = `${o.condicion || ''} ${o.titulo || ''}`;
  if (NIEGA_ALTERNO.test(t)) return false;
  return ALTERNO.test(t) || (ALTERNO_SUAVE.test(t) && !GENUINA.test(t));
}

/** Los enlaces de Gemini pasan por un redireccionador de Google: sirven para abrir, no para identificar la tienda. */
export const esPaseDeGoogle = (u) => /^https:\/\/vertexaisearch\.cloud\.google\.com\//i.test(String(u || ''));

/** Dirección de una foto: https, y que no sea la propia página ni un redireccionador. */
function urlFoto(u, pagina) {
  const x = urlSegura(u);
  if (!x || x === pagina || esPaseDeGoogle(x) || x.length > 600) return '';
  return x;
}

const RASTREO = /^(utm_|gclid|gbraid|wbraid|fbclid|msclkid|srsltid|mc_|_ga|igshid|ref$|ref_|source$|campaign)/i;
/** Clave para saber si dos direcciones son la misma página, sin los parámetros de seguimiento. */
function clavePagina(u) {
  try {
    const x = new URL(u);
    const ruta = x.pathname.replace(/\/+$/, '');
    const propia = ruta.split('/').filter(Boolean).some((t) => t.length >= 8 || /\d{5,}/.test(t));
    // Sin una ruta que identifique al producto, cuentan los parámetros, menos los de seguimiento.
    const resto = propia ? '' : [...x.searchParams].filter(([k]) => !RASTREO.test(k)).map(([k, v]) => `${k}=${v}`).sort().join('&');
    return `${x.hostname.replace(/^www\./, '').toLowerCase()}${ruta.toLowerCase()}${resto ? `?${resto}` : ''}`;
  } catch {
    return '';
  }
}

function nuevaOferta(o) {
  const precio = numero(o.precio_usd);
  let envio = numero(o.envio_usd);
  const gratis = o.envio_gratis === true || envio === 0;
  if (gratis) envio = 0;
  const alterno = /altern|aftermarket|equivalent|gen[eé]ric|no original|non[- ]?oem/i.test(`${o.tipo || ''}`) || esAlterna(o);
  const url = urlSegura(o.url);
  return {
    id: idCorto('of'),
    plataforma: dato(o.tienda || o.plataforma, 60),
    vendedor: dato(o.vendedor, 80),
    titulo: txt(o.titulo, 160),
    tipo: alterno ? 'alterno' : 'original',
    marca: dato(o.marca, 40),
    numeroParte: dato(o.numero_parte, 40),
    precio: precio !== null && precio > 0 ? precio : null,
    precioLista: numero(o.precio_lista_usd),
    envio,
    envioGratis: gratis,
    condicion: dato(o.condicion, 80) || (alterno ? 'nuevo alterno' : 'nuevo original'),
    compat: dato(o.compatibilidad, 200),
    disponibilidad: dato(o.disponibilidad, 80),
    url,
    imagen: urlFoto(o.imagen_url || o.imagen, url),
    nota: dato(o.nota, 200),
    visto: new Date().toISOString(),
  };
}

const conPrecio = (lista) => (lista || []).filter((o) => o.precio !== null).length;

/** Une dos listas de ofertas sin repetir la misma publicación ni la misma tienda al mismo precio. */
function unirOfertas(previas, nuevas) {
  const salida = [...(previas || [])];
  const clave = (o) => (o.url ? clavePagina(o.url) : '') || `${(o.plataforma || '').toLowerCase()}|${(o.vendedor || '').toLowerCase()}|${o.precio}`;
  const vistas = new Set(salida.map(clave));
  for (const o of nuevas || []) {
    const k = clave(o);
    if (vistas.has(k)) continue;
    vistas.add(k);
    salida.push(o);
  }
  return salida;
}

/**
 * Busca opciones de compra de repuestos originales nuevos en EE. UU. para un conjunto de repuestos.
 * Las publicaciones de usados y de alternos (no originales) se descartan.
 * Si un repuesto queda con menos de MIN_OPCIONES, se hace una segunda búsqueda más amplia.
 * Cada grupo terminado se informa con `emitir({ tipo: 'progreso', cambios })`.
 * @returns {Promise<{porRepuesto: Object<string, {ofertas: Array, nota: string}>, fuentes: Array, avisos: string[]}>}
 */
export async function buscarOfertas({ cot, repuestos, cap, emitir = () => {}, signal, forzar = false }) {
  const fuentes = [];
  const avisos = [];
  const porRepuesto = {};
  if (!cap.webSearch) {
    avisos.push('Esta vista no ofrece búsqueda web, así que no se pueden traer precios vigentes. Usa los enlaces de cada repuesto y carga el precio a mano.');
    return { porRepuesto, fuentes, avisos, llamadas: 0 };
  }
  let hechos = 0;
  let total = 0;
  let llamadas = 0;
  let usadas = 0;
  let alternas = 0;
  const log = (msg) => emitir({ tipo: 'log', msg });
  const alEsperar = (seg) => log(avisoEspera(cap, seg));
  const consulta = async (prompt, opts) => {
    llamadas += 1;
    const r = await preguntar(cap, prompt, { signal, forzar, alEsperar, ...opts });
    agregarFuentes(fuentes, r.fuentes);
    return r;
  };

  const ronda = async (lista, ampliar) => {
    const grupos = trocear(lista, 3);
    total += grupos.length;
    emitir({ tipo: 'progreso', hechos, total });
    await enParalelo(grupos, 2, async (grupo) => {
      const nombres = grupo.map((p) => p.nombreEs).join(', ');
      log(`${ampliar ? 'Ampliando la búsqueda' : 'Buscando originales nuevos'}: ${grupo.map((p) => p.oem || p.nombreEs).join(', ')}`);
      const cambios = {};
      try {
        const conocidas = Object.fromEntries(grupo.map((p) => [p.id, ((porRepuesto[p.id] || {}).ofertas || []).map((o) => [o.plataforma, o.vendedor].filter(Boolean).join(' / ') || dominio(o.url)).filter(Boolean)]));
        const fotos = [];
        const pedir = async (pr, o) => { const r = await consulta(pr, o); fotos.push(...r.imagenes); return r; };
        const { j, parcial } = await consultarJson(pedir, promptOfertas(cot, grupo, cap.webSearch, { ampliar, conocidas }), { web: true, nivel: 'default', fotosWeb: true }, { claves: ['repuestos'], log, que: `Opciones (${nombres})` });
        if (parcial) avisos.push(`La respuesta de opciones para ${nombres} ${AVISO_CORTADA}`);
        const fotoDe = new Map(fotos.filter((f) => urlSegura(f.url) && f.pagina).map((f) => [clavePagina(f.pagina), urlSegura(f.url)]));
        for (const it of Array.isArray(j.repuestos) ? j.repuestos : []) {
          const p = grupo.find((x) => x.id === String(it.id));
          if (!p) continue;
          const todas = (Array.isArray(it.ofertas) ? it.ofertas : []).slice(0, 8).map((o) => nuevaOferta(o)).filter((o) => o.url || o.precio !== null);
          const sinUsadas = todas.filter((o) => !esUsada(o));
          usadas += todas.length - sinUsadas.length;
          const nuevas = sinUsadas.filter((o) => o.tipo !== 'alterno');
          alternas += sinUsadas.length - nuevas.length;
          for (const o of nuevas) {
            // La foto que el buscador encontró en la misma página de la publicación.
            if (!o.imagen && o.url && fotoDe.has(clavePagina(o.url))) o.imagen = fotoDe.get(clavePagina(o.url));
            // Si el modelo no dijo la tienda, sirve el dominio de la página citada.
            const f = !o.plataforma && o.url ? fuentes.find((x) => x.url === o.url) : null;
            if (f && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(f.titulo || '')) o.plataforma = f.titulo.replace(/^www\./, '');
          }
          const previas = (porRepuesto[p.id] || {}).ofertas || [];
          const nota = txt(it.nota, 240);
          porRepuesto[p.id] = { ofertas: unirOfertas(previas, nuevas).slice(0, 8), nota: nota || (porRepuesto[p.id] || {}).nota || '' };
          cambios[p.id] = porRepuesto[p.id];
        }
        for (const p of grupo) {
          if (!porRepuesto[p.id]) { porRepuesto[p.id] = { ofertas: [], nota: 'Sin resultados en esta búsqueda.' }; cambios[p.id] = porRepuesto[p.id]; }
        }
      } catch (e) {
        if (e && FATALES.has(e.code)) throw e;
        avisos.push(`No se pudieron buscar opciones para: ${nombres}. ${mensajeError(e)}`);
      }
      hechos += 1;
      emitir({ tipo: 'progreso', hechos, total, cambios });
    });
  };

  await ronda(repuestos, false);
  const cortos = repuestos.filter((p) => porRepuesto[p.id] && conPrecio(porRepuesto[p.id].ofertas) < MIN_OPCIONES);
  if (cortos.length) await ronda(cortos, true);

  if (usadas) avisos.push(`Se descart${usadas === 1 ? 'ó 1 publicación' : `aron ${usadas} publicaciones`} de repuestos usados o reacondicionados: aquí solo se cotizan nuevos.`);
  if (alternas) avisos.push(`Se descart${alternas === 1 ? 'ó 1 publicación' : `aron ${alternas} publicaciones`} de repuestos alternos (no originales): aquí solo se cotizan originales.`);
  const faltos = repuestos.filter((p) => porRepuesto[p.id] && conPrecio(porRepuesto[p.id].ofertas) < MIN_OPCIONES);
  if (faltos.length) avisos.push(`${faltos.length} repuesto${faltos.length === 1 ? ' quedó' : 's quedaron'} con menos de ${MIN_OPCIONES} opciones originales con precio, incluso tras ampliar la búsqueda: ${faltos.slice(0, 6).map((p) => p.nombreEs).join(', ')}${faltos.length > 6 ? '…' : ''}. Usa «Buscar en» o carga una opción a mano.`);
  return { porRepuesto, fuentes, avisos, llamadas };
}
