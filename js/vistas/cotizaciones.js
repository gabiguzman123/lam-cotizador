// Lista de cotizaciones con búsqueda.

import { html, Icono, Imagen, Pill, tiempoRelativo, tituloUnidad } from '../ui.js';
import * as almacen from '../almacen.js';
import { ui, useEstado, poner, irA, abrirCotizacion, nuevaCotizacion, duplicarCotizacion, confirmar, tostada, ETAPAS, etapaDe } from '../estado.js';
import { resumen, dinero, cotizacionLista } from '../calculo.js';

const TONO_ETAPA = { registro: 'azul', identificacion: 'info', cotizacion: 'aviso', documentos: 'bien' };

const plano = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function coincide(cot, q) {
  if (!q) return true;
  const u = cot.unidad || {};
  const texto = plano([
    cot.numero, cot.cliente && cot.cliente.nombre, cot.cliente && cot.cliente.contacto,
    u.marca, u.modelo, u.version, u.anio, cot.vin && cot.vin.valor,
    ...(cot.repuestos || []).flatMap((r) => [r.oem, r.nombreEs, r.nombreEn]),
  ].filter(Boolean).join(' '));
  return plano(q).split(/\s+/).filter(Boolean).every((p) => texto.includes(p));
}

export function borrarCotizacion(cot) {
  confirmar({
    titulo: `Eliminar ${cot.numero}`,
    texto: 'Se borran la cotización, sus fotos y sus precios. Esta acción no se puede deshacer.',
    etiqueta: 'Eliminar',
    peligro: true,
    accion: async () => {
      try {
        await almacen.eliminarCotizacion(cot.id);
        if (ui.cot && ui.cot.id === cot.id) { poner({ cot: null }); irA('cotizaciones'); }
        tostada(`Se eliminó ${cot.numero}.`);
      } catch (e) {
        tostada(e.message || 'No se pudo eliminar la cotización.', 'mal');
      }
    },
  });
}

export function Cotizaciones() {
  useEstado();
  const todas = almacen.listaCotizaciones();
  const lista = todas.filter((c) => coincide(c, ui.busqueda));
  const moneda = almacen.ajustes().moneda;
  const soloLectura = almacen.info().soloLectura;

  return html`<div class="pila">
    <div class="encabezado">
      <div>
        <h1>Cotizaciones</h1>
        <p>${ui.busqueda ? `${lista.length} de ${todas.length} coinciden con “${ui.busqueda}”.` : `${todas.length} cotizaci${todas.length === 1 ? 'ón' : 'ones'} guardada${todas.length === 1 ? '' : 's'}.`}</p>
      </div>
      <div class="encabezado-fin">
        ${ui.busqueda ? html`<button class="btn" onClick=${() => poner({ busqueda: '' })}>Quitar búsqueda</button>` : null}
        <button class="btn pri" onClick=${nuevaCotizacion} disabled=${soloLectura}><${Icono} n="mas" t=${17} />Nueva cotización</button>
      </div>
    </div>

    ${!todas.length ? html`<div class="tarjeta vacio">
      <strong>Todavía no hay cotizaciones</strong>
      Crea la primera: registra la unidad, sube las fotos del daño y el cotizador identifica los repuestos.
      <div style="margin-top:14px"><button class="btn pri" onClick=${nuevaCotizacion} disabled=${soloLectura}><${Icono} n="mas" t=${17} />Nueva cotización</button></div>
    </div>` : !lista.length ? html`<div class="tarjeta vacio">
      <strong>Sin resultados</strong>
      Ninguna cotización coincide con esa búsqueda. Prueba con el cliente, la marca, el VIN o un código OEM.
    </div>` : html`<div class="tarjeta" style="padding:0">
      <div class="tabla-caja" style="border:0">
        <table class="tabla">
          <thead><tr>
            <th>Unidad</th><th>N.º</th><th>Cliente</th><th>Etapa</th>
            <th class="der">Repuestos</th><th class="der">Costo</th><th class="der">Precio final</th><th>Actualizada</th><th></th>
          </tr></thead>
          <tbody>
            ${lista.map((cot) => {
              const r = resumen(cot);
              const lista = cotizacionLista(cot);
              const etapa = etapaDe(cot);
              const nEtapa = ETAPAS.find((e) => e.id === etapa);
              const items = (cot.repuestos || []).filter((r) => r.incluir !== false).length;
              return html`<tr class="pulsable" key=${cot.id} onClick=${() => abrirCotizacion(cot.id)}>
                <td>
                  <div class="fila-flex" style="flex-wrap:nowrap">
                    <div class="miniatura"><${Imagen} refImg=${(cot.fotos || [])[0]} alt="" tipo=${(cot.unidad && cot.unidad.tipo) || 'auto'} /></div>
                    <div style="min-width:0">
                      <div class="renglon-titulo">${tituloUnidad(cot)}</div>
                      <div class="renglon-sub mono">${(cot.vin && cot.vin.valor) || 'Sin VIN'}</div>
                    </div>
                  </div>
                </td>
                <td class="mono" style="white-space:nowrap">${cot.numero}${cot.ejemplo ? html` <${Pill} tono="info" sinPunto>Ejemplo<//>` : null}</td>
                <td>${(cot.cliente && cot.cliente.nombre) || html`<span class="tenue">Sin cliente</span>`}</td>
                <td><${Pill} tono=${TONO_ETAPA[etapa]}>${nEtapa ? nEtapa.nombre : etapa}<//></td>
                <td class="der num">${items}</td>
                <td class="der num">${r.costoTotal ? dinero(r.costoTotal, moneda) : '—'}</td>
                <td class="der num">${lista && r.precioFinal ? dinero(r.precioFinal, moneda) : html`<span class="tenue">${r.costoTotal ? 'Sin confirmar' : '—'}</span>`}</td>
                <td class="tenue" style="white-space:nowrap">${tiempoRelativo(cot.actualizada)}</td>
                <td>
                  <div class="fila-flex" style="flex-wrap:nowrap;gap:6px;justify-content:flex-end" onClick=${(e) => e.stopPropagation()}>
                    <button class="btn icono" title="Duplicar" aria-label=${`Duplicar ${cot.numero}`} disabled=${soloLectura} onClick=${() => duplicarCotizacion(cot.id)}><${Icono} n="copiar" t=${15} /></button>
                    <button class="btn icono peligro" title="Eliminar" aria-label=${`Eliminar ${cot.numero}`} disabled=${soloLectura} onClick=${() => borrarCotizacion(cot)}><${Icono} n="basura" t=${15} /></button>
                  </div>
                </td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>
    </div>`}
  </div>`;
}
