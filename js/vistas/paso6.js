// Paso 6 — Ganancia y precio final. Solo se abre con la selección del paso 5 confirmada;
// el porcentaje de ganancia se escribe a mano.

import { html, Icono, Pill, Aviso, Numero } from '../ui.js';
import * as almacen from '../almacen.js';
import { actualizarCot, irPaso } from '../estado.js';
import { idCorto } from '../plataforma.js';
import { resumen, seleccion, margenDefinido, dinero, porcentaje, num, TIPO } from '../calculo.js';
import { ComposicionPrecio } from '../grafico.js';
import { lineaVacia } from './paso5.js';

/** Pantalla que reemplaza a los pasos 6 y 7 mientras la selección no esté confirmada. */
export function Cerrado({ n, titulo, s }) {
  const falta = s.dentro - s.elegidos;
  return html`<section class="tarjeta cerrado">
    <div class="cerrado-icono"><${Icono} n="escudo" t=${26} /></div>
    <div class="titulo-paso" style="justify-content:center"><span>PASO ${n}</span><h2>${titulo}</h2></div>
    <p><strong>${s.cambio ? 'Cambiaste algo después de confirmar.' : 'Primero confirma tu selección.'}</strong></p>
    <p class="tarjeta-sub" style="max-width:520px">
      ${!s.total
        ? 'Todavía no hay repuestos. Identifícalos en el paso 4 y elige sus opciones de compra en el paso 5.'
        : s.completa
          ? `Ya elegiste una opción en los ${s.dentro} repuesto${s.dentro === 1 ? '' : 's'}. Pulsa «Confirmar selección» en el paso 5 y la cotización se arma solo con lo que elegiste.`
          : `La cotización se arma solo con las opciones que elijas y confirmes. Llevas ${s.elegidos} de ${s.dentro} repuestos elegidos${falta > 0 ? `: falta${falta === 1 ? '' : 'n'} ${falta}` : ''}.`}
    </p>
    <button class="btn pri" onClick=${() => irPaso(s.total ? 5 : 4)}><${Icono} n="flecha-izq" t=${16} />${s.total ? 'Ir a elegir y confirmar' : 'Ir al paso 4'}</button>
  </section>`;
}

