// Conexión de IA con clave propia.
//
// Dentro de Claude, la IA es la de la cuenta de quien mira la página. Fuera de Claude
// (por ejemplo, el sitio alojado en un servidor propio) cada persona conecta el proveedor
// que prefiera con su clave de API. La clave se guarda solo en su navegador y viaja
// directo al proveedor elegido: no está en el código del sitio ni pasa por otro servidor.

import { enClaude } from './plataforma.js';
import { errorIA } from './proveedores/comun.js';

export const PROVEEDORES = [
  { id: 'anthropic', nombre: 'Claude (Anthropic)', corto: 'Claude', tipo: 'anthropic', web: true, claves: 'https://platform.claude.com/settings/keys' },
  { id: 'openai', nombre: 'ChatGPT (OpenAI)', corto: 'OpenAI', tipo: 'openai', web: true, claves: 'https://platform.openai.com/api-keys' },
  { id: 'gemini', nombre: 'Gemini (Google)', corto: 'Gemini', tipo: 'gemini', web: true, claves: 'https://aistudio.google.com/apikey', notaWeb: 'En Gemini la búsqueda web normalmente exige tener la facturación activa en Google AI Studio: el nivel gratuito no la incluye.' },
  // La lista de modelos de OpenRouter es pública: la clave se comprueba aparte, en `verificar`.
  { id: 'openrouter', nombre: 'OpenRouter (muchos modelos)', corto: 'OpenRouter', tipo: 'compatible', base: 'https://openrouter.ai/api/v1', verificar: '/key', web: false, claves: 'https://openrouter.ai/keys' },
  { id: 'groq', nombre: 'Groq', corto: 'Groq', tipo: 'compatible', base: 'https://api.groq.com/openai/v1', web: false, claves: 'https://console.groq.com/keys' },
  { id: 'deepseek', nombre: 'DeepSeek', corto: 'DeepSeek', tipo: 'compatible', base: 'https://api.deepseek.com', web: false, claves: 'https://platform.deepseek.com/api_keys' },
  { id: 'xai', nombre: 'Grok (xAI)', corto: 'Grok', tipo: 'compatible', base: 'https://api.x.ai/v1', web: false, claves: 'https://console.x.ai' },
  { id: 'mistral', nombre: 'Mistral', corto: 'Mistral', tipo: 'compatible', base: 'https://api.mistral.ai/v1', web: false, claves: 'https://console.mistral.ai/api-keys' },
  { id: 'otro', nombre: 'Otro (compatible con OpenAI)', corto: 'IA propia', tipo: 'compatible', base: '', web: false, claves: '', propio: true },
];

export const proveedorDe = (id) => PROVEEDORES.find((p) => p.id === id) || PROVEEDORES[0];

const MODULOS = {
  anthropic: () => import('./proveedores/anthropic.js'),
  openai: () => import('./proveedores/openai.js'),
  gemini: () => import('./proveedores/gemini.js'),
  compatible: () => import('./proveedores/compatible.js'),
};

async function modulo(tipo) {
  try {
    return await MODULOS[tipo]();
  } catch {
    throw errorIA('sin_conexion', 'No se pudo cargar el conector de IA. Revisa tu conexión a internet y vuelve a intentar.');
  }
}

// ------------------------------------------------------------------ guardado

const LLAVE = 'lam.ia';

const almacenes = () => {
  const out = [];
  try { out.push(window.sessionStorage); } catch { /* sin memoria de sesión */ }
  try { out.push(window.localStorage); } catch { /* sin memoria local */ }
  return out;
};

/** La conexión guardada en este navegador, o `null`. */
export function leerConexion() {
  if (enClaude) return null;
  for (const s of almacenes()) {
    try {
      const c = JSON.parse(s.getItem(LLAVE) || 'null');
      if (c && typeof c === 'object' && c.proveedor) return c;
    } catch { /* dato ilegible: se ignora */ }
  }
  return null;
}

/** Guarda la conexión. Con `recordar` queda en este navegador; sin él, solo hasta cerrar la pestaña. */
export function guardarConexion(c) {
  quitarConexion();
  const destino = c.recordar === false ? 'sessionStorage' : 'localStorage';
  try {
    window[destino].setItem(LLAVE, JSON.stringify(c));
    return true;
  } catch {
    return false;
  }
}

export function quitarConexion() {
  for (const s of almacenes()) {
    try { s.removeItem(LLAVE); } catch { /* nada que quitar */ }
  }
}

export const conexionLista = (c) => !!(c && c.clave && c.modelo && (!proveedorDe(c.proveedor).propio || c.base));

// ------------------------------------------------------------------ uso

/** Lo que el conector necesita: la conexión guardada más los datos fijos del proveedor. */
function completa(c) {
  const p = proveedorDe(c.proveedor);
  return { ...c, base: p.propio ? c.base : p.base, verificar: p.verificar || '', nombre: p.propio ? 'El servicio de IA' : p.corto };
}

function aBase64(blob) {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || '');
      ok({ mime: blob.type || 'image/jpeg', b64: s.slice(s.indexOf(',') + 1) });
    };
    r.onerror = () => mal(errorIA('image_rejected', 'Una foto no se pudo leer. Vuelve a cargarla en el paso 3.'));
    r.readAsDataURL(blob);
  });
}

/** Modelos disponibles para una clave. Sirve también como prueba de la conexión. */
export async function listarModelos(c) {
  const p = proveedorDe(c.proveedor);
  if (!c.clave || !c.clave.trim()) throw errorIA('clave_invalida', 'Escribe tu clave de API.');
  const m = await modulo(p.tipo);
  const lista = await m.modelos(completa(c));
  // En un servicio propio no se sabe si la lista exige clave: no se afirma que la clave sea válida.
  return { lista, sugerido: m.sugerido ? m.sugerido(lista) : '', claveComprobada: !p.propio };
}

/**
 * Qué puede hacer la IA fuera de Claude, con la misma forma que usa la investigación:
 * `sample(prompt, opciones)` devuelve `{ text, sources, truncated, images }`; `images` son las fotos
 * que el buscador del proveedor entregó junto con la página donde las vio (hoy, solo OpenAI).
 */
export function capacidadPropia() {
  const c = leerConexion();
  const base = { pendiente: false, propia: true, imagenes: null, webSearch: false };
  if (!conexionLista(c)) return { ...base, disponible: false };
  const p = proveedorDe(c.proveedor);
  const conx = completa(c);
  return {
    ...base,
    disponible: true,
    proveedor: p.corto,
    modelo: c.modelo,
    imagenes: c.fotos === false || (c.info && c.info.fotos === false) ? null : { maxCount: 4 },
    webSearch: !!p.web && c.web !== false,
    niveles: ['default', 'complex', 'quick'],
    sample: async (prompt, opts = {}) => {
      const m = await modulo(p.tipo);
      const imagenes = await Promise.all((opts.images || []).map(aBase64));
      return m.completar(conx, {
        prompt,
        imagenes,
        web: !!opts.webSearch,
        json: !!opts.json,
        fotosWeb: !!opts.webImages,
        alEsperar: opts.alEsperar || null,
        nivel: opts.modelTier || 'default',
        signal: opts.signal || undefined,
      });
    },
  };
}
