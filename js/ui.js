// Piezas de interfaz compartidas: íconos, pictogramas, imagen, modal y utilidades de texto.

import { urlImagen, blobImagen } from './almacen.js';

const P = window.htmPreact;
export const { h, html, render, useState, useEffect, useRef, useMemo, useCallback, useReducer } = P;

const ICONOS = {
  panel: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  doc: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  buscar: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  ajustes: '<path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h10M20 18h0"/><circle cx="15" cy="6" r="2.2"/><circle cx="9" cy="12" r="2.2"/><circle cx="17" cy="18" r="2.2"/>',
  tienda: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0A2.7 2.7 0 0 0 20 9"/><path d="M5 12v8h14v-8"/><path d="M10 20v-5h4v5"/>',
  foto: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-8 8"/>',
  subir: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  descargar: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/>',
  chispa: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.7 2.3L22 18l-2.3.7L19 21l-.7-2.3L16 18l2.3-.7z"/>',
  mundo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alerta: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5"/><path d="M12 17.2v.3"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.8v.3"/>',
  externo: '<path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"/>',
  basura: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>',
  'flecha-der': '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  'flecha-izq': '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  reloj: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  escudo: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.6-7 9.5-4.1-1.9-7-5.2-7-9.5V6z"/><path d="m9 12 2.2 2.2L15 10.5"/>',
  llave: '<path d="M15 5a4.2 4.2 0 0 0-4 5.6L4.6 17a1.7 1.7 0 0 0 2.4 2.4l6.4-6.4A4.2 4.2 0 0 0 19 9l-2.6 2.6-2-.6-.6-2L16.4 6.4A4.2 4.2 0 0 0 15 5z"/>',
  caja: '<path d="M12 3 4 7v10l8 4 8-4V7z"/><path d="M4 7l8 4 8-4"/><path d="M12 11v10"/>',
  dinero: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.5-.8-1.4-1.2-2.5-1.2-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2 2.7.8 2.7 2-1.2 2-2.7 2c-1.2 0-2.2-.5-2.7-1.4"/><path d="M12 6.5V8M12 16v1.5"/>',
  porcentaje: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  alto: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  ojo: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  copiar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  tabla: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  girar: '<path d="M12 3a9 9 0 1 0 9 9"/>',
  camara: '<path d="M4 8h3l1.5-2.5h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.5M3.5 12h.5M3.5 18h.5"/>',
  pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  tuerca: '<path d="M12 2.8 20 7.4v9.2l-8 4.6-8-4.6V7.4z"/><circle cx="12" cy="12" r="3.2"/>',
  enlace: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  nube: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10.5a3.8 3.8 0 0 1-.5 7.5z"/>',
};

export function Icono({ n, t = 18, clase = '' }) {
  return html`<svg class=${clase} width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
    dangerouslySetInnerHTML=${{ __html: ICONOS[n] || '' }}></svg>`;
}

const PICTOS = {
  auto: '<path d="M5 31v-6.5l7-2.2 7.5-9.3h20l11 9.3 15 3.2c2.2.5 3.5 2.2 3.5 4.3V31h-5"/><path d="M5 31h6M27 31h22"/><circle cx="19" cy="32" r="6.5"/><circle cx="57" cy="32" r="6.5"/><path d="M23.5 22.5 29 15.5h9v7M42 15.5l7.5 7"/>',
  moto: '<circle cx="14" cy="31" r="8.5"/><circle cx="62" cy="31" r="8.5"/><path d="M14 31l10-12h17l8 12H29l-5-12"/><path d="M41 19l5-6h7M49 31l8-15"/><path d="M24 19h-8"/>',
  camioneta: '<path d="M4 31V19h24l6-8h14l8 10 12 2.5c2 .5 3 2 3 4V31h-4"/><path d="M4 31h5M27 31h22"/><circle cx="18" cy="32" r="6.5"/><circle cx="58" cy="32" r="6.5"/><path d="M34 11v10h22M4 23h24"/>',
  camion: '<path d="M3 30V8h40v22"/><path d="M43 14h14l11 10v6h-4"/><path d="M3 30h4M23 30h22"/><circle cx="15" cy="32" r="6"/><circle cx="54" cy="32" r="6"/><path d="M49 14v8h16"/>',
  maquinaria: '<rect x="6" y="30" width="36" height="9" rx="4.5"/><path d="M12 30V19h22v11"/><path d="M19 19v-8h11l4 8"/><path d="M34 22l16-14 14 12"/><path d="M64 20l5 12h-10l-3-7"/><path d="M12 34.5h24"/>',
};

export function Pictograma({ tipo, clase = '' }) {
  return html`<svg class=${clase} viewBox="0 0 76 44" fill="none" stroke="currentColor" stroke-width="2"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
    dangerouslySetInnerHTML=${{ __html: PICTOS[tipo] || PICTOS.auto }}></svg>`;
}

/** URL de una imagen guardada; las que viven en este navegador se cargan al vuelo. */
export function useUrlImagen(ref) {
  const clave = ref ? ref.asset || ref.local || '' : '';
  const [url, setUrl] = useState(() => (ref ? urlImagen(ref) : ''));
  useEffect(() => {
    let vivo = true;
    if (!ref) { setUrl(''); return undefined; }
    const directa = urlImagen(ref);
    if (directa) { setUrl(directa); return undefined; }
    blobImagen(ref).then(() => { if (vivo) setUrl(urlImagen(ref)); });
    return () => { vivo = false; };
  }, [clave]);
  return url;
}

