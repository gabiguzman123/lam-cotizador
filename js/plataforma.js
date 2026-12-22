// Puente con la plataforma de Claude. Cada capacidad puede faltar (otra vista,
// sin permiso, sin sesión): todo lo que se exporta aquí funciona también sin ella.

const C = typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function'
  ? window.claude
  : null;

/** true cuando la página corre dentro de Claude (hay capacidades que pedir). */
export const enClaude = !!C;

const memo = new Map();

/** Pide una capacidad. Resuelve `null` si esta vista no la ofrece. */
export function usar(nombre) {
  if (!C) return Promise.resolve(null);
  if (!memo.has(nombre)) {
    memo.set(nombre, Promise.resolve().then(() => C.use(nombre)).catch(() => null));
  }
  return memo.get(nombre);
}

/** Espera una capacidad como máximo `ms`; resuelve `undefined` si aún no respondió. */
export function usarConLimite(nombre, ms) {
  return Promise.race([
    usar(nombre),
    new Promise((ok) => setTimeout(() => ok(undefined), ms)),
  ]);
}

// ---------------------------------------------------------------- descargas

/**
 * Entrega un archivo generado a la persona. Debe llamarse desde un clic.
 * @returns {Promise<'guardado'|'rechazado'>}
 */
export async function descargar(nombre, blob) {
  const downloads = await usarConLimite('downloads', 4000);
  if (downloads) {
    try {
      await downloads.save({ filename: nombre, data: blob });
      return 'guardado';
    } catch (e) {
      const code = e && e.code;
      if (code === 'declined') return 'rechazado';
      const copia = {
        rate_limited: 'Ya hay una descarga esperando tu confirmación. Respóndela y vuelve a intentar.',
        too_large: 'El archivo es demasiado grande para descargarlo desde aquí.',
        host_unavailable: 'Esta app no puede guardar archivos. Abre el cotizador en un navegador o en una computadora.',
        rejected_extension: 'Este tipo de archivo no se puede descargar desde aquí.',
        extension_not_enabled: 'Este formato no está disponible en esta vista.',
      };
      throw new Error(copia[code] || 'No se pudo guardar el archivo en esta vista.');
    }
  }
  if (enClaude) {
    throw new Error('Las descargas no están disponibles en esta vista. Abre el cotizador desde tu cuenta de Claude.');
  }
  // Fuera de Claude (copia local): descarga normal del navegador.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'guardado';
}

// ---------------------------------------------------------------- escritorio

/** Estado de la instalación como app de escritorio: 'available' | 'installed' | 'unavailable'. */
export async function estadoEscritorio() {
  const desktop = await usarConLimite('desktop', 6000);
  if (!desktop || !desktop.install) return { estado: 'unavailable', desktop: null };
  try {
    return { estado: await desktop.install.state(), desktop };
  } catch {
    return { estado: 'unavailable', desktop };
  }
}

/** Dibuja el ícono de la app instalada (solo dentro de su propia ventana). */
export async function ponerIconoEscritorio() {
  const desktop = await usarConLimite('desktop', 6000);
  if (!desktop || !desktop.app || !desktop.app.dock) return;
  try {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#1F6BFF');
    grad.addColorStop(1, '#0B2A66');
    g.fillStyle = grad;
    g.beginPath();
    g.roundRect(8, 8, 240, 240, 54);
    g.fill();
    // Tuerca hexagonal con la inicial.
    g.strokeStyle = '#ffffff';
    g.lineWidth = 16;
    g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = 128 + 78 * Math.cos(a), y = 128 + 78 * Math.sin(a);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.font = '700 84px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('L', 128, 134);
    await desktop.app.dock.setIcon(c.toDataURL('image/png'));
  } catch { /* sin ícono propio: la app sigue funcionando */ }
}

// ---------------------------------------------------------------- utilidades

/** Solo se enlazan direcciones https. Devuelve '' para todo lo demás. */
export function urlSegura(u) {
  const s = String(u || '').trim();
  if (!/^https:\/\//i.test(s)) return '';
  try {
    const x = new URL(s);
    return x.protocol === 'https:' ? x.href : '';
  } catch {
    return '';
  }
}

export function dominio(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function idCorto(prefijo = '') {
  const a = Math.random().toString(36).slice(2, 8);
  const b = Date.now().toString(36).slice(-4);
  return `${prefijo}${a}${b}`;
}
