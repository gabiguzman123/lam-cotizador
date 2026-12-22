// Cualquier servicio que hable el formato «chat completions» (OpenRouter, Groq, DeepSeek,
// Grok, Mistral, un servidor propio…), con la clave de la propia persona y desde su navegador.
// Estos servicios no traen búsqueda web integrada: los códigos quedan por verificar.

import { pedir, leerJson, soloChat, sinBarraFinal, errorIA, VACIA, RECHAZADA } from './comun.js';

const cabeceras = (c) => ({ authorization: `Bearer ${c.clave}`, 'content-type': 'application/json' });

function base(c) {
  const b = sinBarraFinal(c.base);
  if (!/^https:\/\//i.test(b) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(b)) {
    throw errorIA('solicitud_invalida', 'La dirección del servicio debe empezar con https:// (o ser un servidor en este mismo equipo).');
  }
  return b;
}

export async function modelos(c) {
  const nombre = c.nombre || 'El servicio';
  const cab = { authorization: `Bearer ${c.clave}` };
  // Donde la lista de modelos es pública, la clave se comprueba en una dirección que sí la exige.
  if (c.verificar) await pedir(nombre, `${base(c)}${c.verificar}`, { headers: cab });
  const res = await pedir(nombre, `${base(c)}/models`, { headers: cab });
  const data = await leerJson(nombre, res);
  const lista = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : Array.isArray(data) ? data : [];
  return soloChat(lista.map((m) => (typeof m === 'string' ? { id: m } : m)))
    .sort((a, b) => (b.created || 0) - (a.created || 0))
    .map((m) => ({ id: m.id, nombre: m.name && m.name !== m.id ? `${m.name} · ${m.id}` : m.id, info: {} }));
}

export const sugerido = () => '';

export async function completar(c, { prompt, imagenes = [], signal, alEsperar }) {
  const nombre = c.nombre || 'El servicio';
  const content = imagenes.length
    ? [{ type: 'text', text: prompt }, ...imagenes.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${i.b64}` } }))]
    : prompt;
  const cuerpo = { model: c.modelo, messages: [{ role: 'user', content }] };
  const res = await pedir(nombre, `${base(c)}/chat/completions`, { method: 'POST', headers: cabeceras(c), body: JSON.stringify(cuerpo), signal }, { alEsperar });
  const data = await leerJson(nombre, res);
  const op = (data.choices || [])[0] || {};
  const m = op.message || {};
  const texto = typeof m.content === 'string'
    ? m.content
    : Array.isArray(m.content) ? m.content.map((p) => (p && typeof p.text === 'string' ? p.text : '')).join('') : '';
  if (!texto.trim()) {
    if (op.finish_reason === 'content_filter' || m.refusal) throw RECHAZADA(nombre);
    throw VACIA(nombre);
  }
  return { text: texto, sources: [], truncated: op.finish_reason === 'length' };
}
