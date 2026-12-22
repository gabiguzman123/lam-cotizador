// Paso 5 — Búsqueda y cotización en EE.UU.: usados originales (N.º 1) y nuevos originales (N.º 2).

import { html, useState, useRef, Icono, Pill, Aviso, Externo, Numero, Imagen, fechaCorta } from '../ui.js';
import * as almacen from '../almacen.js';
import { ui, avisar, actualizarCot, tostada, irA } from '../estado.js';
import { dominio, urlSegura } from '../plataforma.js';
import { buscarOfertas, mensajeError, ordenarPiezas } from '../ia.js';
import { calcularLinea, resumen, ordenarOfertas, mejorOferta, dinero, r2 } from '../calculo.js';
import { enlacesRepuesto } from '../fuentes.js';

export const NOMBRE_COT = {
  usados: { corto: 'Usados originales', largo: 'Cotización N.º 1 · Repuestos usados originales', n: 1 },
  nuevos: { corto: 'Nuevos originales', largo: 'Cotización N.º 2 · Repuestos nuevos originales', n: 2 },
};

// Estado de la búsqueda en curso (sigue aunque se cambie de pantalla).
const busq = { id: null, tipo: null, activa: false, hechos: 0, total: 0, log: [], error: '', ctrl: null, aplicados: new Set() };

function lineaVacia() {
  return { precio: null, envio: null, proveedor: '', plataforma: '', url: '', condicion: '', disponibilidad: '', nota: '', margen: null, verificado: false, ofertas: [], incluir: true };
}

function tomarOferta(linea, o) {
  linea.precio = o.precio;
  linea.envio = o.envioGratis ? 0 : o.envio;
  linea.proveedor = o.vendedor || o.plataforma || dominio(o.url);
  linea.plataforma = o.plataforma || dominio(o.url);
  linea.url = o.url || '';
  linea.condicion = o.condicion || '';
  linea.disponibilidad = o.disponibilidad || '';
  linea.verificado = false;
  linea.origen = 'ia';
}

function aplicar(c, tipo, porRepuesto, criterio) {
  const lineas = c.cotizaciones[tipo].lineas;
  for (const [id, r] of Object.entries(porRepuesto)) {
    if (!c.repuestos.some((p) => p.id === id)) continue;
    const linea = lineas[id] || (lineas[id] = lineaVacia());
    linea.ofertas = ordenarOfertas(r.ofertas || [], criterio).slice(0, 4);
    linea.notaBusqueda = r.nota || '';
    if (linea.precio === null || linea.precio === undefined) {
      const mejor = mejorOferta(linea.ofertas, criterio);
      if (mejor) tomarOferta(linea, mejor);
    }
  }
}

function guardar(id, cambio) {
  if (ui.cot && ui.cot.id === id) { actualizarCot(cambio); return; }
  const base = almacen.cotizacion(id);
  if (!base) return;
  const c = structuredClone(base);
  cambio(c);
  almacen.guardarCotizacion(c, { ya: true });
}

async function buscar(cot, tipo, repuestos, criterio, forzar) {
  const cap = ui.ia;
  if (!cap || !cap.disponible) { tostada(cap && cap.propia ? 'Conecta la IA con tu clave en Ajustes, o usa los enlaces y carga los precios a mano.' : 'Claude no está disponible en esta vista. Usa los enlaces y carga los precios a mano.', 'mal'); return; }
  Object.assign(busq, { id: cot.id, tipo, activa: true, hechos: 0, total: 0, log: [], error: '', ctrl: new AbortController(), aplicados: new Set() });
  avisar();
  const emitir = (ev) => {
    if (ev.tipo === 'log') busq.log = [...busq.log, ev.msg].slice(-30);
    if (ev.tipo === 'progreso') {
      busq.hechos = ev.hechos;
      busq.total = ev.total;
      if (ev.porRepuesto) {
        const nuevos = Object.fromEntries(Object.entries(ev.porRepuesto).filter(([k]) => !busq.aplicados.has(k)));
        if (Object.keys(nuevos).length) {
          for (const k of Object.keys(nuevos)) busq.aplicados.add(k);
          guardar(cot.id, (c) => aplicar(c, tipo, nuevos, criterio));
        }
      }
    }
    avisar();
  };
  try {
    const r = await buscarOfertas({ cot, tipo, repuestos, cap, emitir, signal: busq.ctrl.signal, forzar });
    const con = Object.values(r.porRepuesto).filter((x) => (x.ofertas || []).some((o) => o.precio !== null)).length;
    guardar(cot.id, (c) => {
      c.cotizaciones[tipo].busqueda = { fecha: new Date().toISOString(), fuentes: (r.fuentes || []).slice(0, 30), avisos: (r.avisos || []).slice(0, 8) };
    });
    if (r.avisos.length && !Object.keys(r.porRepuesto).length) tostada(r.avisos[0], 'mal');
    else tostada(`Búsqueda lista: ofertas con precio para ${con} de ${repuestos.length} repuestos.`);
  } catch (e) {
    const cancelada = (e && (e.code === 'cancelled' || e.name === 'AbortError')) || busq.ctrl.signal.aborted;
    busq.error = cancelada ? 'Búsqueda detenida. Se conservan las ofertas ya encontradas.' : mensajeError(e);
    if (!cancelada) tostada(busq.error, 'mal');
  } finally {
    busq.activa = false;
    avisar();
  }
}

