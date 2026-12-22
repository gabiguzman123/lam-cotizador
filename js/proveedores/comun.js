// Piezas comunes de los proveedores de IA que se usan con la clave de la propia persona.
// Cada proveedor exporta `modelos(conexion)` y `completar(conexion, pedido)`.

/** Error con código (para decidir si se sigue) y un mensaje listo para mostrar. */
export function errorIA(code, mensaje) {
  const e = new Error(mensaje);
  e.code = code;
  e.mensaje = mensaje;
  return e;
}

export const corto = (v, n = 220) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);

const DETENIDA = () => errorIA('cancelled', 'Consulta detenida.');

function esperar(ms, signal) {
  return new Promise((ok, mal) => {
    if (signal && signal.aborted) { mal(DETENIDA()); return; }
    const t = setTimeout(ok, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); mal(DETENIDA()); }, { once: true });
  });
}

/**
 * Lee de un error de cuota qué límite se alcanzó y cuánto pide esperar el servicio.
 * Entiende el formato de Google (violaciones de cuota y espera sugerida) y la cabecera retry-after.
 */
function leerCuota(er, cabeceraEspera) {
  const mensaje = String((er && er.message) || '');
  const detalles = Array.isArray(er && er.details) ? er.details : [];
  const violaciones = detalles.flatMap((d) => (d && Array.isArray(d.violations) ? d.violations : []));
  const enTexto = [...mensaje.matchAll(/Quota exceeded for metric:\s*([^\s,]+)(?:,\s*limit:\s*(\d+))?/gi)];
  const metricas = [...new Set([...violaciones.map((v) => v && v.quotaMetric), ...enTexto.map((m) => m[1])]
    .filter(Boolean).map((m) => String(m).split('/').pop()))];
  const todo = `${violaciones.map((v) => (v && v.quotaId) || '').join(' ')} ${metricas.join(' ')}`;
  const info = detalles.find((d) => d && d.retryDelay);
  const deInfo = info && String(info.retryDelay).match(/([\d.]+)\s*s/);
  const deTexto = mensaje.match(/retry in ([\d.]+)\s*s/i);
  const pide = deInfo ? Number(deInfo[1]) : deTexto ? Number(deTexto[1]) : cabeceraEspera;
  return {
    // límite 0: el plan de la clave no incluye lo que se pidió
    cero: violaciones.some((v) => v && String(v.quotaValue) === '0') || enTexto.some((m) => m[2] === '0') || /limit:\s*0\b/i.test(mensaje),
    diaria: /per\s?day/i.test(todo),
    gratis: /free[_\s-]?tier/i.test(todo),
    busqueda: /search|grounding/i.test(todo),
    esperar: Number.isFinite(pide) && pide > 0 ? Math.ceil(pide) : null,
    metrica: metricas[0] ? corto(metricas[0], 80) : '',
  };
}

/** Convierte la respuesta de error de un proveedor en un mensaje claro. */
export async function errorHttp(nombre, res) {
  let cuerpo = null;
  try { cuerpo = await res.json(); } catch { /* sin cuerpo JSON */ }
  const er = (cuerpo && (cuerpo.error || (Array.isArray(cuerpo) && cuerpo[0] && cuerpo[0].error))) || cuerpo || {};
  const detalle = corto(typeof er === 'string' ? er : er.message);
  const razones = Array.isArray(er.details) ? er.details.map((d) => (d && d.reason) || '').join(' ') : '';
  const pista = `${er.code || ''} ${er.type || ''} ${er.status || ''} ${razones}`.toLowerCase();
  const con = detalle ? ` Detalle: ${detalle}` : '';
  const s = res.status;
  // Algunos servicios avisan de una clave errónea con un 400 y solo lo dicen en el texto.
  const claveMala = /incorrect api key|invalid api key|api key not valid|invalid x-api-key|no auth credentials/i.test(detalle);
  if (s === 401 || claveMala || /api_key_invalid|invalid_api_key|authentication_error|unauthenticated/.test(pista)) {
    return errorIA('clave_invalida', `${nombre} rechazó la clave de API. Revísala en Ajustes.`);
  }
  if (s === 402 || /insufficient_quota|billing|insufficient_balance|credit/.test(pista)) {
    return errorIA('sin_saldo', `La cuenta de ${nombre} no tiene saldo o crédito disponible. Recárgala y vuelve a intentar.`);
  }
  if (s === 403) return errorIA('sin_permiso', `${nombre} no permite esta operación con tu clave.${con}`);
  if (s === 404) return errorIA('modelo_no_disponible', `${nombre} no encontró el modelo elegido. Elige otro en Ajustes.`);
  if (s === 429) {
    const q = leerCuota(er, Number(res.headers.get('retry-after')));
    const plan = q.gratis ? ' del plan gratuito' : '';
    let e;
    if (q.cero) e = errorIA('sin_cuota', `El plan de tu clave de ${nombre} no incluye esta consulta (límite 0${plan}). Revisa tu plan o usa otro modelo.${con}`);
    else if (q.diaria) e = errorIA('sin_cuota', `Se agotó el cupo diario${plan} de tu clave de ${nombre}. Vuelve a intentar mañana o amplía tu plan.${con}`);
    else e = errorIA('rate_limited', `${nombre} limitó las solicitudes por ahora${plan}. Espera ${q.esperar ? `${q.esperar} segundos` : 'un minuto'} y vuelve a intentar.${con}`);
    e.cuota = q;
    return e;
  }
  if (s === 400 || s === 413 || s === 422) return errorIA('solicitud_invalida', `${nombre} no aceptó la consulta.${con}`);
  if (s >= 500) return errorIA('upstream_error', `${nombre} tuvo una falla temporal. Vuelve a intentar.`);
  return errorIA('upstream_error', `${nombre} respondió con un error (${s}).${con}`);
}

