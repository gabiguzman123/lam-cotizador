// Paso 5 — Opciones de compra de repuestos originales nuevos en EE.UU.
//
// Para cada repuesto se muestran tres o más opciones (foto, tienda, precio, envío y enlace).
// Nada queda elegido solo: la persona elige una opción por repuesto y confirma su selección.
// Recién después de confirmar se puede definir la ganancia (paso 6) y generar la cotización (paso 7).

import { html, useState, useRef, Icono, Pill, Aviso, Externo, Numero, Imagen, fechaCorta } from '../ui.js';
import * as almacen from '../almacen.js';
import { ui, avisar, actualizarCot, tostada, irA, irPaso, quitarEleccion, ponerAlDia } from '../estado.js';
import { dominio, urlSegura } from '../plataforma.js';
import { buscarOfertas, mensajeError, ordenarPiezas, MIN_OPCIONES, esPaseDeGoogle } from '../ia.js';
import { calcularLinea, resumen, ordenarOfertas, seleccion, firmaSeleccion, tienePrecio, dinero, num, TIPO } from '../calculo.js';
import { enlacesRepuesto } from '../fuentes.js';

const MAX_GUARDADAS = 6; // opciones que se conservan por repuesto

// Estado de la búsqueda en curso (sigue aunque se cambie de pantalla).
const busq = { id: null, activa: false, hechos: 0, total: 0, log: [], error: '', ctrl: null };

export function lineaVacia() {
  return { precio: null, envio: null, proveedor: '', plataforma: '', url: '', condicion: '', disponibilidad: '', nota: '', margen: null, verificado: false, ofertas: [], incluir: true, elegida: null, imagenUrl: '' };
}

const lineasDe = (c) => c.cotizaciones[TIPO].lineas;
const lineaDe = (c, id) => lineasDe(c)[id] || (lineasDe(c)[id] = lineaVacia());

/** Tienda que se muestra: nunca el redireccionador por el que pasan algunos enlaces. */
const tiendaDe = (o) => o.plataforma || (o.url && !esPaseDeGoogle(o.url) ? dominio(o.url) : '') || 'Tienda en línea';

/** La opción que la persona eligió para la línea. */
export function esElegida(o, linea) {
  if (!tienePrecio(linea)) return false;
  if (linea.elegida) return linea.elegida === o.id;
  return !!o.url && o.url === linea.url && o.precio === linea.precio; // cotizaciones anteriores a la selección manual
}

function tomarOferta(linea, o) {
  linea.precio = o.precio;
  linea.envio = o.envioGratis ? 0 : o.envio;
  linea.proveedor = [tiendaDe(o), o.vendedor].filter(Boolean).join(' · ');
  linea.plataforma = tiendaDe(o);
  linea.url = o.url || '';
  linea.condicion = o.condicion || (o.tipo === 'alterno' ? 'nuevo alterno' : 'nuevo original');
  linea.disponibilidad = o.disponibilidad || '';
  linea.imagenUrl = o.imagen || '';
  linea.verificado = false;
  linea.origen = 'ia';
  linea.elegida = o.id;
}

/** Originales primero; dentro de cada grupo, según el criterio elegido (envío gratis o menor total). */
function ordenar(ofertas, criterio) {
  const lista = ordenarOfertas(ofertas, criterio);
  return [...lista.filter((o) => o.tipo !== 'alterno'), ...lista.filter((o) => o.tipo === 'alterno')];
}

