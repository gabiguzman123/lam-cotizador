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
 * Composición del precio final: una barra apilada por fila, todas en la misma escala.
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
    return html`<div class="vacio"><strong>Aún no hay precios</strong>Elige las opciones de compra en el paso 5 para ver de qué se compone el precio.</div>`;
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
 * Precio final al cliente de cada cotización confirmada, con su ganancia.
 * @param {{datos: Array<{id: string, etiqueta: string, titulo: string, total: number, ganancia: number}>}} p
 */
export function PrecioPorCotizacion({ datos, moneda = '$us', onElegir }) {
  const globo = useGlobo();
  const validos = datos.filter((d) => d.total > 0);
  if (!validos.length) {
    return html`<div class="vacio"><strong>Sin cotizaciones confirmadas</strong>Aquí verás el precio final de cada cotización cuando confirmes las opciones elegidas y escribas la ganancia.</div>`;
  }
  const { tope, marcas } = escalaBonita(Math.max(...validos.map((d) => d.total)));
  const W = 640, H = 250, izq = 54, der = 12, arriba = 14, abajo = 34;
  const ancho = W - izq - der, alto = H - arriba - abajo;
  const banda = ancho / validos.length;
  const barra = Math.min(44, banda - 22);
  const y = (v) => arriba + alto - (v / tope) * alto;
  const cima = (x, v) => {
    const h = (v / tope) * alto;
    if (h <= 0) return '';
    const r = Math.min(4, barra / 2, h);
    return `M${x},${arriba + alto}v${-(h - r)}a${r},${r} 0 0 1 ${r},${-r}h${barra - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - r}z`;
  };
  const etiquetar = validos.length <= 5;
  return html`<div class="pila" style="gap:10px">
    <svg class="grafico" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label="Precio final al cliente de cada cotización confirmada">
      ${marcas.map((m) => html`<g>
        <line class="guia" x1=${izq} x2=${W - der} y1=${y(m)} y2=${y(m)} />
        <text class="num" x=${izq - 8} y=${y(m) + 4} text-anchor="end">${corto(m)}</text>
      </g>`)}
      ${validos.map((d, i) => {
        const cx = izq + banda * i + banda / 2;
        const x = cx - barra / 2;
        return html`<g style=${onElegir ? 'cursor:pointer' : ''} onClick=${() => onElegir && onElegir(d.id)}>
          <path d=${cima(x, d.total)} fill="var(--serie-1)"
            onMouseMove=${(e) => globo.mostrar(e, d.titulo, [`Precio final: ${dinero(d.total, moneda)}`, `Ganancia: ${dinero(d.ganancia, moneda)}`, d.etiqueta])} onMouseLeave=${globo.ocultar} />
          ${etiquetar ? html`<text class="valor num" x=${cx} y=${y(d.total) - 5} text-anchor="middle">${corto(d.total)}</text>` : null}
          <text x=${cx} y=${H - 12} text-anchor="middle">${d.etiqueta}</text>
        </g>`;
      })}
      <line class="eje" x1=${izq} x2=${W - der} y1=${arriba + alto} y2=${arriba + alto} />
    </svg>
    <details class="tabla-datos">
      <summary>Ver los datos en tabla</summary>
      <div class="tabla-caja" style="margin-top:8px">
        <table class="tabla">
          <thead><tr><th>Cotización</th><th>Unidad</th><th class="der">Precio final</th><th class="der">Ganancia</th></tr></thead>
          <tbody>${validos.map((d) => html`<tr><td class="mono">${d.etiqueta}</td><td>${d.titulo}</td><td class="der num">${dinero(d.total, moneda)}</td><td class="der num">${dinero(d.ganancia, moneda)}</td></tr>`)}</tbody>
        </table>
      </div>
    </details>
    ${globo.nodo}
  </div>`;
}
