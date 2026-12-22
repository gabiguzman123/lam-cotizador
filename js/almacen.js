// Almacén de datos. En Claude usa la base de datos del artefacto (`db`) y sus
// archivos (`assets`), de modo que las cotizaciones sobreviven a recargas y se
// ven desde cualquier dispositivo. Fuera de Claude, o si la base no responde,
// guarda en este navegador (localStorage + IndexedDB).

import { enClaude, usar, idCorto } from './plataforma.js';

const LS_COT = 'lam.cotizaciones.v1';
const LS_AJ = 'lam.ajustes.v1';
const IDB = 'lam-cotizador';
const IDB_STORE = 'imagenes';
const MAX_DOC = 230 * 1024; // margen bajo el tope de 256 KiB por documento

export const AJUSTES_BASE = Object.freeze({
  nombre: 'LAM GROUP IMPORT',
  lema: 'Importación de repuestos originales',
  direccion: '',
  ciudad: '',
  telefono: '',
  email: '',
  web: '',
  nit: '',
  moneda: '$us',
  prefijo: 'LGI',
  margenNuevos: 25,          // ganancia habitual: se ofrece como sugerencia, no se aplica sola
  validezDias: 7,
  criterioOfertas: 'gratis',
  condiciones: 'Precios sujetos a disponibilidad del proveedor al momento de la compra. La lista de repuestos está sujeta a una inspección mecánica que confirme los daños no visibles.',
  logo: null,
});

const estado = {
  modo: 'cargando', // 'cargando' | 'nube' | 'local'
  lento: false,
  soloLectura: false,
  db: null,
  assets: null,
  cotizaciones: new Map(),
  ajustes: { ...AJUSTES_BASE },
  ajustesCargados: false,
  listo: false,
  oyentes: new Set(),
};

function avisar() {
  for (const f of estado.oyentes) {
    try { f(); } catch (e) { console.error(e); }
  }
}

export function suscribir(f) {
  estado.oyentes.add(f);
  return () => estado.oyentes.delete(f);
}

export const info = () => ({
  modo: estado.modo,
  lento: estado.lento,
  listo: estado.listo,
  soloLectura: estado.soloLectura,
  puedeSubir: estado.modo === 'local' || !!estado.assets,
});

export const ajustes = () => estado.ajustes;

export function listaCotizaciones() {
  return [...estado.cotizaciones.values()].sort((a, b) => String(b.actualizada || '').localeCompare(String(a.actualizada || '')));
}

export const cotizacion = (id) => estado.cotizaciones.get(id) || null;

const limpio = (o) => JSON.parse(JSON.stringify(o));

// ------------------------------------------------------------------ inicio

let iniciado = null;

export function iniciar() {
  if (!iniciado) iniciado = arrancar();
  return iniciado;
}

async function arrancar() {
  if (!enClaude) return usarLocal();

  const lento = setTimeout(() => { estado.lento = true; avisar(); }, 10000);
  const db = await usar('db');
  if (!db) {
    clearTimeout(lento);
    return usarLocal();
  }
  estado.db = db;
  estado.modo = 'nube';
  usar('assets').then((a) => { estado.assets = a; avisar(); });
  usar('user').then(async (u) => {
    if (!u || !u.can) return;
    try {
      const puede = await u.can('data.write');
      if (puede === false) { estado.soloLectura = true; avisar(); }
    } catch { /* sin dato: los guardados rechazados lo dirán */ }
  });

  await new Promise((ok) => {
    let primero = true;
    const fin = () => { if (primero) { primero = false; clearTimeout(lento); estado.lento = false; estado.listo = true; ok(); } };
    try {
      db.collection('cotizaciones').onSnapshot((snap) => {
        const mapa = new Map();
        for (const d of snap.docs) {
          const data = d.data();
          if (data) mapa.set(d.id, { ...data, id: d.id });
        }
        // Lo que aún no se terminó de escribir desde aquí manda sobre lo recibido.
        for (const [id, q] of colas) {
          if ((q.pendiente || q.enCurso) && estado.cotizaciones.has(id)) mapa.set(id, estado.cotizaciones.get(id));
        }
        estado.cotizaciones = mapa;
        if (!snap.metadata || !snap.metadata.fromCache || snap.size > 0) fin();
        avisar();
      }, (e) => {
        console.error('db cotizaciones', e);
        fin();
        avisar();
      });
      db.doc('ajustes/empresa').onSnapshot((snap) => {
        if (snap.exists) estado.ajustes = { ...AJUSTES_BASE, ...snap.data() };
        if (!snap.metadata || !snap.metadata.fromCache) estado.ajustesCargados = true;
        avisar();
      }, (e) => console.error('db ajustes', e));
    } catch (e) {
      console.error(e);
      fin();
    }
    // Si la base no contesta, se muestra lo que haya sin bloquear la pantalla.
    setTimeout(fin, 15000);
  });
  avisar();
}

