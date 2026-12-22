// Panel: indicadores, flujo de cotizaciones por etapa, inspecciones pendientes y comparación.

import { html, Icono, Imagen, Pill, tiempoRelativo, iniciales, tituloUnidad } from '../ui.js';
import * as almacen from '../almacen.js';
import { useEstado, abrirCotizacion, nuevaCotizacion, irA, ETAPAS, etapaDe } from '../estado.js';
import { resumen, cotizacionLista, dinero, porcentaje } from '../calculo.js';
import { PrecioPorCotizacion } from '../grafico.js';

const TONO_PRIORIDAD = { alta: 'mal', media: 'aviso', baja: '' };

function Kpi({ icono, rotulo, valor, nota }) {
  return html`<div class="tarjeta kpi">
    <div class="kpi-icono"><${Icono} n=${icono} t=${22} /></div>
    <div>
      <div class="kpi-rotulo">${rotulo}</div>
      <div class="kpi-valor num">${valor}</div>
      <div class="kpi-nota">${nota}</div>
    </div>
  </div>`;
}

function Ficha({ cot, datos, moneda }) {
  const quien = (cot.cliente && cot.cliente.nombre) || (cot.unidad && cot.unidad.marca) || cot.numero;
  const total = datos.lista ? datos.res.precioFinal : 0;
  return html`<button class="ficha" onClick=${() => abrirCotizacion(cot.id)}>
    <div class="ficha-cab">
      <div class="avatar">${iniciales(quien)}</div>
      <div style="min-width:0">
        <div class="ficha-nombre">${tituloUnidad(cot)}</div>
        <div class="ficha-sub">${cot.numero}${cot.cliente && cot.cliente.nombre ? ` · ${cot.cliente.nombre}` : ''}</div>
      </div>
      <div class="ficha-hora">${tiempoRelativo(cot.actualizada)}</div>
    </div>
    <div class="ficha-img"><${Imagen} refImg=${(cot.fotos || [])[0]} alt="" tipo=${(cot.unidad && cot.unidad.tipo) || 'auto'} /></div>
    <div class="fila-flex" style="gap:6px">
      ${cot.ejemplo ? html`<${Pill} tono="info" sinPunto>Ejemplo<//>` : null}
      <span class="ficha-sub">${datos.items} repuesto${datos.items === 1 ? '' : 's'}</span>
      ${total ? html`<span class="ficha-sub num empuja"><strong>${dinero(total, moneda)}</strong></span>` : null}
    </div>
  </button>`;
}

export function Panel() {
  useEstado();
  const lista = almacen.listaCotizaciones();
  const moneda = almacen.ajustes().moneda;
  const soloLectura = almacen.info().soloLectura;

  const filas = lista.map((cot) => {
    const incluidos = (cot.repuestos || []).filter((r) => r.incluir !== false);
    // Solo cuenta como cotizado lo que ya se confirmó y tiene su ganancia escrita.
    return { cot, res: resumen(cot), lista: cotizacionLista(cot), items: incluidos.length, conOem: incluidos.filter((r) => r.oem).length, etapa: etapaDe(cot) };
  });

  // Las cifras cuentan solo cotizaciones reales; la de ejemplo se usa mientras no haya otra.
  const reales = filas.filter((f) => !f.cot.ejemplo);
  const base = reales.length ? reales : filas;
  const soloEjemplo = !reales.length && filas.length > 0;
  const totalRep = base.reduce((s, f) => s + f.items, 0);
  const totalOem = base.reduce((s, f) => s + f.conOem, 0);
  const confirmadas = base.filter((f) => f.lista);
  const venta = confirmadas.reduce((s, f) => s + f.res.precioFinal, 0);
  const costo = confirmadas.reduce((s, f) => s + f.res.costoTotal, 0);
  const ganancia = confirmadas.reduce((s, f) => s + f.res.ganancia, 0);
  const listas = confirmadas.length;

  const pendientes = [];
  for (const f of base) {
    for (const o of f.cot.danosOcultos || []) {
      if (!o.revisado) pendientes.push({ cot: f.cot, o });
    }
  }
  const orden = { alta: 0, media: 1, baja: 2 };
  pendientes.sort((a, b) => (orden[a.o.prioridad] ?? 1) - (orden[b.o.prioridad] ?? 1));

  const comparacion = confirmadas
    .filter((f) => f.res.precioFinal > 0)
    .slice(0, 6)
    .map((f) => ({ id: f.cot.id, etiqueta: f.cot.numero.replace(/^.*?-(\d{4}-\d+)$/, '$1'), titulo: tituloUnidad(f.cot), total: f.res.precioFinal, ganancia: f.res.ganancia }));

  return html`<div class="pila">
    <div class="encabezado">
      <div>
        <h1>Panel</h1>
        <p>${soloEjemplo ? 'Las cifras son de la cotización de ejemplo. Crea la tuya con «Nueva cotización».' : lista.length ? 'Así van tus cotizaciones de repuestos.' : 'Registra una unidad, elige las opciones de compra de sus repuestos nuevos y genera la cotización.'}</p>
      </div>
      <div class="encabezado-fin">
        <button class="btn pri" onClick=${nuevaCotizacion} disabled=${soloLectura}><${Icono} n="mas" t=${17} />Nueva cotización</button>
      </div>
    </div>

    <div class="kpis">
      <${Kpi} icono="doc" rotulo="Cotizaciones" valor=${base.length} nota=${`${listas} lista${listas === 1 ? '' : 's'} para enviar`} />
      <${Kpi} icono="tuerca" rotulo="Repuestos identificados" valor=${totalRep} nota=${`${totalOem} con código OEM`} />
      <${Kpi} icono="caja" rotulo="Venta cotizada" valor=${dinero(venta, moneda)} nota=${`Costo ${dinero(costo, moneda)}`} />
      <${Kpi} icono="dinero" rotulo="Ganancia" valor=${dinero(ganancia, moneda)} nota=${costo > 0 ? `${porcentaje((ganancia / costo) * 100)} sobre el costo` : 'De cotizaciones confirmadas'} />
    </div>

    <section class="tarjeta">
      <div class="tarjeta-cab">
        <h2 class="tarjeta-titulo">Flujo de cotizaciones</h2>
        <button class="enlace-btn empuja" onClick=${() => irA('cotizaciones')}>Ver todas <${Icono} n="flecha-der" t=${14} /></button>
      </div>
      <div class="tablero">
        ${ETAPAS.map((e) => {
          const enEtapa = filas.filter((f) => f.etapa === e.id);
          return html`<div class=${`col ${e.clase}`}>
            <div class="col-cab"><i></i>${e.nombre}<span class="chip">${enEtapa.length}</span></div>
            ${enEtapa.slice(0, 4).map((f) => html`<${Ficha} key=${f.cot.id} cot=${f.cot} datos=${f} moneda=${moneda} />`)}
            ${enEtapa.length > 4 ? html`<button class="enlace-btn" style="justify-content:center" onClick=${() => irA('cotizaciones')}>${enEtapa.length - 4} más</button>` : null}
            ${!enEtapa.length ? html`<div class="col-vacia">Sin cotizaciones en esta etapa</div>` : null}
          </div>`;
        })}
      </div>
    </section>

    <div class="rejilla-2">
      <section class="tarjeta">
        <div class="tarjeta-cab">
          <h2 class="tarjeta-titulo">Inspecciones físicas pendientes</h2>
          ${pendientes.length ? html`<span class="chip empuja">${pendientes.length}</span>` : null}
        </div>
        ${pendientes.length ? html`<div class="lista">
          ${pendientes.slice(0, 5).map(({ cot, o }) => html`<div class="renglon">
            <div class="miniatura"><${Icono} n="alerta" t=${20} /></div>
            <div class="renglon-principal">
              <div class="renglon-titulo">${o.zona}</div>
              <div class="renglon-sub">${tituloUnidad(cot)} · ${o.sospecha || o.inspeccion}</div>
            </div>
            <${Pill} tono=${TONO_PRIORIDAD[o.prioridad] || ''}>${o.prioridad === 'alta' ? 'Alta' : o.prioridad === 'baja' ? 'Baja' : 'Media'}<//>
            <button class="btn chico" onClick=${() => abrirCotizacion(cot.id, 4)}>Ver</button>
          </div>`)}
        </div>` : html`<div class="vacio"><strong>Nada por inspeccionar</strong>Aquí aparecen los posibles daños ocultos que la identificación marque para revisión mecánica.</div>`}
      </section>

      <section class="tarjeta">
        <div class="tarjeta-cab">
          <h2 class="tarjeta-titulo">Precio final por cotización</h2>
          <span class="tarjeta-sub empuja">Cotizaciones confirmadas</span>
        </div>
        <${PrecioPorCotizacion} datos=${comparacion} moneda=${moneda} onElegir=${(id) => abrirCotizacion(id, 6)} />
      </section>
    </div>
  </div>`;
}