function Ganancia({ cot, r, moneda, bloqueado, sugerida }) {
  const q = cot.cotizaciones[TIPO];
  const conMargen = margenDefinido(cot);
  const ponerMargen = (v) => actualizarCot((c) => { c.cotizaciones[TIPO].margen = v; });
  const ponerExtra = (id, campo, valor) => actualizarCot((c) => {
    const e = c.cotizaciones[TIPO].extras.find((x) => x.id === id);
    if (e) e[campo] = valor;
  });
  return html`<section class="tarjeta simulador">
    <div class="tarjeta-cab" style="margin-bottom:0">
      <div>
        <h3 class="tarjeta-titulo">Porcentaje de ganancia</h3>
        <div class="tarjeta-sub">Se aplica sobre el costo de cada repuesto elegido y su envío.</div>
      </div>
      <${Pill} tono="bien">${r.items} repuesto${r.items === 1 ? '' : 's'} confirmado${r.items === 1 ? '' : 's'}<//>
    </div>

    <div class="fila-flex" style="align-items:flex-end">
      <label class="campo" style="width:220px">
        <span>Ganancia sobre el costo</span>
        <div class="con-sufijo"><i>%</i><${Numero} clase=${`der grande ${conMargen ? '' : 'pendiente'}`} valor=${q.margen} min=${0} max=${1000} placeholder="Escribe el %" etiqueta="Porcentaje de ganancia"
          onCambio=${(v) => !bloqueado && ponerMargen(v)} /></div>
      </label>
      ${!conMargen && sugerida !== null ? html`<button class="btn" disabled=${bloqueado} onClick=${() => ponerMargen(sugerida)}>Usar ${porcentaje(sugerida)}, tu ganancia habitual</button>` : null}
    </div>
    ${conMargen ? null : html`<${Aviso} tono="info" icono="porcentaje">Escribe a mano el porcentaje de ganancia de esta cotización. Hasta entonces el precio final no se calcula ni se generan los documentos.<//>`}

    <div class="sim-filas">
      <div class="sim-cifra"><span>Costo total</span><strong class="num">${dinero(r.costoTotal, moneda)}</strong></div>
      <div class="sim-cifra"><span>Ganancia</span><strong class="num">${conMargen ? dinero(r.ganancia, moneda) : '—'}</strong></div>
      <div class="sim-cifra final"><span>Precio final al cliente</span><strong class="num">${conMargen ? dinero(r.precioFinal, moneda) : '—'}</strong></div>
      <div class="sim-cifra"><span>Ganancia efectiva sobre el costo</span><strong class="num">${conMargen ? porcentaje(r.margenEfectivo) : '—'}</strong></div>
    </div>

    <div class="pila" style="gap:8px">
      <div class="fila-flex">
        <span class="etiqueta">Gastos adicionales</span>
        <button class="enlace-btn empuja" disabled=${bloqueado} onClick=${() => actualizarCot((c) => { c.cotizaciones[TIPO].extras.push({ id: idCorto('x'), concepto: '', monto: 0, conMargen: false }); })}><${Icono} n="mas" t=${13} />Agregar gasto</button>
      </div>
      ${(q.extras || []).map((e) => html`<div class="extra-fila" key=${e.id}>
        <input class="entrada chica" value=${e.concepto} disabled=${bloqueado} placeholder="Concepto" aria-label="Concepto del gasto" onInput=${(ev) => ponerExtra(e.id, 'concepto', ev.target.value)} />
        <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${e.monto || null} placeholder="0.00" etiqueta=${`Monto de ${e.concepto || 'gasto'}`} onCambio=${(v) => !bloqueado && ponerExtra(e.id, 'monto', v === null ? 0 : v)} /></div>
        <label class="casilla" title="Si se marca, la ganancia de la cotización también se aplica a este gasto"><input type="checkbox" checked=${!!e.conMargen} disabled=${bloqueado} onChange=${(ev) => ponerExtra(e.id, 'conMargen', ev.target.checked)} />Con ganancia</label>
        <button class="btn icono peligro" aria-label=${`Quitar ${e.concepto || 'gasto'}`} disabled=${bloqueado} onClick=${() => actualizarCot((c) => { c.cotizaciones[TIPO].extras = c.cotizaciones[TIPO].extras.filter((x) => x.id !== e.id); })}><${Icono} n="basura" t=${14} /></button>
      </div>`)}
      ${!(q.extras || []).length ? html`<span class="tenue" style="font-size:12px">Sin gastos adicionales.</span>` : null}
    </div>
  </section>`;
}

export function Paso6({ cot, bloqueado, Pie }) {
  const aj = almacen.ajustes();
  const moneda = aj.moneda;
  const s = seleccion(cot);
  if (!s.confirmada) {
    return html`<div class="pila">
      <${Cerrado} n=${6} titulo="Ganancia y precio final" s=${s} />
      <${Pie} siguiente="Generar documentos" cerrado=${true} />
    </div>`;
  }
  const r = resumen(cot);
  const conMargen = margenDefinido(cot);
  const sugerida = aj.margenNuevos === null || aj.margenNuevos === undefined || aj.margenNuevos === '' ? null : num(aj.margenNuevos);
  const ponerMargenLinea = (id, v) => actualizarCot((c) => {
    const ls = c.cotizaciones[TIPO].lineas;
    const l = ls[id] || (ls[id] = lineaVacia());
    l.margen = v;
  });
  const propios = r.lineas.filter((l) => l.calc.margenPropio).length;
  const composicion = [{ nombre: 'Cotización', repuestos: r.costoRepuestos, envios: r.envios, extras: r.extrasCosto, ganancia: conMargen ? r.ganancia : 0, total: conMargen ? r.precioFinal : r.costoTotal }];

  return html`<div class="pila">
    <section class="tarjeta pila" style="gap:8px">
      <div class="titulo-paso"><span>PASO 6</span><h2>Ganancia y precio final</h2></div>
      <p class="tarjeta-sub">Tu selección está confirmada: aquí están solo las opciones que elegiste. Escribe el porcentaje de ganancia, ajusta el de un repuesto si hace falta y agrega transporte, impuestos u otros costos. El precio final se calcula con eso.</p>
    </section>

    <${Ganancia} cot=${cot} r=${r} moneda=${moneda} bloqueado=${bloqueado} sugerida=${sugerida} />

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Opciones elegidas y ganancia por repuesto</h3>
        <button class="enlace-btn empuja" onClick=${() => irPaso(5)}>Cambiar una opción</button>
      </div>
      <div class="tabla-caja">
        <table class="tabla">
          <thead><tr>
            <th>N.º</th><th>Repuesto</th><th>Proveedor elegido</th><th class="der">Cant.</th><th class="der">Precio</th><th class="der">Envío</th><th class="der">Subtotal costo</th>
            <th class="der">Ganancia %</th><th class="der">Precio al cliente</th><th class="der">Ganancia</th>
          </tr></thead>
          <tbody>
            ${r.lineas.map(({ n, rep, linea, calc }) => html`<tr key=${rep.id}>
              <td class="num">${n}</td>
              <td style="min-width:170px">${rep.nombreEs || rep.nombreEn}<div class="mono tenue" style="font-size:11px">${rep.oem || 'Sin código OEM'}</div></td>
              <td style="min-width:130px">${linea.proveedor || linea.plataforma || '—'}<div class="tenue" style="font-size:11px">${linea.condicion || ''}</div></td>
              <td class="der num">${calc.cant}</td>
              <td class="der num">${dinero(calc.precio, moneda)}</td>
              <td class="der num">${linea.envio === null || linea.envio === undefined || linea.envio === '' ? html`<span class="tenue">Por cotizar</span>` : dinero(calc.envio, moneda)}</td>
              <td class="der num">${dinero(calc.costo, moneda)}</td>
              <td class="der" style="width:104px">
                <div class="con-sufijo"><i>%</i><${Numero} clase="chica der" valor=${calc.margenPropio ? calc.margen : null} placeholder=${conMargen ? String(r.margen) : '—'} min=${0} max=${1000}
                  etiqueta=${`Ganancia propia de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && ponerMargenLinea(rep.id, v)} /></div>
              </td>
              <td class="der num">${conMargen || calc.margenPropio ? dinero(calc.subtotalCliente, moneda) : '—'}</td>
              <td class="der num">${conMargen || calc.margenPropio ? dinero(calc.ganancia, moneda) : '—'}</td>
            </tr>`)}
          </tbody>
          <tfoot>
            <tr><td colspan="6">Repuestos y envíos</td><td class="der num">${dinero(r.subtotalCosto, moneda)}</td><td></td><td class="der num">${conMargen ? dinero(r.subtotalCliente, moneda) : '—'}</td><td class="der num">${conMargen ? dinero(r.gananciaRepuestos, moneda) : '—'}</td></tr>
          </tfoot>
        </table>
      </div>
      <div class="fila-flex" style="align-items:flex-start">
        <p class="tenue" style="font-size:12px;max-width:520px">Deja vacía la ganancia de un repuesto para que use ${conMargen ? `el ${porcentaje(r.margen)} de la cotización` : 'el porcentaje de la cotización'}.${propios ? ` ${propios} repuesto${propios === 1 ? ' tiene' : 's tienen'} ganancia propia.` : ''} El precio al cliente se redondea por unidad, igual que en los documentos.</p>
        <div class="totales">
          <div><span>Repuestos y envíos (costo)</span><span class="num">${dinero(r.subtotalCosto, moneda)}</span></div>
          <div><span>Gastos adicionales (costo)</span><span class="num">${dinero(r.extrasCosto, moneda)}</span></div>
          <div><span>Costo total</span><span class="num">${dinero(r.costoTotal, moneda)}</span></div>
          <div><span>Ganancia</span><span class="num">${conMargen ? dinero(r.ganancia, moneda) : '—'}</span></div>
          <div class="total"><span>Precio final</span><span class="num">${conMargen ? dinero(r.precioFinal, moneda) : '—'}</span></div>
        </div>
      </div>
    </section>

    <section class="tarjeta">
      <div class="tarjeta-cab">
        <h3 class="tarjeta-titulo">De qué se compone el precio final</h3>
      </div>
      <${ComposicionPrecio} filas=${composicion} moneda=${moneda} />
    </section>

    <${Pie} siguiente="Generar documentos" cerrado=${!conMargen} bloqueo=${conMargen ? '' : 'Escribe el porcentaje de ganancia para continuar'} />
  </div>`;
}