export function Imagen({ refImg, alt = '', tipo = 'auto' }) {
  const url = useUrlImagen(refImg);
  if (!url) return html`<${Pictograma} tipo=${tipo} />`;
  return html`<img src=${url} alt=${alt} loading="lazy" />`;
}

export function Pill({ tono = '', children, sinPunto = false }) {
  return html`<span class=${`pill ${tono} ${sinPunto ? 'sin-punto' : ''}`}>${children}</span>`;
}

export function Modal({ titulo, onCerrar, children, ancho = false, pie = null }) {
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, []);
  return html`<div class="velo" onMouseDown=${(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
    <div class=${`modal ${ancho ? 'ancho' : ''}`} role="dialog" aria-modal="true" aria-label=${titulo}>
      <div class="fila-flex">
        <h3>${titulo}</h3>
        <button class="btn icono empuja" onClick=${onCerrar} aria-label="Cerrar"><${Icono} n="x" t=${16} /></button>
      </div>
      ${children}
      ${pie ? html`<div class="modal-pie">${pie}</div>` : null}
    </div>
  </div>`;
}

export function Aviso({ tono = '', icono = 'alerta', children }) {
  return html`<div class=${`aviso-caja ${tono}`}><${Icono} n=${icono} t=${17} /><div>${children}</div></div>`;
}

/** Enlace externo seguro: solo https, se abre fuera de la página. */
export function Externo({ href, children, clase = '' }) {
  if (!href || !/^https:\/\//i.test(href)) return html`<span class=${clase}>${children}</span>`;
  return html`<a class=${clase} href=${href} target="_blank" rel="noopener noreferrer">${children}</a>`;
}

/** Lee un número escrito a mano: acepta coma o punto decimal y separadores de miles. */
export function leerNumero(texto) {
  let t = String(texto ?? '').replace(/[^0-9.,-]/g, '');
  if (!t) return null;
  const neg = t.startsWith('-');
  t = t.replace(/-/g, '');
  const coma = t.lastIndexOf(',');
  const punto = t.lastIndexOf('.');
  if (coma >= 0 && punto >= 0) {
    // Con los dos signos, el último es el decimal: 1,800.50 y 1.800,50 valen lo mismo.
    const dec = coma > punto ? ',' : '.';
    const mil = dec === ',' ? '.' : ',';
    t = t.split(mil).join('').replace(dec, '.');
  } else if (coma >= 0) {
    // Solo comas: 1,800 es mil ochocientos; 1,5 y 12,50 son decimales.
    const partes = t.split(',');
    const miles = partes.length > 2 || (partes[1].length === 3 && partes[0].length >= 1 && partes[0].length <= 3 && partes[0] !== '0');
    t = miles ? partes.join('') : t.replace(',', '.');
  } else if (punto >= 0 && t.split('.').length > 2) {
    // Varios puntos solo pueden ser separadores de miles: 1.234.567.
    t = t.split('.').join('');
  }
  const n = parseFloat(t);
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** Campo numérico: mientras se escribe conserva el texto tal cual; avisa el número leído. */
export function Numero({ valor, onCambio, clase = '', placeholder = '', min = 0, max = null, etiqueta = '' }) {
  const [texto, setTexto] = useState(null);
  const base = valor === null || valor === undefined || valor === '' ? '' : String(valor);
  const mostrado = texto !== null ? texto : base;
  return html`<input class=${`entrada ${clase}`} inputmode="decimal" autocomplete="off" placeholder=${placeholder}
    aria-label=${etiqueta || placeholder} value=${mostrado}
    onFocus=${(e) => { setTexto(base); const el = e.target; setTimeout(() => { try { el.select(); } catch { /* sin selección */ } }, 0); }}
    onInput=${(e) => {
      const t = e.target.value;
      setTexto(t);
      let n = leerNumero(t);
      if (n !== null) {
        if (n < min) n = min;
        if (max !== null && n > max) n = max;
      }
      onCambio(n);
    }}
    onBlur=${() => setTexto(null)} />`;
}

// ------------------------------------------------------------------ texto

export function tiempoRelativo(iso) {
  if (!iso) return '';
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (!Number.isFinite(d)) return '';
  if (d < 60) return 'ahora';
  if (d < 3600) return `hace ${Math.floor(d / 60)} min`;
  if (d < 86400) return `hace ${Math.floor(d / 3600)} h`;
  if (d < 86400 * 7) return `hace ${Math.floor(d / 86400)} d`;
  return fechaCorta(iso);
}

export function fechaCorta(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fechaLarga(iso) {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function iniciales(texto) {
  const p = String(texto || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return '··';
  return (p[0][0] + (p[1] ? p[1][0] : p[0][1] || '')).toUpperCase();
}

export function tituloUnidad(cot) {
  const u = (cot && cot.unidad) || {};
  const t = [u.anio, u.marca, u.modelo, u.version].filter(Boolean).join(' ');
  return t || 'Unidad sin registrar';
}
