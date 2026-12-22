// Paso 6 — Margen de ganancia, gastos adicionales y precio final de cada cotización.

import { html, useState, Icono, Pill, Aviso, Numero } from '../ui.js';
import * as almacen from '../almacen.js';
import { actualizarCot } from '../estado.js';
import { idCorto } from '../plataforma.js';
import { resumen, dinero, porcentaje } from '../calculo.js';
import { ComposicionPrecio } from '../grafico.js';
import { NOMBRE_COT, lineaVacia } from './paso5.js';

function Simulador({ cot, tipo, moneda, bloqueado }) {
  const r = resumen(cot, tipo);
  const q = cot.cotizaciones[tipo];
  const ponerExtra = (id, campo, valor) => actualizarCot((c) => {
    const e = c.cotizaciones[tipo].extras.find((x) => x.id === id);
    if (e) e[campo] = valor;
  });
  return html`<section class=${`tarjeta simulador ${tipo}`}>
    <div class="tarjeta-cab" style="margin-bottom:0">
      <div>
        <h3 class="tarjeta-titulo">${NOMBRE_COT[tipo].corto}</h3>
        <div class="tarjeta-sub">Cotización N.º ${NOMBRE_COT[tipo].n}</div>
      </div>
      <${Pill} tono=${r.sinPrecio ? 'aviso' : r.items ? 'bien' : ''}>${r.conPrecio} de ${r.items} con precio<//>
    </div>

    <label class="campo" style="max-width:240px">
      <span>Margen de ganancia</span>
      <div class="con-sufijo"><i>%</i><${Numero} clase="der" valor=${q.margen} min=${0} max=${1000} etiqueta=${`Margen de ganancia de ${NOMBRE_COT[tipo].corto}`}
        onCambio=${(v) => !bloqueado && actualizarCot((c) => { c.cotizaciones[tipo].margen = v === null ? 0 : v; })} /></div>
      <small>Se escribe a mano para esta cotización. Cada repuesto puede tener el suyo en la tabla de abajo.</small>
    </label>

    <div class="sim-filas">
      <div class="sim-cifra"><span>Costo total</span><strong class="num">${dinero(r.costoTotal, moneda)}</strong></div>
      <div class="sim-cifra"><span>Ganancia</span><strong class="num">${dinero(r.ganancia, moneda)}</strong></div>
      <div class="sim-cifra final"><span>Precio final al cliente</span><strong class="num">${dinero(r.precioFinal, moneda)}</strong></div>
      <div class="sim-cifra"><span>Margen efectivo sobre el costo</span><strong class="num">${porcentaje(r.margenEfectivo)}</strong></div>
    </div>

    <div class="pila" style="gap:8px">
      <div class="fila-flex">
        <span class="etiqueta">Gastos adicionales</span>
        <button class="enlace-btn empuja" disabled=${bloqueado} onClick=${() => actualizarCot((c) => { c.cotizaciones[tipo].extras.push({ id: idCorto('x'), concepto: '', monto: 0, conMargen: false }); })}><${Icono} n="mas" t=${13} />Agregar gasto</button>
      </div>
      ${(q.extras || []).map((e) => html`<div class="extra-fila" key=${e.id}>
        <input class="entrada chica" value=${e.concepto} disabled=${bloqueado} placeholder="Concepto" aria-label="Concepto del gasto" onInput=${(ev) => ponerExtra(e.id, 'concepto', ev.target.value)} />
        <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${e.monto || null} placeholder="0.00" etiqueta=${`Monto de ${e.concepto || 'gasto'}`} onCambio=${(v) => !bloqueado && ponerExtra(e.id, 'monto', v === null ? 0 : v)} /></div>
        <label class="casilla" title="Si se marca, el margen de la cotización también se aplica a este gasto"><input type="checkbox" checked=${!!e.conMargen} disabled=${bloqueado} onChange=${(ev) => ponerExtra(e.id, 'conMargen', ev.target.checked)} />Con margen</label>
        <button class="btn icono peligro" aria-label=${`Quitar ${e.concepto || 'gasto'}`} disabled=${bloqueado} onClick=${() => actualizarCot((c) => { c.cotizaciones[tipo].extras = c.cotizaciones[tipo].extras.filter((x) => x.id !== e.id); })}><${Icono} n="basura" t=${14} /></button>
      </div>`)}
      ${!(q.extras || []).length ? html`<span class="tenue" style="font-size:12px">Sin gastos adicionales.</span>` : null}
    </div>
  </section>`;
}

