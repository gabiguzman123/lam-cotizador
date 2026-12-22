// OpenAI (Responses API) con la clave de la propia persona, llamado desde su navegador.

import { pedir, leerJson, errorIA, corto, soloChat, VACIA, RECHAZADA } from './comun.js';

const NOMBRE = 'OpenAI';
const BASE = 'https://api.openai.com/v1';
const cabeceras = (c) => ({ authorization: `Bearer ${c.clave}`, 'content-type': 'application/json' });

export async function modelos(c) {
  const res = await pedir(NOMBRE, `${BASE}/models`, { headers: { authorization: `Bearer ${c.clave}` } });
  const data = await leerJson(NOMBRE, res);
  const lista = soloChat(Array.isArray(data.data) ? data.data : [])
    .filter((m) => !/search-api|instruct|codex|^ft:/i.test(m.id))
    .sort((a, b) => (b.created || 0) - (a.created || 0));
  return lista.map((m) => ({ id: m.id, nombre: m.id, info: {} }));
}

/** El más reciente que no sea una variante reducida. */
export const sugerido = (lista) => (lista.find((m) => !/mini|nano|preview|chat-latest/i.test(m.id)) || lista[0] || {}).id || '';

export async function completar(c, { prompt, imagenes = [], web, signal, alEsperar }) {
  const cuerpo = {
    model: c.modelo,
    store: false,
    input: [{
      role: 'user',
      content: [
        { type: 'input_text', text: prompt },
        ...imagenes.map((i) => ({ type: 'input_image', image_url: `data:${i.mime};base64,${i.b64}` })),
      ],
    }],
  };
  if (web) cuerpo.tools = [{ type: 'web_search' }];

  const res = await pedir(NOMBRE, `${BASE}/responses`, { method: 'POST', headers: cabeceras(c), body: JSON.stringify(cuerpo), signal }, { alEsperar });
  const data = await leerJson(NOMBRE, res);
  if (data.error && data.error.message) throw errorIA('upstream_error', `${NOMBRE} no completó la consulta. Detalle: ${corto(data.error.message)}`);

  let texto = '';
  let rechazo = false;
  const fuentes = [];
  for (const item of data.output || []) {
    if (!item || item.type !== 'message') continue;
    for (const b of item.content || []) {
      if (b.type === 'output_text') {
        texto += b.text || '';
        for (const a of b.annotations || []) if (a && a.type === 'url_citation' && a.url) fuentes.push({ url: a.url, title: a.title });
      } else if (b.type === 'refusal') {
        rechazo = true;
      }
    }
  }
  const motivo = (data.incomplete_details && data.incomplete_details.reason) || '';
  if (!texto.trim()) {
    if (rechazo || motivo === 'content_filter') throw RECHAZADA(NOMBRE);
    throw VACIA(NOMBRE);
  }
  return { text: texto, sources: fuentes, truncated: data.status === 'incomplete' && motivo === 'max_output_tokens' };
}
