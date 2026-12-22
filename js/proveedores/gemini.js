// Gemini (Google) con la clave de la propia persona, llamado desde su navegador.
//
// Usa `generateContent` cuando el modelo lo anuncia y la API de interacciones cuando no.
// (La cabecera Api-Revision no se envía: Google no la admite en llamadas desde el navegador.)
// Cuando la consulta espera JSON y no lleva búsqueda web, se pide la salida JSON nativa del
// modelo, que evita respuestas con texto alrededor o comillas sin escapar.

import { pedir, leerJson, errorIA, corto, soloChat, sinBarraFinal, VACIA, RECHAZADA } from './comun.js';

const NOMBRE = 'Gemini';
const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const base = (c) => sinBarraFinal(c.base) || BASE;
const cabeceras = (c) => ({ 'x-goog-api-key': c.clave, 'content-type': 'application/json' });
const idLimpio = (nombre) => String(nombre || '').replace(/^models\//, '');

export async function modelos(c) {
  const out = [];
  let pagina = '';
  for (let i = 0; i < 5; i++) {
    const url = `${base(c)}/models?pageSize=1000${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`;
    const res = await pedir(NOMBRE, url, { headers: { 'x-goog-api-key': c.clave } });
    const data = await leerJson(NOMBRE, res);
    for (const m of data.models || []) {
      const metodos = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : null;
      out.push({ id: idLimpio(m.name), nombre: m.displayName || idLimpio(m.name), metodos });
    }
    pagina = data.nextPageToken || '';
    if (!pagina) break;
  }
  return soloChat(out)
    .filter((m) => !m.metodos || m.metodos.some((x) => /generateContent|interaction/i.test(x)))
    .map((m) => ({ id: m.id, nombre: m.nombre, info: { generar: !m.metodos || m.metodos.includes('generateContent') } }));
}

export const sugerido = (lista) => (lista.find((m) => !/lite|nano|preview|exp|gemma|learnlm/i.test(m.id)) || lista[0] || {}).id || '';

async function conGenerar(c, { prompt, imagenes, web, json, signal, alEsperar }) {
  const cuerpo = {
    contents: [{
      role: 'user',
      parts: [
        ...imagenes.map((i) => ({ inline_data: { mime_type: i.mime, data: i.b64 } })),
        { text: prompt },
      ],
    }],
  };
  if (web) cuerpo.tools = [{ google_search: {} }];
  if (json) cuerpo.generationConfig = { responseMimeType: 'application/json' };
  const url = `${base(c)}/models/${encodeURIComponent(c.modelo)}:generateContent`;
  const res = await pedir(NOMBRE, url, { method: 'POST', headers: cabeceras(c), body: JSON.stringify(cuerpo), signal }, { alEsperar });
  const data = await leerJson(NOMBRE, res);
  const cand = (data.candidates || [])[0] || {};
  let texto = '';
  for (const p of (cand.content && cand.content.parts) || []) if (p && typeof p.text === 'string' && !p.thought) texto += p.text;
  const fuentes = [];
  for (const g of (cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || []) {
    if (g && g.web && g.web.uri) fuentes.push({ url: g.web.uri, title: g.web.title });
  }
  const fin = cand.finishReason || '';
  if (!texto.trim()) {
    if ((data.promptFeedback && data.promptFeedback.blockReason) || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(fin)) throw RECHAZADA(NOMBRE);
    throw VACIA(NOMBRE);
  }
  return { text: texto, sources: fuentes, truncated: fin === 'MAX_TOKENS' };
}

async function conInteraccion(c, { prompt, imagenes, web, json, signal, alEsperar }) {
  const cuerpo = {
    model: c.modelo,
    store: false,
    input: [
      { type: 'text', text: prompt },
      ...imagenes.map((i) => ({ type: 'image', data: i.b64, mime_type: i.mime })),
    ],
  };
  if (web) cuerpo.tools = [{ type: 'google_search' }];
  if (json) cuerpo.response_format = { type: 'text', mime_type: 'application/json' };
  const res = await pedir(NOMBRE, `${base(c)}/interactions`, { method: 'POST', headers: cabeceras(c), body: JSON.stringify(cuerpo), signal }, { alEsperar });
  const data = await leerJson(NOMBRE, res);
  if (data.status === 'failed') {
    throw errorIA('upstream_error', `${NOMBRE} no completó la consulta.${data.error && data.error.message ? ` Detalle: ${corto(data.error.message)}` : ''}`);
  }
  let texto = '';
  const fuentes = [];
  const leer = (bloques) => {
    for (const b of bloques || []) {
      if (!b || b.type !== 'text') continue;
      texto += b.text || '';
      for (const a of b.annotations || []) if (a && a.url) fuentes.push({ url: a.url, title: a.title });
    }
  };
  for (const paso of data.steps || []) {
    if (!paso) continue;
    if (paso.type === 'model_output') leer(paso.content);
    else if (paso.type === 'google_search_result' && Array.isArray(paso.result)) {
      for (const r of paso.result) if (r && r.url) fuentes.push({ url: r.url, title: r.title });
    }
  }
  if (!texto) leer(data.outputs); // forma de las primeras versiones de esta API
  if (!texto.trim()) throw VACIA(NOMBRE);
  return { text: texto, sources: fuentes, truncated: data.status === 'incomplete' };
}

async function unaVez(c, p) {
  if (c.info && c.info.generar === false) return conInteraccion(c, p);
  try {
    return await conGenerar(c, p);
  } catch (e) {
    // Un modelo que ya no admite generateContent responde 404: se intenta por la API de interacciones.
    if (e && e.code === 'modelo_no_disponible') return conInteraccion(c, p);
    throw e;
  }
}

const FACTURACION = 'activa la facturación de tu proyecto en Google AI Studio (botón «Set up billing»)';

/** Redacta un error de cuota de Gemini con lo que la persona puede hacer. */
function explicarCuota(e, { web }) {
  const q = e && e.cuota;
  if (!q) return e;
  const pie = q.metrica ? ` (Cupo de Google: ${q.metrica}${q.cero ? ', límite 0' : ''}.)` : '';
  const espera = `espera ${q.esperar ? `${q.esperar} segundos` : 'un minuto'} y vuelve a intentar`;
  const remedio = `Para usarla, ${FACTURACION}. Para seguir sin costo, desmarca «Buscar en la web» en Ajustes: los códigos quedarán por verificar y no se traerán ofertas.`;
  let m;
  if (q.diaria && !q.cero) {
    m = `Se agotó el cupo diario de tu clave de Gemini${q.gratis ? ' (nivel gratuito)' : ''}. Se renueva a la medianoche, hora del Pacífico. Para tener más cupo, ${FACTURACION}.`;
  } else if (web && (q.cero || q.busqueda)) {
    m = `Gemini rechazó la consulta con búsqueda web: el nivel gratuito de Gemini no incluye la búsqueda en Google. ${remedio}`;
  } else if (q.cero) {
    m = `Gemini no ofrece este modelo en el plan de tu clave. Elige otro modelo en Ajustes o ${FACTURACION}.`;
  } else if (web && !q.metrica) {
    // Google no dijo qué cupo se alcanzó: se explican las dos causas posibles.
    m = `Gemini limitó la consulta con búsqueda web por la cuota de tu clave. Si tu proyecto está en el nivel gratuito, ese nivel no incluye la búsqueda en Google. ${remedio} Si ya tienes facturación, ${espera}.`;
  } else {
    m = `Gemini limitó las solicitudes${q.gratis ? ' del nivel gratuito' : ''} por la cuota de tu clave: ${espera}${q.gratis ? '. Con la facturación activa el límite es mucho mayor' : ''}.`;
  }
  e.mensaje = m + pie;
  e.message = e.mensaje;
  return e;
}

export async function completar(c, pedido) {
  const p = { ...pedido, imagenes: pedido.imagenes || [] };
  // Con búsqueda web no se pide la salida JSON nativa: no todos los modelos admiten combinarlas.
  const json = !!p.json && !p.web;
  try {
    try {
      return await unaVez(c, { ...p, json });
    } catch (e) {
      // Si el modelo no acepta la salida JSON nativa (400), la consulta se repite sin ella.
      if (json && e && e.code === 'solicitud_invalida') return await unaVez(c, { ...p, json: false });
      throw e;
    }
  } catch (e) {
    throw explicarCuota(e, p);
  }
}