export function Paso6({ cot, bloqueado, Pie }) {
  const [tipo, setTipo] = useState('usados');
  const moneda = almacen.ajustes().moneda;
  const ru = resumen(cot, 'usados');
  const rn = resumen(cot, 'nuevos');
  const r = tipo === 'usados' ? ru : rn;
  const ponerMargen = (id, v) => actualizarCot((c) => {
    const ls = c.cotizaciones[tipo].lineas;
    const l = ls[id] || (ls[id] = lineaVacia());
    l.margen = v;
  });
  const propios = r.lineas.filter((l) => l.calc.margenPropio).length;
  const composicion = [ru, rn].map((x) => ({
    nombre: x.tipo === 'usados' ? 'Usados' : 'Nuevos',
    repuestos: x.costoRepuestos, envios: x.envios, extras: x.extrasCosto, ganancia: x.ganancia, total: x.precioFinal,
  }));

  return html`<div class="pila">
    <section class="tarjeta pila" style="gap:8px">
      <div class="titulo-paso"><span>PASO 6</span><h2>Margen de ganancia y precio final</h2></div>
      <p class="tarjeta-sub">Define el margen de cada cotización, ajusta el de un repuesto si hace falta y agrega transporte, impuestos u otros costos. El precio final se calcula solo.</p>
    </section>

    <div class="rejilla-2">
      <${Simulador} cot=${cot} tipo="usados" moneda=${moneda} bloqueado=${bloqueado} />
      <${Simulador} cot=${cot} tipo="nuevos" moneda=${moneda} bloqueado=${bloqueado} />
    </div>

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Margen por repuesto</h3>
        <div class="segmento empuja" role="tablist" aria-label="Cotización que se muestra">
          ${['usados', 'nuevos'].map((t) => html`<button role="tab" aria-selected=${tipo === t ? 'true' : 'false'} onClick=${() => setTipo(t)}>${NOMBRE_COT[t].corto}</button>`)}
        </div>
      </div>
      ${r.lineas.length ? html`<div class="tabla-caja">
        <table class="tabla">
          <thead><tr>
            <th>N.º</th><th>Repuesto</th><th>Código OEM</th><th class="der">Cant.</th><th class="der">Precio</th><th class="der">Envío</th><th class="der">Subtotal costo</th>
            <th class="der">Margen %</th><th class="der">Precio al cliente</th><th class="der">Ganancia</th>
          </tr></thead>
          <tbody>
            ${r.lineas.map(({ n, rep, linea, calc }) => html`<tr key=${rep.id}>
              <td class="num">${n}</td>
              <td style="min-width:170px">${rep.nombreEs || rep.nombreEn}</td>
              <td class="mono">${rep.oem || '—'}</td>
              <td class="der num">${calc.cant}</td>
              <td class="der num">${calc.tienePrecio ? dinero(calc.precio, moneda) : html`<span class="tenue">Sin precio</span>`}</td>
              <td class="der num">${!calc.tienePrecio ? '—' : linea.envio === null || linea.envio === undefined || linea.envio === '' ? html`<span class="tenue">Por cotizar</span>` : dinero(calc.envio, moneda)}</td>
              <td class="der num">${calc.tienePrecio ? dinero(calc.costo, moneda) : '—'}</td>
              <td class="der" style="width:104px">
                <div class="con-sufijo"><i>%</i><${Numero} clase="chica der" valor=${calc.margenPropio ? calc.margen : null} placeholder=${String(r.margen)} min=${0} max=${1000}
                  etiqueta=${`Margen propio de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && ponerMargen(rep.id, v)} /></div>
              </td>
              <td class="der num">${calc.tienePrecio ? dinero(calc.subtotalCliente, moneda) : '—'}</td>
              <td class="der num">${calc.tienePrecio ? dinero(calc.ganancia, moneda) : '—'}</td>
            </tr>`)}
          </tbody>
          <tfoot>
            <tr><td colspan="6">Repuestos y envíos</td><td class="der num">${dinero(r.subtotalCosto, moneda)}</td><td></td><td class="der num">${dinero(r.subtotalCliente, moneda)}</td><td class="der num">${dinero(r.gananciaRepuestos, moneda)}</td></tr>
          </tfoot>
        </table>
      </div>` : html`<div class="vacio"><strong>Sin repuestos en esta cotización</strong>Identifica los repuestos en el paso 4 y carga sus precios en el paso 5.</div>`}
      <div class="fila-flex" style="align-items:flex-start">
        <p class="tenue" style="font-size:12px;max-width:520px">Deja vacío el margen de un repuesto para que use el ${porcentaje(r.margen)} de la cotización.${propios ? ` ${propios} repuesto${propios === 1 ? ' tiene' : 's tienen'} margen propio.` : ''} El precio al cliente se redondea por unidad, igual que en los documentos.</p>
        <div class="totales">
          <div><span>Repuestos y envíos (costo)</span><span class="num">${dinero(r.subtotalCosto, moneda)}</span></div>
          <div><span>Gastos adicionales (costo)</span><span class="num">${dinero(r.extrasCosto, moneda)}</span></div>
          <div><span>Costo total</span><span class="num">${dinero(r.costoTotal, moneda)}</span></div>
          <div><span>Ganancia</span><span class="num">${dinero(r.ganancia, moneda)}</span></div>
          <div class="total"><span>Precio final</span><span class="num">${dinero(r.precioFinal, moneda)}</span></div>
        </div>
      </div>
      ${r.sinPrecio ? html`<${Aviso}>${r.sinPrecio} repuesto${r.sinPrecio === 1 ? '' : 's'} sin precio en ${NOMBRE_COT[tipo].corto.toLowerCase()}: no suma${r.sinPrecio === 1 ? '' : 'n'} al total. Complétalo${r.sinPrecio === 1 ? '' : 's'} en el paso 5 o exclúyelo${r.sinPrecio === 1 ? '' : 's'} de esta cotización.<//>` : null}
    </section>

    <section class="tarjeta">
      <div class="tarjeta-cab">
        <h3 class="tarjeta-titulo">De qué se compone el precio final</h3>
        <span class="tarjeta-sub empuja">Las dos cotizaciones en la misma escala</span>
      </div>
      <${ComposicionPrecio} filas=${composicion} moneda=${moneda} />
    </section>

    <${Pie} siguiente="Generar documentos" />
  </div>`;
}
