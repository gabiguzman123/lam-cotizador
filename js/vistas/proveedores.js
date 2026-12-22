// Directorio de fuentes de repuestos en EE.UU., resultado de la investigación.

import { html, useState, Icono, Pill, Externo } from '../ui.js';
import { useEstado } from '../estado.js';
import { FUENTES, CLASES_FUENTE, TIPOS_UNIDAD } from '../fuentes.js';

const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function Proveedores() {
  useEstado();
  const [clase, setClase] = useState('usados');
  const [tipo, setTipo] = useState('');
  const [q, setQ] = useState('');
  const lista = FUENTES.filter((f) => f.clase === clase
    && (!tipo || f.tipos.includes(tipo))
    && (!q || plano([f.nombre, f.dominio, f.nota, ...f.marcas].join(' ')).includes(plano(q))));
  const info = CLASES_FUENTE.find((c) => c.id === clase);
  const verificadas = lista.filter((f) => f.verificado).length;

  return html`<div class="pila">
    <div class="encabezado">
      <div>
        <h1>Proveedores y fuentes</h1>
        <p>${FUENTES.length} fuentes de Estados Unidos investigadas en diciembre de 2026. El cotizador las usa para armar los enlaces y orientar a la IA.</p>
      </div>
    </div>

    <section class="tarjeta pila" style="gap:14px">
      <div class="fila-flex">
        <div class="segmento" role="tablist" aria-label="Clase de fuente">
          ${CLASES_FUENTE.map((c) => html`<button role="tab" aria-selected=${clase === c.id ? 'true' : 'false'} onClick=${() => setClase(c.id)}>
            ${c.nombre}<span class="chip">${FUENTES.filter((f) => f.clase === c.id).length}</span>
          </button>`)}
        </div>
      </div>
      <div class="fila-flex">
        <label class="buscador" style="max-width:320px;height:38px">
          <${Icono} n="buscar" t=${16} /><span class="sr">Filtrar fuentes</span>
          <input type="search" placeholder="Filtrar por nombre o marca" value=${q} onInput=${(e) => setQ(e.target.value)} />
        </label>
        <select class="entrada" style="width:auto;height:38px" value=${tipo} aria-label="Tipo de unidad" onChange=${(e) => setTipo(e.target.value)}>
          <option value="">Todos los tipos de unidad</option>
          ${TIPOS_UNIDAD.map((t) => html`<option value=${t.id}>${t.nombre}</option>`)}
        </select>
        <span class="tenue empuja" style="font-size:12px">${info ? info.nota : ''} ${lista.length} fuente${lista.length === 1 ? '' : 's'}, ${verificadas} con enlace probado.</span>
      </div>

      ${lista.length ? html`<div class="rejilla-3">
        ${lista.map((f) => html`<div class="fuente-tarjeta" key=${f.id}>
          <div class="fila-flex" style="flex-wrap:nowrap;align-items:flex-start">
            <div style="min-width:0;flex:1">
              <h4>${f.nombre}</h4>
              <div class="tenue mono" style="font-size:11.5px">${f.dominio}</div>
            </div>
            <${Pill} tono=${f.verificado ? 'bien' : 'aviso'}>${f.verificado ? 'Enlace probado' : 'Enlace sin probar'}<//>
          </div>
          <p>${f.nota}</p>
          <div class="etiquetas">
            ${f.pn ? html`<span class="chip">Enlace por código OEM</span>` : null}
            ${f.vin ? html`<span class="chip">Enlace por VIN</span>` : null}
            ${f.precio ? html`<span class="chip">Precio visible</span>` : null}
            ${f.login ? html`<span class="chip">Requiere cuenta</span>` : null}
            ${f.oficial ? html`<span class="chip">Oficial</span>` : null}
            ${(f.marcas.length ? f.marcas.slice(0, 5) : ['Todas las marcas']).map((m) => html`<span class="chip">${m}</span>`)}
            ${f.marcas.length > 5 ? html`<span class="chip">+${f.marcas.length - 5}</span>` : null}
          </div>
          <div style="margin-top:auto"><${Externo} clase="btn chico" href=${f.url}><${Icono} n="externo" t=${13} />Abrir sitio<//></div>
        </div>`)}
      </div>` : html`<div class="vacio"><strong>Sin fuentes con ese filtro</strong>Prueba con otro tipo de unidad o quita el texto de búsqueda.</div>`}

      <p class="tenue" style="font-size:12px">«Enlace probado» significa que el sitio o su enlace de búsqueda cargó y respondió durante la investigación de diciembre de 2026. «Enlace sin probar» significa que el sitio existe pero bloqueó la revisión automática: funciona en tu navegador, pero confirma el resultado la primera vez. eBay, Car-Part y LKQ están en este segundo grupo.</p>
    </section>
  </div>`;
}
