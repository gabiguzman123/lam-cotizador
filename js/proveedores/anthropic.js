// Claude (Anthropic) con la clave de API de la propia persona, llamado desde su navegador.
//
// Usa el SDK oficial, incluido en el sitio (js/vendor) para no depender de un servidor externo
// en el módulo que maneja la clave. `dangerouslyAllowBrowser` es necesario aquí porque la clave
// vive en el navegador de quien la escribió: no está en el código del sitio ni pasa por un servidor.

import { errorIA, corto, VACIA, RECHAZADA } from './comun.js';

const NOMBRE = 'Claude';
const ESFUERZO = { quick: 'low', default: 'medium', complex: 'high' };
const MAX_REANUDAR = 4;

// Modelos que admiten el respaldo automático del servidor cuando un filtro de seguridad rechaza la consulta.
const CON_RESPALDO = new Set([
  'claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-6', 'claude-opus-5-5', 'claude-opus-5',
  'claude-sonnet-5-6', 'claude-sonnet-5-5',
]);

let carga = null;
function cargarSdk() {
  if (!carga) {
    carga = import('../vendor/anthropic-sdk.js').then((m) => m.default || m.Anthropic).catch(() => {
      carga = null;
      throw errorIA('sin_conexion', 'No se pudo cargar el conector de Claude. Revisa tu conexión a internet y vuelve a intentar.');
    });
  }
  return carga;
}

const cliente = (Anthropic, c) => new Anthropic({ apiKey: c.clave, dangerouslyAllowBrowser: true });

/** Traduce los errores del SDK, del más específico al más general. */
function traducir(Anthropic, e) {
  if (e && e.mensaje) return e;
  if (e instanceof Anthropic.APIUserAbortError) return errorIA('cancelled', 'Consulta detenida.');
  if (e instanceof Anthropic.AuthenticationError) return errorIA('clave_invalida', `${NOMBRE} rechazó la clave de API. Revísala en Ajustes.`);
  if (e instanceof Anthropic.PermissionDeniedError) return errorIA('sin_permiso', `${NOMBRE} no permite esta operación con tu clave. Detalle: ${corto(e.message)}`);
  if (e instanceof Anthropic.NotFoundError) return errorIA('modelo_no_disponible', `${NOMBRE} no encontró el modelo elegido. Elige otro en Ajustes.`);
  if (e instanceof Anthropic.RateLimitError) return errorIA('rate_limited', `${NOMBRE} limitó las solicitudes por ahora. Espera un minuto y vuelve a intentar.`);
  if (e instanceof Anthropic.BadRequestError) return errorIA('solicitud_invalida', `${NOMBRE} no aceptó la consulta. Detalle: ${corto(e.message)}`);
  if (e instanceof Anthropic.APIConnectionError) return errorIA('sin_conexion', `No se pudo conectar con ${NOMBRE}. Revisa tu conexión a internet.`);
  if (e instanceof Anthropic.APIError) {
    if (e.status === 402 || e.type === 'billing_error') return errorIA('sin_saldo', `La cuenta de ${NOMBRE} no tiene saldo o crédito disponible. Recárgala y vuelve a intentar.`);
    if (e.status === 529 || e.type === 'overloaded_error') return errorIA('upstream_error', `${NOMBRE} tiene mucha demanda en este momento. Vuelve a intentar en unos minutos.`);
    return errorIA('upstream_error', `${NOMBRE} tuvo una falla temporal. Vuelve a intentar.`);
  }
  return e;
}

/** Modelos de la cuenta, con lo que cada uno admite (se guarda junto a la conexión). */
export async function modelos(c) {
  const Anthropic = await cargarSdk();
  const out = [];
  try {
    for await (const m of cliente(Anthropic, c).models.list()) {
      const caps = m.capabilities || null;
      const adaptativo = !!(caps && caps.thinking && caps.thinking.types && caps.thinking.types.adaptive && caps.thinking.types.adaptive.supported);
      out.push({
        id: m.id,
        nombre: m.display_name || m.id,
        info: {
          maxSalida: m.max_tokens || null,
          esfuerzo: !!(caps && caps.effort && caps.effort.supported),
          adaptativo,
          fotos: !(caps && caps.image_input && caps.image_input.supported === false),
        },
      });
    }
  } catch (e) {
    throw traducir(Anthropic, e);
  }
  return out;
}

export const sugerido = (lista) => (lista.find((m) => m.id === 'claude-opus-5-6') || lista[0] || {}).id || '';

/** Una consulta. Devuelve `{ text, sources, truncated }`. */
export async function completar(c, { prompt, imagenes = [], web, nivel, signal }) {
  const Anthropic = await cargarSdk();
  const client = cliente(Anthropic, c);
  const info = c.info || {};
  const actual = info.adaptativo !== false; // sin datos del modelo se asume uno actual

  const params = {
    model: c.modelo,
    max_tokens: Math.min(32000, info.maxSalida || 32000),
    messages: [{
      role: 'user',
      content: [
        ...imagenes.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: i.b64 } })),
        { type: 'text', text: prompt },
      ],
    }],
  };
  if (info.adaptativo) params.thinking = { type: 'adaptive' };
  if (info.esfuerzo) params.output_config = { effort: ESFUERZO[nivel] || 'medium' };
  if (web) {
    // La versión con filtrado dinámico es para Claude 4.6 en adelante; los anteriores usan la básica.
    params.tools = [{ type: actual ? 'web_search_20260318' : 'web_search_20250305', name: 'web_search', max_uses: 8 }];
  }

  const respaldo = CON_RESPALDO.has(c.modelo);
  const api = respaldo ? client.beta.messages : client.messages;
  if (respaldo) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }

  let texto = '';
  let truncado = false;
  const fuentes = [];
  try {
    for (let vuelta = 0; ; vuelta++) {
      // En streaming para que una búsqueda larga no corte la conexión; el SDK arma el mensaje final.
      const message = await api.stream(params, { signal }).finalMessage();
      for (const b of message.content || []) {
        if (b.type === 'text') {
          texto += b.text || '';
          for (const cita of b.citations || []) if (cita && cita.url) fuentes.push({ url: cita.url, title: cita.title });
        } else if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) {
          // Si la búsqueda falló, `content` es un objeto de error y no una lista.
          for (const r of b.content) if (r && r.url) fuentes.push({ url: r.url, title: r.title });
        }
      }
      if (message.stop_reason === 'refusal') throw RECHAZADA(NOMBRE);
      if (message.stop_reason === 'pause_turn' && vuelta < MAX_REANUDAR) {
        // El servidor pausó una búsqueda larga: se devuelve su respuesta tal cual y continúa donde quedó.
        params.messages = [...params.messages, { role: 'assistant', content: message.content }];
        if (message.container && message.container.id) params.container = message.container.id;
        continue;
      }
      truncado = message.stop_reason === 'max_tokens' || message.stop_reason === 'pause_turn';
      break;
    }
  } catch (e) {
    throw traducir(Anthropic, e);
  }
  if (!texto.trim()) throw VACIA(NOMBRE);
  return { text: texto, sources: fuentes, truncated: truncado };
}