function usarLocal() {
  estado.modo = 'local';
  try {
    const crudo = JSON.parse(localStorage.getItem(LS_COT) || '[]');
    estado.cotizaciones = new Map(crudo.map((c) => [c.id, c]));
  } catch { estado.cotizaciones = new Map(); }
  try {
    estado.ajustes = { ...AJUSTES_BASE, ...JSON.parse(localStorage.getItem(LS_AJ) || '{}') };
  } catch { estado.ajustes = { ...AJUSTES_BASE }; }
  estado.ajustesCargados = true;
  estado.listo = true;
  avisar();
}

function volcarLocal() {
  try {
    localStorage.setItem(LS_COT, JSON.stringify([...estado.cotizaciones.values()]));
  } catch (e) { console.warn('No se pudo guardar en este navegador', e); }
}

// ------------------------------------------------------------- cotizaciones

/** Recorta lo prescindible si el documento se acerca al tope de tamaño. */
function ajustarTamano(cot) {
  let c = limpio(cot);
  const peso = () => new Blob([JSON.stringify(c)]).size;
  if (peso() <= MAX_DOC) return c;
  if (c.investigacion && Array.isArray(c.investigacion.bitacora)) c.investigacion.bitacora = c.investigacion.bitacora.slice(-40);
  if (peso() <= MAX_DOC) return c;
  for (const t of ['usados', 'nuevos']) {
    const lineas = (c.cotizaciones && c.cotizaciones[t] && c.cotizaciones[t].lineas) || {};
    for (const k of Object.keys(lineas)) {
      if (Array.isArray(lineas[k].ofertas)) lineas[k].ofertas = lineas[k].ofertas.slice(0, 3);
    }
  }
  return c;
}

const colas = new Map(); // id → { timer, enCurso, pendiente }
const errores = new Set();

export function suscribirErrores(f) {
  errores.add(f);
  return () => errores.delete(f);
}

function reportar(msg) {
  for (const f of errores) f(msg);
}

async function escribir(id) {
  const q = colas.get(id);
  if (!q || q.enCurso || !q.pendiente) return;
  const data = q.pendiente;
  q.pendiente = null;
  q.enCurso = true;
  try {
    await estado.db.doc(`cotizaciones/${id}`).set(data);
  } catch (e) {
    const code = e && e.code;
    if (code === 'invalid_argument') {
      estado.soloLectura = true;
      reportar('No se pudo guardar: tu acceso a este cotizador es de solo lectura.');
    } else if (code === 'quota_exceeded') {
      reportar('El almacenamiento del cotizador está lleno. Elimina cotizaciones antiguas para seguir guardando.');
    } else if (code === 'unavailable') {
      // Un reintento tras una pausa corta; si vuelve a fallar se avisa.
      await new Promise((r) => setTimeout(r, 1500 + Math.random() * 1500));
      try { await estado.db.doc(`cotizaciones/${id}`).set(data); }
      catch { reportar('No se pudo guardar el último cambio. Revisa tu conexión.'); }
    } else {
      reportar('No se pudo guardar el último cambio.');
    }
    avisar();
  } finally {
    q.enCurso = false;
    if (q.pendiente) escribir(id);
  }
}