/** Guarda las opciones que llegaron de la búsqueda. No elige ninguna. */
function aplicar(c, cambios, criterio) {
  for (const [id, r] of Object.entries(cambios)) {
    if (!c.repuestos.some((p) => p.id === id)) continue;
    const linea = lineaDe(c, id);
    const elegida = (linea.ofertas || []).find((o) => esElegida(o, linea));
    let lista = ordenar(r.ofertas || [], criterio).slice(0, MAX_GUARDADAS);
    if (elegida && !lista.some((o) => o.id === elegida.id)) {
      // La misma publicación al mismo precio sigue siendo la elegida; si no vino, se conserva la anterior.
      const misma = lista.find((o) => o.url && o.url === elegida.url && o.precio === elegida.precio);
      if (misma) linea.elegida = misma.id;
      else lista = [elegida, ...lista].slice(0, MAX_GUARDADAS + 1);
    }
    linea.ofertas = lista;
    linea.notaBusqueda = r.nota || '';
  }
}

function guardar(id, cambio) {
  if (ui.cot && ui.cot.id === id) { actualizarCot(cambio); return; }
  const base = almacen.cotizacion(id);
  if (!base) return;
  const c = ponerAlDia(structuredClone(base));
  cambio(c);
  almacen.guardarCotizacion(c, { ya: true });
}

async function buscar(cot, repuestos, criterio, forzar) {
  const cap = ui.ia;
  if (!cap || !cap.disponible) { tostada(cap && cap.propia ? 'Conecta la IA con tu clave en Ajustes, o usa los enlaces y carga los precios a mano.' : 'Claude no está disponible en esta vista. Usa los enlaces y carga los precios a mano.', 'mal'); return; }
  Object.assign(busq, { id: cot.id, activa: true, hechos: 0, total: 0, log: [], error: '', ctrl: new AbortController() });
  avisar();
  const emitir = (ev) => {
    if (ev.tipo === 'log') busq.log = [...busq.log, ev.msg].slice(-30);
    if (ev.tipo === 'progreso') {
      busq.hechos = ev.hechos;
      busq.total = ev.total;
      if (ev.cambios && Object.keys(ev.cambios).length) guardar(cot.id, (c) => aplicar(c, ev.cambios, criterio));
    }
    avisar();
  };
  try {
    const r = await buscarOfertas({ cot, repuestos, cap, emitir, signal: busq.ctrl.signal, forzar });
    const completos = Object.values(r.porRepuesto).filter((x) => (x.ofertas || []).filter((o) => o.precio !== null).length >= MIN_OPCIONES).length;
    guardar(cot.id, (c) => {
      c.cotizaciones[TIPO].busqueda = { fecha: new Date().toISOString(), fuentes: (r.fuentes || []).slice(0, 30), avisos: (r.avisos || []).slice(0, 8) };
    });
    if (r.avisos.length && !Object.keys(r.porRepuesto).length) tostada(r.avisos[0], 'mal');
    else {
      const n = repuestos.length;
      tostada(completos === n
        ? `Búsqueda lista: ${n === 1 ? 'el repuesto tiene' : `los ${n} repuestos tienen`} ${MIN_OPCIONES} o más opciones. Elige una en cada uno.`
        : `Búsqueda lista: ${completos} de ${n} repuesto${n === 1 ? '' : 's'} con ${MIN_OPCIONES} o más opciones. Revisa ${n - completos === 1 ? 'el que quedó' : 'los que quedaron'} con menos.`);
    }
  } catch (e) {
    const cancelada = (e && (e.code === 'cancelled' || e.name === 'AbortError')) || busq.ctrl.signal.aborted;
    busq.error = cancelada ? 'Búsqueda detenida. Se conservan las opciones ya encontradas.' : mensajeError(e);
    if (!cancelada) tostada(busq.error, 'mal');
  } finally {
    busq.activa = false;
    avisar();
  }
}

// ------------------------------------------------------------------ una opción de compra

function FotoOpcion({ o }) {
  const [rota, setRota] = useState(false);
  if (o.imagen && !rota) {
    return html`<img src=${o.imagen} alt=${`Foto de ${o.titulo || 'la opción'}`} loading="lazy" referrerpolicy="no-referrer"
      onError=${() => setRota(true)} onLoad=${(e) => { if (e.target.naturalWidth < 40) setRota(true); }} />`;
  }
  return html`<div class="compra-sinfoto"><${Icono} n="foto" t=${22} /><span>Sin foto. Mírala en la tienda.</span></div>`;
}