function Oferta({ o, elegida, moneda, onUsar, bloqueado }) {
  const envio = o.envioGratis ? 'Envío gratis' : o.envio !== null && o.envio !== undefined ? `+ ${dinero(o.envio, moneda)} envío` : 'Envío por confirmar';
  const sub = [o.plataforma, o.vendedor, o.condicion, o.disponibilidad].filter(Boolean).join(' · ');
  return html`<div class=${`oferta ${elegida ? 'elegida' : ''}`}>
    <div style="min-width:0">
      <div class="oferta-titulo">${o.titulo || o.plataforma || dominio(o.url) || 'Oferta'}</div>
      <div class="oferta-sub">${sub}${o.compat ? html`<br />${o.compat}` : null}</div>
    </div>
    <div class="oferta-precio num">${o.precio !== null && o.precio !== undefined ? dinero(o.precio, moneda) : 'Sin precio'}<small>${envio}</small></div>
    <div class="fila-flex" style="flex-wrap:nowrap;gap:6px">
      ${o.url ? html`<${Externo} clase="btn chico" href=${o.url}><${Icono} n="externo" t=${13} />Abrir<//>` : null}
      <button class=${`btn chico ${elegida ? 'suave' : ''}`} disabled=${bloqueado || elegida || o.precio === null || o.precio === undefined} onClick=${onUsar}>${elegida ? 'Elegida' : 'Usar'}</button>
    </div>
  </div>`;
}

function Pieza({ cot, tipo, n, rep, moneda, bloqueado }) {
  const archivo = useRef(null);
  const linea = cot.cotizaciones[tipo].lineas[rep.id] || lineaVacia();
  const calc = calcularLinea(rep, linea, cot.cotizaciones[tipo].margen);
  const enlaces = enlacesRepuesto(rep, cot.unidad, tipo);
  const poner = (campo, valor) => actualizarCot((c) => {
    const ls = c.cotizaciones[tipo].lineas;
    const l = ls[rep.id] || (ls[rep.id] = lineaVacia());
    l[campo] = valor;
    if (['precio', 'envio', 'proveedor', 'url'].includes(campo)) { l.origen = 'manual'; if (campo !== 'proveedor') l.verificado = campo === 'url' ? l.verificado : false; }
  });
  const usar = (o) => actualizarCot((c) => {
    const ls = c.cotizaciones[tipo].lineas;
    const l = ls[rep.id] || (ls[rep.id] = lineaVacia());
    tomarOferta(l, o);
  });
  const subir = async (files) => {
    const f = files && files[0];
    if (!f) return;
    try {
      const { blob } = await almacen.prepararFoto(f, 1200);
      const ref = await almacen.subirImagen(blob);
      if (linea.imagen) almacen.eliminarImagen(linea.imagen);
      poner('imagen', ref);
    } catch (e) {
      tostada(e.message || 'No se pudo agregar la foto.', 'mal');
    }
  };
  const fuera = linea.incluir === false;
  const urlMala = linea.url && !urlSegura(linea.url);
  return html`<div class=${`pieza ${fuera ? '' : calc.tienePrecio ? 'con-precio' : 'sin-precio'}`} style=${fuera ? 'opacity:0.6' : ''}>
    <div class="pieza-cab">
      <div class="pieza-n">${n}</div>
      <div style="min-width:0;flex:1">
        <div class="renglon-titulo">${rep.nombreEs || rep.nombreEn}${rep.cant > 1 ? html` <span class="chip">× ${rep.cant}</span>` : null}</div>
        <div class="renglon-sub">${rep.nombreEn}${rep.lado ? ` · ${rep.lado}` : ''}</div>
        <div class="mono" style="font-size:12.5px;margin-top:2px">${rep.oem || html`<span class="tenue">Sin código OEM</span>`}</div>
      </div>
      <div class="mini-foto" title="Foto del repuesto ofrecido"><${Imagen} refImg=${linea.imagen || rep.imagen} alt="" tipo=${cot.unidad.tipo} /></div>
      <div style="text-align:right">
        <div class="tenue" style="font-size:11px">Costo de la línea</div>
        <div class="num" style="font-weight:700;font-size:15px">${calc.tienePrecio ? dinero(calc.costo, moneda) : '—'}</div>
        ${calc.tienePrecio ? html`<${Pill} tono=${linea.verificado ? 'bien' : 'aviso'}>${linea.verificado ? 'Verificado' : linea.origen === 'ia' ? 'Precio de la IA, sin verificar' : 'Sin verificar'}<//>` : null}
      </div>
    </div>

    <div class="enlaces-rapidos">
      <span class="etiqueta">Buscar en:</span>
      ${enlaces.map((e) => html`<${Externo} clase="enlace-chip" href=${e.url}><${Icono} n="externo" t=${12} />${e.nombre}<//>`)}
    </div>

    ${(linea.ofertas || []).length ? html`<div class="ofertas">
      ${linea.ofertas.map((o) => html`<${Oferta} key=${o.id} o=${o} moneda=${moneda} bloqueado=${bloqueado}
        elegida=${!!o.url && o.url === linea.url && o.precio === linea.precio} onUsar=${() => usar(o)} />`)}
    </div>` : linea.notaBusqueda ? html`<div class="tenue" style="font-size:12px">${linea.notaBusqueda}</div>` : null}

    <div class="pieza-campos">
      <label class="campo"><span>Proveedor</span>
        <input class="entrada chica" value=${linea.proveedor || ''} disabled=${bloqueado} placeholder=${tipo === 'usados' ? 'Desarmadero o vendedor' : 'Concesionario o tienda'} onInput=${(e) => poner('proveedor', e.target.value)} /></label>
      <label class="campo"><span>Precio unitario</span>
        <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${linea.precio} placeholder="0.00" etiqueta=${`Precio unitario de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && poner('precio', v)} /></div></label>
      <label class="campo"><span>Envío</span>
        <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${linea.envio} placeholder="0 = gratis" etiqueta=${`Envío de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && poner('envio', v)} /></div></label>
      <label class="campo"><span>Estado</span>
        <input class="entrada chica" value=${linea.condicion || ''} disabled=${bloqueado} placeholder=${tipo === 'usados' ? 'Usado, grado A' : 'Nuevo original'} onInput=${(e) => poner('condicion', e.target.value)} /></label>
      <label class="campo"><span>Enlace directo de compra</span>
        <input class="entrada chica" value=${linea.url || ''} disabled=${bloqueado} placeholder="https://…" onInput=${(e) => poner('url', e.target.value.trim())} /></label>
    </div>
    ${urlMala ? html`<div style="color:var(--mal);font-size:12px">El enlace debe empezar con https://</div>` : null}

    <div class="fila-flex">
      <label class="casilla"><input type="checkbox" checked=${!!linea.verificado} disabled=${bloqueado || !calc.tienePrecio} onChange=${(e) => poner('verificado', e.target.checked)} />Verifiqué precio, estado y compatibilidad en el sitio</label>
      <label class="casilla"><input type="checkbox" checked=${!fuera} disabled=${bloqueado} onChange=${(e) => poner('incluir', e.target.checked)} />Incluir en esta cotización</label>
      <div class="empuja fila-flex" style="gap:6px">
        ${linea.url && !urlMala ? html`<${Externo} clase="btn chico" href=${linea.url}><${Icono} n="enlace" t=${13} />Abrir enlace<//>` : null}
        <input ref=${archivo} type="file" accept="image/*" hidden onChange=${(e) => { subir(e.target.files); e.target.value = ''; }} />
        <button class="btn chico" disabled=${bloqueado} onClick=${() => archivo.current && archivo.current.click()}><${Icono} n="foto" t=${13} />${linea.imagen ? 'Cambiar foto' : 'Foto del repuesto'}</button>
        ${calc.tienePrecio ? html`<button class="btn chico peligro" disabled=${bloqueado} onClick=${() => actualizarCot((c) => {
          const l = c.cotizaciones[tipo].lineas[rep.id];
          if (l) Object.assign(l, { precio: null, envio: null, proveedor: '', plataforma: '', url: '', condicion: '', disponibilidad: '', verificado: false, origen: '' });
        })}>Borrar precio</button>` : null}
      </div>
    </div>
  </div>`;
}

export function Paso5({ cot, bloqueado, Pie }) {
  const [tipo, setTipo] = useState('usados');
  const aj = almacen.ajustes();
  const moneda = aj.moneda;
  const criterio = aj.criterioOfertas || 'gratis';
  const ia = ui.ia;
  const repuestos = ordenarPiezas(cot.repuestos || []).filter((r) => r.incluir !== false);
  const res = resumen(cot, tipo);
  const lineas = cot.cotizaciones[tipo].lineas;
  const sinPrecio = repuestos.filter((r) => {
    const l = lineas[r.id];
    return !l || l.precio === null || l.precio === undefined;
  }).filter((r) => !(lineas[r.id] && lineas[r.id].incluir === false));
  const esta = busq.id === cot.id && busq.tipo === tipo;
  const activa = busq.activa && esta;
  const otra = busq.activa && !esta;
  const b = cot.cotizaciones[tipo].busqueda || {};

  const lanzar = (todos) => {
    const lista = todos ? repuestos : sinPrecio;
    if (!lista.length) { tostada('Todos los repuestos ya tienen precio.'); return; }
    buscar(structuredClone(ui.cot), tipo, lista, criterio, todos);
  };

  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 5</span><h2>Búsqueda y cotización en EE.UU.</h2></div>
      <div class="fila-flex">
        <div class="segmento" role="tablist" aria-label="Tipo de cotización">
          ${['usados', 'nuevos'].map((t) => {
            const r = resumen(cot, t);
            return html`<button role="tab" aria-selected=${tipo === t ? 'true' : 'false'} onClick=${() => setTipo(t)}>
              N.º ${NOMBRE_COT[t].n} · ${NOMBRE_COT[t].corto}<span class="chip">${r.conPrecio}/${r.items}</span>
            </button>`;
          })}
        </div>
        <div class="empuja fila-flex">
          <span class="tenue" style="font-size:12px">Elegir ofertas por</span>
          <div class="segmento" role="group" aria-label="Criterio para elegir ofertas">
            <button aria-pressed=${criterio === 'gratis' ? 'true' : 'false'} disabled=${bloqueado} onClick=${() => almacen.guardarAjustes({ ...aj, criterioOfertas: 'gratis' })}>Envío gratis primero</button>
            <button aria-pressed=${criterio === 'total' ? 'true' : 'false'} disabled=${bloqueado} onClick=${() => almacen.guardarAjustes({ ...aj, criterioOfertas: 'total' })}>Menor total</button>
          </div>
        </div>
      </div>
      <p class="tarjeta-sub">${tipo === 'usados'
        ? 'Usados originales en eBay, Car-Part y desarmaderos: se prioriza el envío gratuito y el menor precio, y se revisa el estado y la compatibilidad de cada pieza.'
        : 'Nuevos originales en tiendas oficiales de la marca y concesionarios autorizados: se revisa la disponibilidad y se comparan los precios OEM.'}</p>

      <div class="fila-flex">
        <div class="sim-cifra" style="min-width:150px"><span>Con precio</span><strong class="num">${res.conPrecio} de ${res.items}</strong></div>
        <div class="sim-cifra" style="min-width:150px"><span>Repuestos</span><strong class="num">${dinero(res.costoRepuestos, moneda)}</strong></div>
        <div class="sim-cifra" style="min-width:150px"><span>Envíos</span><strong class="num">${dinero(res.envios, moneda)}</strong></div>
        <div class="sim-cifra final" style="min-width:150px"><span>Costo de la lista</span><strong class="num">${dinero(res.subtotalCosto, moneda)}</strong></div>
        <div class="empuja fila-flex">
          ${activa
            ? html`<button class="btn peligro" onClick=${() => busq.ctrl && busq.ctrl.abort()}><${Icono} n="alto" t=${16} />Detener</button>`
            : html`
              ${res.conPrecio > 0 ? html`<button class="btn" disabled=${bloqueado || !ia.disponible || otra || !repuestos.length} onClick=${() => lanzar(true)}><${Icono} n="girar" t=${15} />Actualizar todas</button>` : null}
              <button class="btn pri grande" disabled=${bloqueado || !ia.disponible || otra || !sinPrecio.length} onClick=${() => lanzar(false)}>
                <${Icono} n="chispa" t=${18} />Buscar ofertas${sinPrecio.length ? ` (${sinPrecio.length})` : ''}
              </button>`}
        </div>
      </div>

      ${activa ? html`<${Aviso} tono="info" icono="mundo">Buscando ofertas: ${busq.hechos} de ${busq.total || '…'} grupos de piezas. ${busq.log.length ? busq.log[busq.log.length - 1] : ''}<//>` : null}
      ${esta && busq.error && !activa ? html`<${Aviso} tono="mal">${busq.error}<//>` : null}
      ${!ia.pendiente && !ia.disponible && ia.propia ? html`<${Aviso} tono="info" icono="info">La IA todavía no está conectada. <button class="enlace-btn" onClick=${() => irA('ajustes')}>Conéctala con tu clave en Ajustes</button> para buscar ofertas automáticamente, o abre los enlaces de cada repuesto y carga los precios a mano.<//>` : null}
      ${!ia.pendiente && !ia.disponible && !ia.propia ? html`<${Aviso}>Claude no está disponible en esta vista. Abre los enlaces de cada repuesto y carga el precio, el envío y el enlace de compra a mano.<//>` : null}
      ${ia.disponible && !ia.webSearch ? html`<${Aviso}>${ia.propia ? 'La IA conectada trabaja sin búsqueda web' : 'Esta vista no ofrece búsqueda web'}, así que la IA no puede traer precios vigentes. Usa los enlaces de cada repuesto y carga los precios a mano.<//>` : null}
      ${(b.avisos || []).length ? html`<${Aviso}><ul style="margin:0">${b.avisos.map((a) => html`<li>${a}</li>`)}</ul><//>` : null}
      <${Aviso} tono="info" icono="info">Los precios que trae la IA son referenciales y cambian a diario. Abre el enlace, confirma precio, estado, compatibilidad y envío, y marca la línea como verificada antes de enviar la cotización.${b.fecha ? ` Última búsqueda: ${fechaCorta(b.fecha)}.` : ''}<//>
    </section>

    ${!repuestos.length ? html`<div class="tarjeta vacio"><strong>No hay repuestos que cotizar</strong>Vuelve al paso 4 para identificar los repuestos o agregarlos a mano.</div>` : html`<div class="pila" style="gap:12px">
      ${repuestos.map((rep, i) => html`<${Pieza} key=${`${tipo}-${rep.id}`} cot=${cot} tipo=${tipo} n=${i + 1} rep=${rep} moneda=${moneda} bloqueado=${bloqueado} />`)}
    </div>`}

    ${(b.fuentes || []).length ? html`<section class="tarjeta">
      <details class="tabla-datos">
        <summary>Páginas consultadas en la última búsqueda (${b.fuentes.length})</summary>
        <div class="fuentes-lista" style="margin-top:10px">
          ${b.fuentes.map((f) => html`<div class="fuente"><span>${dominio(f.url)}</span><${Externo} href=${f.url}>${f.titulo || f.url}<//></div>`)}
        </div>
      </details>
    </section>` : null}

    <${Pie} siguiente="Definir márgenes" bloqueo=${res.sinPrecio ? `${res.sinPrecio} sin precio en ${NOMBRE_COT[tipo].corto.toLowerCase()}` : ''} />
  </div>`;
}

export { lineaVacia, r2 };