const ESPERA_MAXIMA = 65; // segundos que se aguarda, como mucho, cuando el servicio pide esperar

/**
 * `fetch` con mensajes claros y reintentos ante límites o fallas temporales.
 * Si el servicio dice cuánto esperar, se espera eso (hasta ESPERA_MAXIMA) y se avisa con `alEsperar`.
 * Un error de red solo se reintenta en lecturas (GET): una consulta ya enviada no se repite sola.
 */
export async function pedir(nombre, url, init = {}, { reintentos = 2, alEsperar = null } = {}) {
  const lectura = !init.method || init.method === 'GET';
  for (let intento = 0; ; intento++) {
    let res;
    try {
      res = await fetch(url, init);
    } catch (e) {
      if ((e && e.name === 'AbortError') || (init.signal && init.signal.aborted)) throw DETENIDA();
      if (lectura && intento < 1) { await esperar(700, init.signal); continue; }
      throw errorIA('sin_conexion', `No se pudo conectar con ${nombre}. Revisa tu conexión a internet; si usas una dirección propia, puede que ese servicio no acepte llamadas desde el navegador.`);
    }
    if (res.ok) return res;
    const temporal = [429, 500, 502, 503, 529].includes(res.status);
    const err = await errorHttp(nombre, res);
    const pide = (err.cuota && err.cuota.esperar) || 0;
    // Sin saldo, sin cupo o con una espera demasiado larga: repetir la consulta no lo resuelve.
    if (!temporal || err.code === 'sin_saldo' || err.code === 'sin_cuota' || intento >= reintentos || pide > ESPERA_MAXIMA) throw err;
    const ra = Number(res.headers.get('retry-after'));
    const ms = pide ? (pide + 1) * 1000 : Number.isFinite(ra) && ra > 0 ? Math.min(ra, 20) * 1000 : 1500 * 2 ** intento;
    if (ms >= 5000 && alEsperar) alEsperar(Math.round(ms / 1000));
    await esperar(ms, init.signal);
  }
}

/** Lee el JSON de una respuesta correcta; si no es JSON, lo dice con claridad. */
export async function leerJson(nombre, res) {
  try {
    return await res.json();
  } catch (e) {
    if (e && e.name === 'AbortError') throw DETENIDA();
    throw errorIA('upstream_error', `${nombre} devolvió una respuesta que no se pudo leer. Vuelve a intentar.`);
  }
}

export const sinBarraFinal = (u) => String(u || '').trim().replace(/\/+$/, '');

/** Quita de una lista de modelos los que no sirven para conversar (voz, imágenes, vectores…). */
export function soloChat(ids) {
  const fuera = /embed|whisper|tts|audio|realtime|dall-e|image|imagen|veo|sora|moderation|transcri|speech|rerank|guard|aqa|robotics|computer-use|-live|babbage|davinci/i;
  return ids.filter((m) => m && m.id && !fuera.test(m.id));
}

export const VACIA = (nombre) => errorIA('empty_completion', `${nombre} no devolvió una respuesta. Intenta con menos piezas a la vez.`);
export const RECHAZADA = (nombre) => errorIA('refused', `${nombre} no pudo procesar este contenido. Cambia la descripción o las fotos e intenta de nuevo.`);
