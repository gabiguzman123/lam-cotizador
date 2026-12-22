// Gráficos del cotizador, dibujados en SVG. Colores por rol (tokens --serie-n),
// etiquetas directas en tinta de texto, globo al pasar el cursor y tabla de datos.

import { html, useState } from './ui.js';
import { dinero } from './calculo.js';

function useGlobo() {
  const [g, setG] = useState(null);
  const mostrar = (e, titulo, lineas) => setG({ x: e.clientX, y: e.clientY, titulo, lineas });
  const ocultar = () => setG(null);
  const nodo = g
    ? html`<div class="globo" style=${`left:${Math.min(g.x + 14, window.innerWidth - 250)}px;top:${g.y + 14}px`}>
        <strong>${g.titulo}</strong>${g.lineas.map((l) => html`<div>${l}</div>`)}
      </div>`
    : null;
  return { mostrar, ocultar, nodo };
}

const SERIES_COMPOSICION = [
  { clave: 'repuestos', nombre: 'Repuestos', color: 'var(--serie-1)' },
  { clave: 'envios', nombre: 'Envíos', color: 'var(--serie-2)' },
  { clave: 'extras', nombre: 'Gastos adicionales', color: 'var(--serie-3)' },
  { clave: 'ganancia', nombre: 'Ganancia', color: 'var(--serie-4)' },
];

/** Barra con el extremo derecho redondeado y el izquierdo recto. */
function tramo(x, y, w, alto, redondo) {
  const r = Math.min(redondo ? 4 : 0, w / 2);
  if (w <= 0) return '';
  return `M${x},${y}h${w - r}a${r},${r} 0 0 1 ${r},${r}v${alto - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}z`;
}

/**
 * Composición del precio final: una barra apilada por cotización (usados, nuevos),
 * las dos en la misma escala para comparar.
 * @param {{filas: Array<{nombre: string, repuestos: number, envios: number, extras: number, ganancia: number, total: number}>}} p
 */
export function ComposicionPrecio({ filas, moneda = '$us' }) {
  const globo = useGlobo();
  const max = Math.max(1, ...filas.map((f) => f.total));
  const W = 640, margenIzq = 76, margenDer = 108, alto = 26, paso = 50;
  const ancho = W - margenIzq - margenDer;
  const H = filas.length * paso + 8;
  const hayDatos = filas.some((f) => f.total > 0);
  if (!hayDatos) {
    return html`<div class="vacio"><strong>Aún no hay precios</strong>Carga precios en el paso 5 para comparar las dos cotizaciones.</div>`;
  }
  return html`<div class="pila" style="gap:10px">
    <div class="leyenda">
      ${SERIES_COMPOSICION.map((s) => html`<span><i style=${`background:${s.color}`}></i>${s.nombre}</span>`)}
    </div>
    <svg class="grafico" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Composición del precio final de cada cotización">
      ${filas.map((f, i) => {
        const y = i * paso + 10;
        let x = margenIzq;
        const partes = SERIES_COMPOSICION.map((s) => ({ ...s, valor: Math.max(0, f[s.clave] || 0) })).filter((s) => s.valor > 0);
        return html`<g>
          <text x=${margenIzq - 10} y=${y + alto / 2 + 4} text-anchor="end">${f.nombre}</text>
          ${partes.map((s, k) => {
            const w = (s.valor / max) * ancho;
            const hueco = k < partes.length - 1 ? 2 : 0;
            const d = tramo(x, y, Math.max(0.5, w - hueco), alto, k === partes.length - 1);
            const x0 = x;
            x += w;
            return html`<path d=${d} fill=${s.color}
              onMouseMove=${(e) => globo.mostrar(e, `${f.nombre}: ${s.nombre}`, [dinero(s.valor, moneda), `${Math.round((s.valor / f.total) * 100)} % del precio final`])}
              onMouseLeave=${globo.ocultar}><title>${`${s.nombre}: ${dinero(s.valor, moneda)}`}</title></path>`;
          })}
          <text class="valor num" x=${margenIzq + (f.total / max) * ancho + 8} y=${y + alto / 2 + 4}>${dinero(f.total, moneda)}</text>
        </g>`;
      })}
      <line class="eje" x1=${margenIzq} y1="4" x2=${margenIzq} y2=${H - 4} />
    </svg>
    <details class="tabla-datos">
      <summary>Ver los datos en tabla</summary>
      <div class="tabla-caja" style="margin-top:8px">
        <table class="tabla">
          <thead><tr><th>Cotización</th>${SERIES_COMPOSICION.map((s) => html`<th class="der">${s.nombre}</th>`)}<th class="der">Precio final</th></tr></thead>
          <tbody>
            ${filas.map((f) => html`<tr><td>${f.nombre}</td>${SERIES_COMPOSICION.map((s) => html`<td class="der num">${dinero(f[s.clave] || 0, moneda)}</td>`)}<td class="der num"><strong>${dinero(f.total, moneda)}</strong></td></tr>`)}
          </tbody>
        </table>
      </div>
    </details>
    ${globo.nodo}
  </div>`;
}