/** Guarda una cotización. En la nube agrupa los cambios seguidos en una sola escritura. */
export function guardarCotizacion(cot, { ya = false } = {}) {
  const data = ajustarTamano({ ...cot, actualizada: new Date().toISOString() });
  estado.cotizaciones.set(data.id, data);
  if (estado.modo === 'local') {
    volcarLocal();
    avisar();
    return data;
  }
  if (estado.modo !== 'nube' || estado.soloLectura) { avisar(); return data; }
  let q = colas.get(data.id);
  if (!q) { q = { timer: null, enCurso: false, pendiente: null }; colas.set(data.id, q); }
  q.pendiente = data;
  clearTimeout(q.timer);
  q.timer = setTimeout(() => escribir(data.id), ya ? 0 : 800);
  avisar();
  return data;
}

export const hayCambiosPendientes = (id) => {
  const q = colas.get(id);
  return !!(q && (q.pendiente || q.enCurso));
};

export async function eliminarCotizacion(id) {
  const cot = estado.cotizaciones.get(id);
  estado.cotizaciones.delete(id);
  const q = colas.get(id);
  if (q) { clearTimeout(q.timer); q.pendiente = null; }
  if (estado.modo === 'local') volcarLocal();
  else if (estado.modo === 'nube') {
    try { await estado.db.doc(`cotizaciones/${id}`).delete(); }
    catch { reportar('No se pudo eliminar la cotización.'); }
  }
  // Las fotos de una cotización eliminada ya no las referencia nada.
  if (cot) for (const r of imagenesDe(cot)) eliminarImagen(r).catch(() => {});
  avisar();
}

/** Todas las imágenes que referencia una cotización: fotos de la unidad y de repuestos. */
export function imagenesDe(cot) {
  const refs = [...(cot.fotos || [])];
  for (const r of cot.repuestos || []) if (r.imagen) refs.push(r.imagen);
  for (const t of ['usados', 'nuevos']) {
    const lineas = (cot.cotizaciones && cot.cotizaciones[t] && cot.cotizaciones[t].lineas) || {};
    for (const l of Object.values(lineas)) if (l && l.imagen) refs.push(l.imagen);
  }
  return refs;
}

export function guardarAjustes(nuevos) {
  estado.ajustes = { ...AJUSTES_BASE, ...limpio(nuevos) };
  if (estado.modo === 'local') {
    try { localStorage.setItem(LS_AJ, JSON.stringify(estado.ajustes)); } catch { /* sin espacio */ }
  } else if (estado.modo === 'nube' && !estado.soloLectura) {
    clearTimeout(guardarAjustes.t);
    guardarAjustes.t = setTimeout(() => {
      estado.db.doc('ajustes/empresa').set(limpio(estado.ajustes)).catch(() => reportar('No se pudieron guardar los ajustes.'));
    }, 800);
  }
  avisar();
}

/** Siguiente número correlativo: PREFIJO-AÑO-0001. */
export function siguienteNumero() {
  const anio = new Date().getFullYear();
  const pre = `${estado.ajustes.prefijo || 'LGI'}-${anio}-`;
  let max = 0;
  for (const c of estado.cotizaciones.values()) {
    const m = String(c.numero || '').match(/-(\d{1,6})$/);
    if (m && String(c.numero).startsWith(pre)) max = Math.max(max, Number(m[1]));
  }
  return pre + String(max + 1).padStart(4, '0');
}

// ------------------------------------------------------------------ imágenes
// Una referencia de imagen es { asset: id } (archivo del artefacto) o
// { local: clave } (guardada en este navegador).

const memoria = new Map(); // clave → Blob
const urls = new Map();    // clave → object URL

function abrirIdb() {
  return new Promise((ok, mal) => {
    try {
      const req = indexedDB.open(IDB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
      req.onsuccess = () => ok(req.result);
      req.onerror = () => mal(req.error);
    } catch (e) { mal(e); }
  });
}

async function idbPoner(clave, blob) {
  try {
    const dbi = await abrirIdb();
    await new Promise((ok, mal) => {
      const tx = dbi.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, clave);
      tx.oncomplete = ok;
      tx.onerror = () => mal(tx.error);
    });
  } catch { /* queda solo en memoria durante esta visita */ }
}