function Opcion({ o, n, cant, elegida, moneda, bloqueado, onElegir }) {
  const sinPrecio = o.precio === null || o.precio === undefined;
  const gratis = o.envioGratis || o.envio === 0;
  const envioTexto = gratis ? 'Envío gratis' : o.envio !== null && o.envio !== undefined ? `Envío ${dinero(o.envio, moneda)}` : 'Envío por confirmar';
  const envioSabido = gratis || (o.envio !== null && o.envio !== undefined);
  // El total solo se muestra cuando se conoce el envío: sin ese dato sería un total incompleto.
  const total = sinPrecio || !envioSabido ? null : num(o.precio) * cant + (gratis ? 0 : num(o.envio));
  const puede = !bloqueado && !sinPrecio;
  const elegir = () => { if (puede && !elegida) onElegir(); };
  const detalle = [o.disponibilidad, o.numeroParte ? `N.º ${o.numeroParte}` : '', o.marca && o.tipo === 'alterno' ? `Marca ${o.marca}` : ''].filter(Boolean).join(' · ');
  return html`<div class=${`compra ${elegida ? 'elegida' : ''} ${puede ? 'pulsable' : ''}`} onClick=${elegir}>
    <div class="compra-foto">
      <${FotoOpcion} o=${o} />
      <span class="compra-n">Opción ${n}</span>
      ${elegida ? html`<span class="compra-marca"><${Icono} n="check" t=${13} />Elegida</span>` : null}
    </div>
    <div class="compra-cuerpo">
      <div class="fila-flex" style="gap:6px">
        <${Pill} tono=${o.tipo === 'alterno' ? 'aviso' : 'azul'} sinPunto>${o.tipo === 'alterno' ? 'Nuevo alterno (no original)' : 'Nuevo original'}<//>
      </div>
      <div class="compra-tienda">${tiendaDe(o)}${o.vendedor ? html`<span> · ${o.vendedor}</span>` : null}</div>
      <div class="compra-titulo">${o.titulo || 'Publicación sin título'}</div>
      <div class="compra-precio num">${sinPrecio ? html`<span class="tenue">Sin precio publicado</span>` : dinero(o.precio, moneda)}</div>
      <div class="compra-envio">${envioTexto}${total !== null && (cant > 1 || !gratis) ? html` · <strong class="num">Total ${dinero(total, moneda)}</strong>${cant > 1 ? ` por ${cant}` : ''}` : null}</div>
      ${detalle ? html`<div class="compra-dato">${detalle}</div>` : null}
      ${o.compat ? html`<div class="compra-dato">${o.compat}</div>` : null}
      <div class="compra-acciones">
        ${o.url ? html`<span onClick=${(e) => e.stopPropagation()}><${Externo} clase="btn chico" href=${o.url}><${Icono} n="externo" t=${13} />Ver en la tienda<//></span>` : html`<span class="tenue" style="font-size:11.5px">Sin enlace</span>`}
        <button class=${`btn chico ${elegida ? 'suave' : 'pri'}`} aria-pressed=${elegida ? 'true' : 'false'} disabled=${!puede}
          title=${sinPrecio ? 'Esta publicación no muestra precio: ábrela y carga el precio a mano.' : ''}
          onClick=${(e) => { e.stopPropagation(); elegir(); }}>${elegida ? 'Elegida' : 'Elegir'}</button>
      </div>
    </div>
  </div>`;
}

// ------------------------------------------------------------------ un repuesto

function Pieza({ cot, n, rep, moneda, bloqueado, ocupado, onBuscar }) {
  const archivo = useRef(null);
  const [aMano, setAMano] = useState(false);
  const [fotoRota, setFotoRota] = useState('');
  const q = cot.cotizaciones[TIPO];
  const linea = q.lineas[rep.id] || lineaVacia();
  const calc = calcularLinea(rep, linea, q.margen);
  const enlaces = enlacesRepuesto(rep, cot.unidad);
  const ofertas = linea.ofertas || [];
  const conPrecio = ofertas.filter((o) => o.precio !== null && o.precio !== undefined).length;
  const fuera = linea.incluir === false;
  const elegido = tienePrecio(linea);
  const deLista = elegido && ofertas.some((o) => esElegida(o, linea));
  const urlMala = linea.url && !urlSegura(linea.url);
  const verManual = aMano || (elegido && !deLista);

  const poner = (campo, valor) => actualizarCot((c) => {
    const l = lineaDe(c, rep.id);
    l[campo] = valor;
    if (campo === 'precio' || campo === 'envio') {
      // Un precio o un envío escrito a mano deja de ser la opción tal como la publicó la tienda.
      l.origen = 'manual';
      l.verificado = false;
      l.elegida = l.precio === null || l.precio === undefined ? null : 'manual';
    }
    if (campo === 'proveedor' || campo === 'url') l.origen = l.origen || 'manual';
  });
  const elegir = (o) => actualizarCot((c) => { const l = lineaDe(c, rep.id); tomarOferta(l, o); l.incluir = true; });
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

  const fotoRemota = !linea.imagen && linea.imagenUrl && fotoRota !== linea.imagenUrl ? linea.imagenUrl : '';
  const estado = fuera
    ? html`<${Pill}>No se cotiza<//>`
    : elegido
      ? html`<${Pill} tono="bien">Elegida<//>`
      : html`<${Pill} tono="aviso">Falta elegir<//>`;

  return html`<div id=${`pieza-${rep.id}`} class=${`pieza ${fuera ? 'fuera' : elegido ? 'con-precio' : 'sin-precio'}`}>
    <div class="pieza-cab">
      <div class="pieza-n">${n}</div>
      <div style="min-width:0;flex:1">
        <div class="renglon-titulo">${rep.nombreEs || rep.nombreEn}${rep.cant > 1 ? html` <span class="chip">× ${rep.cant}</span>` : null}</div>
        <div class="renglon-sub">${rep.nombreEn}${rep.lado ? ` · ${rep.lado}` : ''}</div>
        <div class="mono" style="font-size:12.5px;margin-top:2px">${rep.oem || html`<span class="tenue">Sin código OEM</span>`}</div>
      </div>
      ${elegido && !fuera ? html`<div class="mini-foto" title="Foto de la opción elegida">
        ${fotoRemota ? html`<img src=${fotoRemota} alt="" referrerpolicy="no-referrer" onError=${() => setFotoRota(fotoRemota)} />` : html`<${Imagen} refImg=${linea.imagen || rep.imagen} alt="" tipo=${cot.unidad.tipo} />`}
      </div>` : null}
      <div style="text-align:right">
        ${estado}
        ${elegido && !fuera ? html`
          <div class="num" style="font-weight:700;font-size:15px;margin-top:4px">${dinero(calc.costo, moneda)}</div>
          <div class="tenue" style="font-size:11px">${linea.proveedor || linea.plataforma || 'Proveedor sin nombre'}</div>` : null}
      </div>
    </div>

    ${fuera ? html`<div class="tenue" style="font-size:12px">Este repuesto no entra en la cotización. Marca «Cotizar este repuesto» para volver a incluirlo.</div>` : html`
      ${ofertas.length ? html`<div class="compras" role="group" aria-label=${`Opciones de compra de ${rep.nombreEs || rep.nombreEn}`}>
        ${ofertas.map((o, i) => html`<${Opcion} key=${o.id} o=${o} n=${i + 1} cant=${Math.max(1, num(rep.cant, 1))} moneda=${moneda} bloqueado=${bloqueado}
          elegida=${esElegida(o, linea)} onElegir=${() => elegir(o)} />`)}
      </div>` : html`<div class="compras-vacio">${linea.notaBusqueda || 'Todavía no hay opciones para este repuesto. Usa «Buscar opciones», abre una tienda con los enlaces de abajo o carga una opción a mano.'}</div>`}

      ${ofertas.length && conPrecio < MIN_OPCIONES ? html`<div class="tenue" style="font-size:12px">
        ${conPrecio === 0 ? 'Ninguna opción trae precio publicado.' : `Solo ${conPrecio} opci${conPrecio === 1 ? 'ón original' : 'ones originales'} con precio.`}${linea.notaBusqueda ? ` ${linea.notaBusqueda}` : ''} Puedes buscar de nuevo o ver más tiendas con los enlaces.
      </div>` : null}

      <div class="enlaces-rapidos">
        <span class="etiqueta">Ver más en:</span>
        ${enlaces.map((e) => html`<${Externo} clase="enlace-chip" href=${e.url}><${Icono} n="externo" t=${12} />${e.nombre}<//>`)}
      </div>

      ${verManual ? html`<div class="pila" style="gap:8px">
        <div class="etiqueta">${elegido && !deLista ? 'Opción cargada a mano' : 'Cargar una opción a mano'}</div>
        <div class="pieza-campos">
          <label class="campo"><span>Proveedor</span>
            <input class="entrada chica" value=${linea.proveedor || ''} disabled=${bloqueado} placeholder="Concesionario o tienda" onInput=${(e) => poner('proveedor', e.target.value)} /></label>
          <label class="campo"><span>Precio unitario</span>
            <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${linea.precio} placeholder="0.00" etiqueta=${`Precio unitario de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && poner('precio', v)} /></div></label>
          <label class="campo"><span>Envío</span>
            <div class="con-prefijo"><i>$</i><${Numero} clase="chica der" valor=${linea.envio} placeholder="0 = gratis" etiqueta=${`Envío de ${rep.nombreEs}`} onCambio=${(v) => !bloqueado && poner('envio', v)} /></div></label>
          <label class="campo"><span>Estado</span>
            <input class="entrada chica" value=${linea.condicion || ''} disabled=${bloqueado} placeholder="Nuevo original" onInput=${(e) => poner('condicion', e.target.value)} /></label>
          <label class="campo"><span>Enlace de compra</span>
            <input class="entrada chica" value=${linea.url || ''} disabled=${bloqueado} placeholder="https://…" onInput=${(e) => poner('url', e.target.value.trim())} /></label>
        </div>
        ${urlMala ? html`<div style="color:var(--mal);font-size:12px">El enlace debe empezar con https://</div>` : null}
      </div>` : null}
      ${elegido && esPaseDeGoogle(linea.url) ? html`<div class="tenue" style="font-size:12px">El enlace de esta opción es un pase temporal de Google hacia la tienda y puede caducar. Si vas a comprar más adelante, ábrelo y pega la dirección de la tienda con «Corregir a mano».</div>` : null}
    `}

    <div class="fila-flex">
      <label class="casilla"><input type="checkbox" checked=${!fuera} disabled=${bloqueado} onChange=${(e) => poner('incluir', e.target.checked)} />Cotizar este repuesto</label>
      ${elegido && !fuera ? html`<label class="casilla"><input type="checkbox" checked=${!!linea.verificado} disabled=${bloqueado} onChange=${(e) => poner('verificado', e.target.checked)} />Verifiqué precio y compatibilidad en la tienda</label>` : null}
      ${fuera ? null : html`<div class="empuja fila-flex" style="gap:6px">
        ${linea.url && !urlMala && elegido ? html`<${Externo} clase="btn chico" href=${linea.url}><${Icono} n="enlace" t=${13} />Abrir lo elegido<//>` : null}
        <button class="btn chico" disabled=${bloqueado || ocupado} onClick=${onBuscar}><${Icono} n="girar" t=${13} />${ofertas.length ? 'Buscar de nuevo' : 'Buscar opciones'}</button>
        ${elegido && !deLista ? null : html`<button class="btn chico" disabled=${bloqueado} aria-expanded=${aMano ? 'true' : 'false'} onClick=${() => setAMano(!aMano)}>${elegido ? 'Corregir a mano' : 'Cargar a mano'}</button>`}
        <input ref=${archivo} type="file" accept="image/*" hidden onChange=${(e) => { subir(e.target.files); e.target.value = ''; }} />
        ${elegido ? html`<button class="btn chico" disabled=${bloqueado} onClick=${() => archivo.current && archivo.current.click()}><${Icono} n="foto" t=${13} />${linea.imagen ? 'Cambiar foto' : 'Subir foto'}</button>` : null}
        ${elegido ? html`<button class="btn chico peligro" disabled=${bloqueado} onClick=${() => actualizarCot((c) => { const l = lineasDe(c)[rep.id]; if (l) quitarEleccion(l); })}>Quitar elección</button>` : null}
      </div>`}
    </div>
  </div>`;
}