function escalaBonita(max) {
  if (max <= 0) return { tope: 1, marcas: [0, 1] };
  const bruto = max / 4;
  const pot = Math.pow(10, Math.floor(Math.log10(bruto)));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((p) => p >= bruto) || bruto;
  const tope = Math.ceil(max / paso) * paso;
  const marcas = [];
  for (let v = 0; v <= tope + paso / 2; v += paso) marcas.push(Math.round(v * 100) / 100);
  return { tope, marcas };
}

const corto = (v) => (v >= 1000 ? `${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} mil` : v.toLocaleString('en-US', { maximumFractionDigits: 0 }));

/**
 * Precio final al cliente por cotización: usados frente a nuevos.
 * @param {{datos: Array<{id: string, etiqueta: string, titulo: string, usados: number, nuevos: number}>}} p
 */
export function UsadosVsNuevos({ datos, moneda = '$us', onElegir }) {
  const globo = useGlobo();
  const validos = datos.filter((d) => d.usados > 0 || d.nuevos > 0);
  if (!validos.length) {
    return html`<div class="vacio"><strong>Sin precios todavía</strong>Aquí verás cuánto cuesta cada cotización con repuestos usados y con nuevos.</div>`;
  }
  const { tope, marcas } = escalaBonita(Math.max(...validos.flatMap((d) => [d.usados, d.nuevos])));
  const W = 640, H = 250, izq = 54, der = 12, arriba = 14, abajo = 34;
  const ancho = W - izq - der, alto = H - arriba - abajo;
  const banda = ancho / validos.length;
  const barra = Math.min(34, (banda - 22) / 2);
  const y = (v) => arriba + alto - (v / tope) * alto;
  const cima = (x, v) => {
    const h = (v / tope) * alto;
    if (h <= 0) return '';
    const r = Math.min(4, barra / 2, h);
    return `M${x},${arriba + alto}v${-(h - r)}a${r},${r} 0 0 1 ${r},${-r}h${barra - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - r}z`;
  };
  const etiquetar = validos.length <= 4;
  return html`<div class="pila" style="gap:10px">
    <div class="leyenda">
      <span><i style="background:var(--serie-1)"></i>Usados originales</span>
      <span><i style="background:var(--serie-2)"></i>Nuevos originales</span>
    </div>
    <svg class="grafico" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Precio final al cliente por cotización, usados frente a nuevos">
      ${marcas.map((m) => html`<g>
        <line class="guia" x1=${izq} x2=${W - der} y1=${y(m)} y2=${y(m)} />
        <text class="num" x=${izq - 8} y=${y(m) + 4} text-anchor="end">${corto(m)}</text>
      </g>`)}
      ${validos.map((d, i) => {
        const cx = izq + banda * i + banda / 2;
        const x1 = cx - barra - 1, x2 = cx + 1;
        const hover = (serie, v) => (e) => globo.mostrar(e, d.titulo, [`${serie}: ${dinero(v, moneda)}`, d.etiqueta]);
        return html`<g style=${onElegir ? 'cursor:pointer' : ''} onClick=${() => onElegir && onElegir(d.id)}>
          ${d.usados > 0 ? html`<path d=${cima(x1, d.usados)} fill="var(--serie-1)" onMouseMove=${hover('Usados', d.usados)} onMouseLeave=${globo.ocultar} />` : null}
          ${d.nuevos > 0 ? html`<path d=${cima(x2, d.nuevos)} fill="var(--serie-2)" onMouseMove=${hover('Nuevos', d.nuevos)} onMouseLeave=${globo.ocultar} />` : null}
          ${etiquetar && d.usados > 0 ? html`<text class="valor num" x=${x1 + barra / 2} y=${y(d.usados) - 5} text-anchor="middle">${corto(d.usados)}</text>` : null}
          ${etiquetar && d.nuevos > 0 ? html`<text class="valor num" x=${x2 + barra / 2} y=${y(d.nuevos) - 5} text-anchor="middle">${corto(d.nuevos)}</text>` : null}
          <text x=${cx} y=${H - 12} text-anchor="middle">${d.etiqueta}</text>
        </g>`;
      })}
      <line class="eje" x1=${izq} x2=${W - der} y1=${arriba + alto} y2=${arriba + alto} />
    </svg>
    <details class="tabla-datos">
      <summary>Ver los datos en tabla</summary>
      <div class="tabla-caja" style="margin-top:8px">
        <table class="tabla">
          <thead><tr><th>Cotización</th><th>Unidad</th><th class="der">Usados</th><th class="der">Nuevos</th></tr></thead>
          <tbody>${validos.map((d) => html`<tr><td class="mono">${d.etiqueta}</td><td>${d.titulo}</td><td class="der num">${d.usados ? dinero(d.usados, moneda) : '—'}</td><td class="der num">${d.nuevos ? dinero(d.nuevos, moneda) : '—'}</td></tr>`)}</tbody>
        </table>
      </div>
    </details>
    ${globo.nodo}
  </div>`;
}