async function idbLeer(clave) {
  try {
    const dbi = await abrirIdb();
    return await new Promise((ok) => {
      const req = dbi.transaction(IDB_STORE).objectStore(IDB_STORE).get(clave);
      req.onsuccess = () => ok(req.result || null);
      req.onerror = () => ok(null);
    });
  } catch { return null; }
}

async function idbBorrar(clave) {
  try {
    const dbi = await abrirIdb();
    dbi.transaction(IDB_STORE, 'readwrite').objectStore(IDB_STORE).delete(clave);
  } catch { /* nada que borrar */ }
}

const claveDe = (ref) => (ref && (ref.asset ? `a:${ref.asset}` : ref.local ? `l:${ref.local}` : null));

/** Guarda una imagen y devuelve su referencia. */
export async function subirImagen(blob) {
  if (estado.assets) {
    try {
      const r = await estado.assets.upload(blob, { type: blob.type || 'image/jpeg' });
      memoria.set(`a:${r.id}`, blob);
      return { asset: r.id };
    } catch (e) {
      const code = e && e.code;
      if (code === 'quota_or_state') throw new Error('El espacio para fotos del cotizador está lleno.');
      if (code === 'too_large') throw new Error('La foto supera el tamaño máximo.');
      if (code === 'unsupported_type') throw new Error((e && e.message) || 'Tipo de archivo no admitido.');
      // Cualquier otra falla: se conserva en este navegador para no perder la foto.
    }
  }
  const local = idCorto('f');
  memoria.set(`l:${local}`, blob);
  await idbPoner(local, blob);
  return { local };
}

/** URL para mostrar una imagen. Las locales se resuelven con `blobImagen`. */
export function urlImagen(ref) {
  const k = claveDe(ref);
  if (!k) return '';
  if (urls.has(k)) return urls.get(k);
  if (memoria.has(k)) {
    const u = URL.createObjectURL(memoria.get(k));
    urls.set(k, u);
    return u;
  }
  if (ref.asset && enClaude) return `/_blob/${ref.asset}`;
  return '';
}

/** Bytes de una imagen (para enviarla a la IA o incrustarla en un PDF). */
export async function blobImagen(ref) {
  const k = claveDe(ref);
  if (!k) return null;
  if (memoria.has(k)) return memoria.get(k);
  let blob = null;
  if (ref.asset) {
    try {
      const r = await fetch(`/_blob/${ref.asset}`);
      if (r.ok) blob = await r.blob();
    } catch { /* no disponible en esta vista */ }
  } else if (ref.local) {
    blob = await idbLeer(ref.local);
  }
  if (blob) memoria.set(k, blob);
  return blob;
}

export async function eliminarImagen(ref) {
  const k = claveDe(ref);
  if (!k) return;
  memoria.delete(k);
  if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
  if (ref.asset && estado.assets) {
    try { await estado.assets.delete(ref.asset); } catch { /* ya no existe o no es nuestra */ }
  } else if (ref.local) {
    await idbBorrar(ref.local);
  }
}

/**
 * Prepara una foto para guardar: corrige orientación, la reduce a un máximo de
 * `lado` píxeles y la codifica en JPEG. Así ocupa poco y la IA la recibe nítida.
 */
export async function prepararFoto(archivo, lado = 1600) {
  let bmp;
  try {
    bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error(`No se pudo leer "${archivo.name || 'la imagen'}". Usa fotos JPG, PNG o WebP.`);
  }
  const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * escala));
  const h = Math.max(1, Math.round(bmp.height * escala));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.drawImage(bmp, 0, 0, w, h);
  if (bmp.close) bmp.close();
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.86));
  if (!blob) throw new Error('No se pudo procesar la imagen.');
  return { blob, w, h };
}

/** Imagen como data URL JPEG (para PDF y Excel), reducida a `lado` píxeles. */
export async function dataUrlImagen(ref, lado = 900) {
  const blob = await blobImagen(ref);
  if (!blob) return null;
  try {
    const bmp = await createImageBitmap(blob);
    const escala = Math.min(1, lado / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * escala));
    c.height = Math.max(1, Math.round(bmp.height * escala));
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return { url: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height };
  } catch {
    return null;
  }
}