// ------------------------------------------------------------------ el paso

export function Paso5({ cot, bloqueado, Pie }) {
  const aj = almacen.ajustes();
  const moneda = aj.moneda;
  const criterio = aj.criterioOfertas || 'gratis';
  const ia = ui.ia;
  const repuestos = ordenarPiezas(cot.repuestos || []).filter((r) => r.incluir !== false);
  const res = resumen(cot);
  const s = seleccion(cot);
  const q = cot.cotizaciones[TIPO];
  const lineas = q.lineas;
  const dentro = repuestos.filter((r) => !(lineas[r.id] && lineas[r.id].incluir === false));
  const sinOpciones = dentro.filter((r) => !tienePrecio(lineas[r.id]) && !((lineas[r.id] || {}).ofertas || []).length);
  const conOpciones = dentro.some((r) => ((lineas[r.id] || {}).ofertas || []).length);
  const esta = busq.id === cot.id;
  const activa = busq.activa && esta;
  const otra = busq.activa && !esta;
  const b = q.busqueda || {};
  const alternasElegidas = dentro.filter((r) => { const l = lineas[r.id]; return tienePrecio(l) && (l.ofertas || []).some((o) => o.tipo === 'alterno' && esElegida(o, l)); }).length;

  const lanzar = (lista, forzar) => {
    if (!lista.length) { tostada('Todos los repuestos ya tienen opciones. Usa «Buscar de nuevo todas» para actualizarlas.'); return; }
    buscar(structuredClone(ui.cot), lista, criterio, forzar);
  };
  const cambiarCriterio = (c) => {
    almacen.guardarAjustes({ ...aj, criterioOfertas: c });
    if (!bloqueado) actualizarCot((x) => { for (const l of Object.values(lineasDe(x))) if (l && Array.isArray(l.ofertas)) l.ofertas = ordenar(l.ofertas, c); });
  };
  const irAlPendiente = () => {
    const p = s.faltan[0];
    const el = p && document.getElementById(`pieza-${p.id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  const confirmar = () => {
    actualizarCot((c) => { c.cotizaciones[TIPO].confirmada = { fecha: new Date().toISOString(), firma: firmaSeleccion(c) }; });
    tostada('Selección confirmada. Ahora escribe el porcentaje de ganancia.');
    irPaso(6);
  };

  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 5</span><h2>Opciones de compra de repuestos originales nuevos</h2></div>
      <p class="tarjeta-sub">Se buscan al menos ${MIN_OPCIONES} opciones por repuesto, solo de piezas originales y nuevas, en tiendas de Estados Unidos, con foto, proveedor, precio, envío y enlace. Elige la que más convenga en cada repuesto y confirma tu selección: la cotización se arma recién después de confirmar.</p>

      <div class="fila-flex">
        <div class="sim-cifra" style="min-width:150px"><span>Elegidos</span><strong class="num">${s.elegidos} de ${s.dentro}</strong></div>
        <div class="sim-cifra" style="min-width:150px"><span>Repuestos</span><strong class="num">${dinero(res.costoRepuestos, moneda)}</strong></div>
        <div class="sim-cifra" style="min-width:150px"><span>Envíos</span><strong class="num">${dinero(res.envios, moneda)}</strong></div>
        <div class="sim-cifra final" style="min-width:150px"><span>Costo de lo elegido</span><strong class="num">${dinero(res.subtotalCosto, moneda)}</strong></div>
        <div class="empuja fila-flex">
          ${activa
            ? html`<button class="btn peligro" onClick=${() => busq.ctrl && busq.ctrl.abort()}><${Icono} n="alto" t=${16} />Detener</button>`
            : html`
              ${conOpciones ? html`<button class="btn" disabled=${bloqueado || !ia.disponible || otra || !dentro.length} onClick=${() => lanzar(dentro, true)}><${Icono} n="girar" t=${15} />Buscar de nuevo todas</button>` : null}
              <button class="btn pri grande" disabled=${bloqueado || !ia.disponible || otra || !sinOpciones.length} onClick=${() => lanzar(sinOpciones, false)}>
                <${Icono} n="chispa" t=${18} />Buscar opciones${sinOpciones.length ? ` (${sinOpciones.length})` : ''}
              </button>`}
        </div>
      </div>

      <div class="fila-flex">
        <span class="tenue" style="font-size:12px">Ordenar las opciones por</span>
        <div class="segmento" role="group" aria-label="Orden de las opciones">
          <button aria-pressed=${criterio === 'gratis' ? 'true' : 'false'} onClick=${() => cambiarCriterio('gratis')}>Envío gratis primero</button>
          <button aria-pressed=${criterio === 'total' ? 'true' : 'false'} onClick=${() => cambiarCriterio('total')}>Menor total</button>
        </div>
      </div>

      ${activa ? html`<${Aviso} tono="info" icono="mundo">Buscando opciones: ${busq.hechos} de ${busq.total || '…'} grupos de piezas. ${busq.log.length ? busq.log[busq.log.length - 1] : ''}<//>` : null}
      ${esta && busq.error && !activa ? html`<${Aviso} tono="mal">${busq.error}<//>` : null}
      ${!ia.pendiente && !ia.disponible && ia.propia ? html`<${Aviso} tono="info" icono="info">La IA todavía no está conectada. <button class="enlace-btn" onClick=${() => irA('ajustes')}>Conéctala con tu clave en Ajustes</button> para buscar opciones automáticamente, o abre los enlaces de cada repuesto y carga los precios a mano.<//>` : null}
      ${!ia.pendiente && !ia.disponible && !ia.propia ? html`<${Aviso}>Claude no está disponible en esta vista. Abre los enlaces de cada repuesto y carga el precio, el envío y el enlace de compra a mano.<//>` : null}
      ${ia.disponible && !ia.webSearch ? html`<${Aviso}>${ia.propia ? 'La IA conectada trabaja sin búsqueda web' : 'Esta vista no ofrece búsqueda web'}, así que no puede traer opciones con precios vigentes. Usa los enlaces de cada repuesto y carga los precios a mano.<//>` : null}
      ${(b.avisos || []).length ? html`<${Aviso}><ul style="margin:0">${b.avisos.map((a) => html`<li>${a}</li>`)}</ul><//>` : null}
      <${Aviso} tono="info" icono="info">Los precios, las fotos y los enlaces que trae la IA son referenciales y cambian a diario. Antes de elegir, abre la tienda y confirma que la pieza sea original y nueva, el precio, la compatibilidad y el envío.${b.fecha ? ` Última búsqueda: ${fechaCorta(b.fecha)}.` : ''}<//>
    </section>

    ${!repuestos.length ? html`<div class="tarjeta vacio"><strong>No hay repuestos que cotizar</strong>Vuelve al paso 4 para identificar los repuestos o agregarlos a mano.</div>` : html`<div class="pila" style="gap:12px">
      ${repuestos.map((rep, i) => html`<${Pieza} key=${rep.id} cot=${cot} n=${i + 1} rep=${rep} moneda=${moneda} bloqueado=${bloqueado}
        ocupado=${busq.activa || !ia.disponible} onBuscar=${() => lanzar([rep], true)} />`)}
    </div>`}

    ${(b.fuentes || []).length ? html`<section class="tarjeta">
      <details class="tabla-datos">
        <summary>Páginas consultadas en la última búsqueda (${b.fuentes.length})</summary>
        <div class="fuentes-lista" style="margin-top:10px">
          ${b.fuentes.map((f) => html`<div class="fuente"><span>${esPaseDeGoogle(f.url) ? f.titulo || 'Resultado de Google' : dominio(f.url)}</span><${Externo} href=${f.url}>${esPaseDeGoogle(f.url) ? 'Abrir resultado' : f.titulo || f.url}<//></div>`)}
        </div>
      </details>
    </section>` : null}

    ${alternasElegidas ? html`<${Aviso}>${alternasElegidas === 1 ? 'Un repuesto tiene' : `${alternasElegidas} repuestos tienen`} elegida una opción alterna (no original) de una búsqueda anterior. Si quieres solo originales, cámbiala por otra opción o búscala de nuevo.<//>` : null}

    ${repuestos.length ? html`<section class=${`tarjeta confirmar ${s.confirmada ? 'hecha' : ''}`}>
      <div style="min-width:0;flex:1">
        <h3 class="tarjeta-titulo">${s.confirmada ? 'Selección confirmada' : 'Confirma tu selección'}</h3>
        <p class="tarjeta-sub" style="margin-top:4px">
          ${s.confirmada
            ? `Confirmaste ${s.elegidos} repuesto${s.elegidos === 1 ? '' : 's'}${s.fecha ? ` el ${fechaCorta(s.fecha)}` : ''}${s.fuera ? ` y dejaste ${s.fuera} sin cotizar` : ''}. Si cambias una opción, un precio o la lista de repuestos, tendrás que confirmar de nuevo.`
            : s.cambio && s.completa
              ? 'Cambiaste algo después de confirmar. Revisa y vuelve a confirmar para generar la cotización.'
              : s.completa
                ? `Elegiste una opción en los ${s.dentro} repuesto${s.dentro === 1 ? '' : 's'}${s.fuera ? ` (${s.fuera} no se cotiza${s.fuera === 1 ? '' : 'n'})` : ''}. Al confirmar pasas a escribir el porcentaje de ganancia.`
                : s.dentro
                  ? `Falta elegir en ${s.faltan.length} de ${s.dentro} repuestos: ${s.faltan.slice(0, 3).map((r) => r.nombreEs || r.nombreEn).join(', ')}${s.faltan.length > 3 ? '…' : ''}. Elige una opción o desmarca «Cotizar este repuesto».`
                  : 'Todos los repuestos están marcados como «no se cotiza». Incluye al menos uno.'}
        </p>
      </div>
      <div class="fila-flex" style="gap:8px">
        ${!s.completa && s.faltan.length ? html`<button class="btn" onClick=${irAlPendiente}>Ir al que falta</button>` : null}
        ${s.confirmada
          ? html`<button class="btn pri grande" onClick=${() => irPaso(6)}>Definir la ganancia<${Icono} n="flecha-der" t=${16} /></button>`
          : html`<button class="btn pri grande" disabled=${bloqueado || !s.completa} onClick=${confirmar}><${Icono} n="check" t=${17} />Confirmar selección</button>`}
      </div>
    </section>` : null}

    <${Pie} siguiente="Definir la ganancia" cerrado=${!s.confirmada} bloqueo=${s.confirmada ? '' : 'Confirma tu selección para continuar'} />
  </div>`;
}
