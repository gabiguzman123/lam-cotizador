// Paso 4 — Identificación automática de repuestos con investigación profunda.

import { html, useState, useEffect, useRef, Icono, Pill, Aviso, Externo, Modal, Numero, Imagen, fechaCorta } from '../ui.js';
import * as almacen from '../almacen.js';
import { ui, avisar, actualizarCot, tostada, confirmar, irA } from '../estado.js';
import { idCorto, dominio } from '../plataforma.js';
import { investigar, mensajeError, PROFUNDIDADES, ordenarPiezas } from '../ia.js';

const FASES = [
  { id: 'vision', titulo: 'Análisis de las fotos', nota: 'La IA mira cada foto y lista las piezas dañadas y los daños ocultos probables.' },
  { id: 'catalogos', titulo: 'Catálogos y diagramas originales', nota: 'Busca en Internet el código OEM de cada pieza en catálogos publicados.' },
  { id: 'revision', titulo: 'Revisión de piezas faltantes', nota: 'Soportes, tornillería, clips y complementarios para dejar la unidad operativa.' },
  { id: 'verificacion', titulo: 'Segunda fuente', nota: 'Confirma cada código en otro catálogo distinto.' },
];

const NOMBRE_CAT = { exterior: 'Exterior', interior: 'Interior', mecanico: 'Mecánico', estructural: 'Estructural' };
export const NOMBRE_TIPO_PIEZA = { principal: 'Principal', soporte: 'Soporte', tornilleria: 'Tornillería', clip: 'Clip', accesorio: 'Accesorio', otro: 'Otro' };
const COMPAT = {
  confirmada: { tono: 'bien', nombre: 'Confirmada' },
  probable: { tono: 'azul', nombre: 'Probable' },
  por_verificar: { tono: 'aviso', nombre: 'Por verificar' },
};
const PRIORIDAD = { alta: { tono: 'mal', nombre: 'Prioridad alta' }, media: { tono: 'aviso', nombre: 'Prioridad media' }, baja: { tono: '', nombre: 'Prioridad baja' } };

// La investigación sigue aunque se cambie de pantalla: su estado vive fuera de los componentes.
const corrida = { id: null, activa: false, fases: {}, log: [], fuentes: [], error: '', ctrl: null, parcial: null, inicio: 0 };

const claveNombre = (p) => `${String(p.nombreEn || p.nombreEs || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}|${p.lado || ''}`;

/** Une el resultado de la IA con lo que ya había: conserva lo cargado a mano y los precios. */
function fusionar(c, r, estado, profundidad, fases) {
  const viejos = c.repuestos || [];
  const manuales = viejos.filter((p) => p.origen === 'manual');
  const delaIA = viejos.filter((p) => p.origen !== 'manual');
  const tomados = new Set();
  const mapa = new Map();
  const nuevos = (r.repuestos || []).map((p) => {
    const previo = delaIA.find((v) => !tomados.has(v.id) && ((p.oem && v.oem === p.oem) || claveNombre(v) === claveNombre(p)));
    if (!previo) return p;
    tomados.add(previo.id);
    mapa.set(p.id, previo.id);
    return { ...p, id: previo.id, incluir: previo.incluir, imagen: previo.imagen };
  });
  for (const p of nuevos) if (p.padre && mapa.has(p.padre)) p.padre = mapa.get(p.padre);
  c.repuestos = [...nuevos, ...manuales];
  const ids = new Set(c.repuestos.map((p) => p.id));
  for (const q of Object.values(c.cotizaciones || {})) {
    const lineas = (q && q.lineas) || {};
    for (const k of Object.keys(lineas)) if (!ids.has(k)) delete lineas[k];
  }
  const revisados = new Map((c.danosOcultos || []).map((o) => [`${o.zona}|${o.sospecha}`.toLowerCase(), o]));
  const ocultosManuales = (c.danosOcultos || []).filter((o) => o.origen === 'manual');
  c.danosOcultos = [
    ...(r.danosOcultos || []).map((o) => {
      const previo = revisados.get(`${o.zona}|${o.sospecha}`.toLowerCase());
      return previo ? { ...o, id: previo.id, revisado: previo.revisado } : o;
    }),
    ...ocultosManuales,
  ];
  c.investigacion = {
    estado,
    profundidad,
    fecha: new Date().toISOString(),
    resumen: r.resumen || '',
    fuentes: (r.fuentes || []).slice(0, 40),
    avisos: (r.avisos || []).slice(0, 12),
    pendientes: (r.pendientes || []).slice(0, 8),
    webSearch: !!r.webSearch,
    llamadas: r.llamadas || 0,
    fases,
  };
}

function guardarResultado(id, r, estado, profundidad) {
  const fases = Object.fromEntries(Object.entries(corrida.fases).map(([k, v]) => [k, { estado: v.estado === 'en_curso' ? 'error' : v.estado, detalle: v.detalle }]));
  if (ui.cot && ui.cot.id === id) {
    actualizarCot((c) => fusionar(c, r, estado, profundidad, fases));
    return;
  }
  const base = almacen.cotizacion(id);
  if (!base) return;
  const c = structuredClone(base);
  fusionar(c, r, estado, profundidad, fases);
  almacen.guardarCotizacion(c, { ya: true });
}

async function iniciar(cot, profundidad, forzar) {
  const cap = ui.ia;
  if (!cap || !cap.disponible) { tostada(cap && cap.propia ? 'Conecta la IA con tu clave en Ajustes, o carga los repuestos a mano.' : 'Claude no está disponible en esta vista. Carga los repuestos a mano.', 'mal'); return; }
  Object.assign(corrida, { id: cot.id, activa: true, fases: {}, log: [], fuentes: [], error: '', parcial: null, inicio: Date.now(), ctrl: new AbortController() });
  avisar();
  const emitir = (ev) => {
    if (ev.tipo === 'fase') corrida.fases[ev.id] = { estado: ev.estado, detalle: ev.detalle };
    else if (ev.tipo === 'log') corrida.log = [...corrida.log, ev.msg].slice(-60);
    else if (ev.tipo === 'fuentes') corrida.fuentes = ev.lista;
    else if (ev.tipo === 'parcial') corrida.parcial = ev;
    avisar();
  };
  try {
    const fotos = [];
    for (const f of cot.fotos || []) {
      const blob = await almacen.blobImagen(f);
      if (blob) fotos.push({ blob, catNombre: NOMBRE_CAT[f.cat] || 'Exterior', nota: f.nota || '' });
    }
    if ((cot.fotos || []).length && !fotos.length) emitir({ tipo: 'log', msg: 'Las fotos no están disponibles en este navegador: se usa solo la descripción.' });
    const r = await investigar({ cot, fotos, cap, profundidad, emitir, signal: corrida.ctrl.signal, forzar });
    guardarResultado(cot.id, r, 'completa', profundidad);
    tostada(`Identificación lista: ${r.repuestos.length} repuesto${r.repuestos.length === 1 ? '' : 's'}.`);
  } catch (e) {
    const cancelada = (e && (e.code === 'cancelled' || e.name === 'AbortError')) || corrida.ctrl.signal.aborted;
    corrida.error = cancelada ? 'Investigación detenida.' : mensajeError(e);
    for (const k of Object.keys(corrida.fases)) {
      if (corrida.fases[k].estado === 'en_curso') corrida.fases[k] = { estado: 'error', detalle: cancelada ? 'Detenida' : 'Interrumpida' };
    }
    const p = corrida.parcial;
    if (p && p.repuestos && p.repuestos.length) {
      guardarResultado(cot.id, {
        repuestos: p.repuestos, danosOcultos: p.danosOcultos, resumen: p.resumen, fuentes: corrida.fuentes,
        avisos: [`La investigación no terminó: ${corrida.error} Se guardó lo avanzado.`], pendientes: [], webSearch: cap.webSearch, llamadas: 0,
      }, 'parcial', profundidad);
    }
    if (!cancelada) tostada(corrida.error, 'mal');
  } finally {
    corrida.activa = false;
    avisar();
  }
}

function piezaVacia() {
  return {
    id: idCorto('r'), nombreEs: '', nombreEn: '', oem: '', oemAlt: [], cant: 1, grupo: '', lado: '', tipo: 'principal', padre: null,
    accion: 'reemplazar', dano: '', compat: { estado: 'por_verificar', nota: '' }, confianza: 1,
    diagramaUrl: '', fuenteUrl: '', fuenteNombre: '', verificaciones: 0, fotos: [], origen: 'manual', sugerido: false, incluir: true,
  };
}

function Reloj() {
  const [, tic] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tic((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((Date.now() - corrida.inicio) / 1000));
  return html`<span class="num">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span>`;
}

function Consola({ fases, log, fuentes, activa }) {
  const caja = useRef(null);
  useEffect(() => { if (caja.current) caja.current.scrollTop = caja.current.scrollHeight; }, [log.length]);
  return html`<div class="rejilla-2">
    <div class="fases">
      ${FASES.map((f, i) => {
        const e = fases[f.id] || { estado: 'pendiente', detalle: '' };
        return html`<div class=${`fase ${e.estado}`}>
          <div class="fase-marca">${e.estado === 'en_curso' ? html`<${Icono} n="girar" t=${15} clase="girando" />` : e.estado === 'lista' ? html`<${Icono} n="check" t=${15} />` : e.estado === 'error' ? html`<${Icono} n="x" t=${15} />` : i + 1}</div>
          <div>
            <div class="fase-titulo">${f.titulo}</div>
            <div class="fase-detalle">${e.detalle || f.nota}</div>
          </div>
        </div>`;
      })}
    </div>
    <div class="pila" style="gap:12px">
      ${log.length ? html`<div>
        <div class="etiqueta" style="margin-bottom:6px">Bitácora${activa ? html` · <${Reloj} />` : null}</div>
        <div class="bitacora" ref=${caja}>${log.map((l) => html`<div>› ${l}</div>`)}</div>
      </div>` : null}
      <div>
        <div class="etiqueta" style="margin-bottom:6px">Fuentes consultadas${fuentes.length ? ` (${fuentes.length})` : ''}</div>
        ${fuentes.length ? html`<div class="fuentes-lista">
          ${fuentes.map((f) => html`<div class="fuente"><span>${dominio(f.url)}</span><${Externo} href=${f.url}>${f.titulo || f.url}<//></div>`)}
        </div>` : html`<p class="tenue" style="font-size:12px">${activa ? 'Aparecerán aquí a medida que se consulten catálogos.' : 'Esta identificación no citó páginas web.'}</p>`}
      </div>
    </div>
  </div>`;
}

function EditorPieza({ cot, id, onCerrar, bloqueado }) {
  const p = cot.repuestos.find((x) => x.id === id);
  const archivo = useRef(null);
  if (!p) return null;
  const poner = (campo, valor) => actualizarCot((c) => {
    const x = c.repuestos.find((y) => y.id === id);
    if (x) x[campo] = valor;
  });
  const ponerCompat = (campo, valor) => actualizarCot((c) => {
    const x = c.repuestos.find((y) => y.id === id);
    if (x) x.compat = { ...x.compat, [campo]: valor };
  });
  const principales = cot.repuestos.filter((x) => x.id !== id && !x.padre);
  const subir = async (files) => {
    const f = files && files[0];
    if (!f) return;
    try {
      const { blob } = await almacen.prepararFoto(f, 1200);
      const ref = await almacen.subirImagen(blob);
      if (p.imagen) almacen.eliminarImagen(p.imagen);
      poner('imagen', ref);
    } catch (e) {
      tostada(e.message || 'No se pudo agregar la imagen.', 'mal');
    }
  };
  return html`<${Modal} titulo="Detalle del repuesto" ancho onCerrar=${onCerrar}
    pie=${html`<button class="btn pri" onClick=${onCerrar}>Listo</button>`}>
    <div class="rejilla-2" style="gap:12px">
      <label class="campo"><span>Nombre en español</span><input value=${p.nombreEs} disabled=${bloqueado} onInput=${(e) => poner('nombreEs', e.target.value)} /></label>
      <label class="campo"><span>Nombre en inglés</span><input value=${p.nombreEn} disabled=${bloqueado} placeholder="Como aparece en el catálogo" onInput=${(e) => poner('nombreEn', e.target.value)} /></label>
      <label class="campo"><span>Código OEM</span><input class="entrada mono" value=${p.oem} disabled=${bloqueado} onInput=${(e) => poner('oem', e.target.value.toUpperCase().trim())} /></label>
      <label class="campo"><span>Códigos alternos o reemplazos</span><input class="entrada mono" value=${(p.oemAlt || []).join(', ')} disabled=${bloqueado} placeholder="Separados por coma"
        onInput=${(e) => poner('oemAlt', e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean).slice(0, 6))} /></label>
      <label class="campo"><span>Cantidad</span><${Numero} valor=${p.cant} min=${1} max=${999} onCambio=${(n) => poner('cant', Math.max(1, Math.round(n || 1)))} /></label>
      <label class="campo"><span>Tipo de pieza</span>
        <select value=${p.tipo} disabled=${bloqueado} onChange=${(e) => poner('tipo', e.target.value)}>
          ${Object.entries(NOMBRE_TIPO_PIEZA).map(([k, v]) => html`<option value=${k}>${v}</option>`)}
        </select>
      </label>
      <label class="campo"><span>Grupo o sistema</span><input value=${p.grupo} disabled=${bloqueado} placeholder="Carrocería frontal, enfriamiento…" onInput=${(e) => poner('grupo', e.target.value)} /></label>
      <label class="campo"><span>Lado o posición</span><input value=${p.lado} disabled=${bloqueado} placeholder="derecho, izquierdo, delantero…" onInput=${(e) => poner('lado', e.target.value)} /></label>
      <label class="campo"><span>Complementa a</span>
        <select value=${p.padre || ''} disabled=${bloqueado} onChange=${(e) => poner('padre', e.target.value || null)}>
          <option value="">Ninguno: es una pieza independiente</option>
          ${principales.map((x) => html`<option value=${x.id}>${x.nombreEs || x.nombreEn}</option>`)}
        </select>
      </label>
      <label class="campo"><span>Acción</span>
        <select value=${p.accion} disabled=${bloqueado} onChange=${(e) => poner('accion', e.target.value)}>
          <option value="reemplazar">Reemplazar</option><option value="reparar">Reparar</option><option value="inspeccionar">Inspeccionar antes de decidir</option>
        </select>
      </label>
    </div>
    <label class="campo"><span>Daño observado</span><textarea style="min-height:64px" value=${p.dano} disabled=${bloqueado} onInput=${(e) => poner('dano', e.target.value)}></textarea></label>
    <div class="rejilla-2" style="gap:12px">
      <label class="campo"><span>Compatibilidad</span>
        <select value=${p.compat.estado} disabled=${bloqueado} onChange=${(e) => ponerCompat('estado', e.target.value)}>
          <option value="confirmada">Confirmada para esta unidad</option><option value="probable">Probable</option><option value="por_verificar">Por verificar</option>
        </select>
      </label>
      <label class="campo"><span>Nota de compatibilidad</span><input value=${p.compat.nota} disabled=${bloqueado} placeholder="Años, versión, lado, fecha de producción…" onInput=${(e) => ponerCompat('nota', e.target.value)} /></label>
      <label class="campo"><span>Enlace al diagrama</span><input value=${p.diagramaUrl} disabled=${bloqueado} placeholder="https://…" onInput=${(e) => poner('diagramaUrl', e.target.value.trim())} /></label>
      <label class="campo"><span>Enlace a la fuente del código</span><input value=${p.fuenteUrl} disabled=${bloqueado} placeholder="https://…" onInput=${(e) => poner('fuenteUrl', e.target.value.trim())} /></label>
    </div>
    <div class="fila-flex">
      <div class="mini-foto"><${Imagen} refImg=${p.imagen} alt="Imagen del repuesto" tipo=${cot.unidad.tipo} /></div>
      <div style="min-width:0;flex:1">
        <div class="etiqueta">Imagen o diagrama del repuesto</div>
        <div class="tenue" style="font-size:12px">Las páginas no pueden mostrar imágenes de otros sitios: guarda la imagen del catálogo y adjúntala aquí. Sale en las cotizaciones.</div>
      </div>
      <input ref=${archivo} type="file" accept="image/*" hidden onChange=${(e) => { subir(e.target.files); e.target.value = ''; }} />
      <button class="btn chico" disabled=${bloqueado} onClick=${() => archivo.current && archivo.current.click()}><${Icono} n="foto" t=${14} />${p.imagen ? 'Cambiar' : 'Adjuntar'}</button>
      ${p.imagen ? html`<button class="btn chico peligro" disabled=${bloqueado} onClick=${() => { almacen.eliminarImagen(p.imagen); poner('imagen', null); }}>Quitar</button>` : null}
    </div>
  <//>`;
}

function EditorOculto({ cot, id, onCerrar, bloqueado }) {
  const o = (cot.danosOcultos || []).find((x) => x.id === id);
  if (!o) return null;
  const poner = (campo, valor) => actualizarCot((c) => {
    const x = c.danosOcultos.find((y) => y.id === id);
    if (x) x[campo] = valor;
  });
  return html`<${Modal} titulo="Punto de inspección física" onCerrar=${onCerrar} pie=${html`<button class="btn pri" onClick=${onCerrar}>Listo</button>`}>
    <label class="campo"><span>Zona</span><input value=${o.zona} disabled=${bloqueado} placeholder="Soporte del radiador" onInput=${(e) => poner('zona', e.target.value)} /></label>
    <label class="campo"><span>Qué podría estar dañado</span><textarea style="min-height:60px" value=${o.sospecha} disabled=${bloqueado} onInput=${(e) => poner('sospecha', e.target.value)}></textarea></label>
    <label class="campo"><span>Cómo inspeccionarlo</span><textarea style="min-height:60px" value=${o.inspeccion} disabled=${bloqueado} onInput=${(e) => poner('inspeccion', e.target.value)}></textarea></label>
    <label class="campo"><span>Prioridad</span>
      <select value=${o.prioridad} disabled=${bloqueado} onChange=${(e) => poner('prioridad', e.target.value)}>
        <option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option>
      </select>
    </label>
  <//>`;
}

export function Paso4({ cot, bloqueado, Pie }) {
  const [editando, setEditando] = useState(null);
  const [ocultoEd, setOcultoEd] = useState(null);
  const inv = cot.investigacion || {};
  const [prof, setProf] = useState(inv.profundidad || 'profunda');
  const ia = ui.ia;
  const esta = corrida.id === cot.id;
  const activa = esta && corrida.activa;
  const otraActiva = corrida.activa && !esta;
  const fotos = (cot.fotos || []).length;
  const hayTexto = (cot.descripcionDanos || '').trim().length > 0;
  const u = cot.unidad;
  const faltaUnidad = !(u.marca && u.modelo);
  const sinInsumos = !fotos && !hayTexto;
  const yaHay = (cot.repuestos || []).length > 0;

  const viendoParcial = activa && corrida.parcial && corrida.parcial.repuestos;
  const repuestos = viendoParcial ? corrida.parcial.repuestos : ordenarPiezas(cot.repuestos || []);
  const ocultos = viendoParcial ? corrida.parcial.danosOcultos || [] : cot.danosOcultos || [];
  const soloVer = bloqueado || !!viendoParcial;
  const incluidos = repuestos.filter((r) => r.incluir !== false);
  const conOem = incluidos.filter((r) => r.oem).length;
  const confirmados = incluidos.filter((r) => r.compat && r.compat.estado === 'confirmada').length;

  const lanzar = () => {
    const ir = () => iniciar(structuredClone(ui.cot), prof, yaHay);
    if (yaHay) {
      confirmar({
        titulo: 'Volver a investigar',
        texto: 'Se reemplazan los repuestos que identificó la IA. Se conservan los que agregaste a mano y los precios de las piezas que vuelvan a aparecer.',
        etiqueta: 'Investigar de nuevo',
        accion: ir,
      });
    } else ir();
  };

  const ponerPieza = (id, campo, valor) => actualizarCot((c) => {
    const x = c.repuestos.find((y) => y.id === id);
    if (x) x[campo] = valor;
  });
  const quitarPieza = (p) => actualizarCot((c) => {
    c.repuestos = c.repuestos.filter((x) => x.id !== p.id);
    for (const x of c.repuestos) if (x.padre === p.id) x.padre = null;
    for (const q of Object.values(c.cotizaciones || {})) if (q && q.lineas) delete q.lineas[p.id];
  });
  const agregarPieza = () => {
    const nueva = piezaVacia();
    actualizarCot((c) => { c.repuestos.push(nueva); });
    setEditando(nueva.id);
  };
  const agregarOculto = () => {
    const nuevo = { id: idCorto('o'), zona: '', sospecha: '', motivo: '', inspeccion: '', prioridad: 'media', revisado: false, origen: 'manual' };
    actualizarCot((c) => { c.danosOcultos.push(nuevo); });
    setOcultoEd(nuevo.id);
  };

  const fases = esta && Object.keys(corrida.fases).length ? corrida.fases : inv.fases || {};
  const log = esta ? corrida.log : [];
  const fuentes = esta && corrida.fuentes.length ? corrida.fuentes : inv.fuentes || [];
  const mostrarConsola = activa || (esta && corrida.log.length > 0) || inv.estado === 'completa' || inv.estado === 'parcial';

  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 4</span><h2>Identificación automática de repuestos</h2></div>
      <p class="tarjeta-sub">La IA analiza las fotos, consulta diagramas y catálogos originales en Internet y arma la lista completa: nombre en español e inglés, código OEM, cantidad, compatibilidad, complementarios y posibles daños ocultos.</p>

      <div>
        <div class="etiqueta" style="margin-bottom:8px">Profundidad de la investigación</div>
        <div class="opciones-prof" role="group" aria-label="Profundidad de la investigación">
          ${Object.entries(PROFUNDIDADES).map(([k, p]) => html`<button class="opcion" aria-pressed=${prof === k ? 'true' : 'false'} disabled=${activa} onClick=${() => setProf(k)}>
            <strong>${p.nombre}</strong><span>${p.detalle}</span>
          </button>`)}
        </div>
      </div>

      <div class="fila-flex">
        <${Pill} tono=${fotos ? 'bien' : 'aviso'}>${fotos} foto${fotos === 1 ? '' : 's'}<//>
        <${Pill} tono=${cot.vin && cot.vin.valor ? 'bien' : ''}>${cot.vin && cot.vin.valor ? 'Con VIN' : 'Sin VIN'}<//>
        <${Pill} tono=${hayTexto ? 'bien' : ''}>${hayTexto ? 'Con descripción' : 'Sin descripción'}<//>
        ${ia.disponible ? html`<${Pill} tono=${ia.webSearch ? 'bien' : 'aviso'}>${ia.webSearch ? 'Búsqueda web activa' : 'Sin búsqueda web'}<//>` : null}
        <div class="empuja fila-flex">
          ${activa
            ? html`<button class="btn peligro" onClick=${() => corrida.ctrl && corrida.ctrl.abort()}><${Icono} n="alto" t=${16} />Detener</button>`
            : html`<button class="btn pri grande" disabled=${bloqueado || !ia.disponible || sinInsumos || otraActiva} onClick=${lanzar}>
                <${Icono} n="chispa" t=${18} />${yaHay ? 'Investigar de nuevo' : 'Investigar repuestos'}
              </button>`}
        </div>
      </div>

      ${ia.pendiente ? html`<${Aviso} tono="info" icono="info">Conectando con la IA…<//>` : null}
      ${!ia.pendiente && !ia.disponible && ia.propia ? html`<${Aviso} tono="info" icono="info">La IA todavía no está conectada. <button class="enlace-btn" onClick=${() => irA('ajustes')}>Conéctala con tu clave en Ajustes</button> para identificar los repuestos automáticamente, o agrégalos a mano más abajo.<//>` : null}
      ${!ia.pendiente && !ia.disponible && !ia.propia ? html`<${Aviso}>Claude no está disponible en esta vista, así que la identificación automática no puede ejecutarse aquí. Puedes agregar los repuestos a mano más abajo y seguir con la cotización.<//>` : null}
      ${ia.disponible && !ia.webSearch ? html`<${Aviso}>${ia.propia ? 'La IA conectada trabaja sin búsqueda web.' : 'Esta vista no ofrece búsqueda web.'} La IA puede listar las piezas, pero los códigos OEM saldrían de su memoria y quedarán todos por verificar.<//>` : null}
      ${ia.disponible && fotos > 0 && !ia.imagenes ? html`<${Aviso}>${ia.propia ? 'El envío de fotos a la IA está apagado o el modelo no las admite' : 'Esta vista no puede enviar fotos a Claude'}: la identificación usará solo la descripción escrita.<//>` : null}
      ${sinInsumos ? html`<${Aviso} tono="info" icono="info">Sube al menos una foto o escribe la descripción del daño en el paso 3 para poder investigar.<//>` : null}
      ${faltaUnidad && !sinInsumos ? html`<${Aviso}>Falta la marca o el modelo en el paso 1. Sin esos datos los códigos OEM no serán confiables.<//>` : null}
      ${otraActiva ? html`<${Aviso} tono="info" icono="info">Hay una investigación en curso para otra cotización. Espera a que termine.<//>` : null}
      ${esta && corrida.error && !activa ? html`<${Aviso} tono="mal">${corrida.error}<//>` : null}

      ${mostrarConsola ? html`<${Consola} fases=${fases} log=${log} fuentes=${fuentes} activa=${activa} />` : null}
    </section>

    ${inv.resumen || (inv.avisos || []).length || (inv.pendientes || []).length ? html`<section class="tarjeta pila" style="gap:12px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Resultado de la investigación</h3>
        <span class="tarjeta-sub empuja">${inv.estado === 'parcial' ? 'Incompleta · ' : ''}${PROFUNDIDADES[inv.profundidad] ? PROFUNDIDADES[inv.profundidad].nombre : ''}${inv.fecha ? ` · ${fechaCorta(inv.fecha)}` : ''}${inv.llamadas ? ` · ${inv.llamadas} consultas` : ''}</span>
      </div>
      ${inv.resumen ? html`<p>${inv.resumen}</p>` : null}
      ${(inv.avisos || []).length ? html`<${Aviso}><strong>A tener en cuenta</strong><ul>${inv.avisos.map((a) => html`<li>${a}</li>`)}</ul><//>` : null}
      ${(inv.pendientes || []).length ? html`<${Aviso} tono="info" icono="camara"><strong>Fotos o datos que ayudarían</strong><ul>${inv.pendientes.map((a) => html`<li>${a}</li>`)}</ul><//>` : null}
    </section>` : null}

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Repuestos</h3>
        ${repuestos.length ? html`<span class="tarjeta-sub">${incluidos.length} incluidos · ${conOem} con código OEM · ${confirmados} con compatibilidad confirmada</span>` : null}
        <button class="btn chico empuja" disabled=${soloVer} onClick=${agregarPieza}><${Icono} n="mas" t=${14} />Agregar repuesto</button>
      </div>
      ${viendoParcial ? html`<${Aviso} tono="info" icono="info">Vista previa mientras avanza la investigación. Podrás editar la lista cuando termine.<//>` : null}
      ${repuestos.length ? html`<div class="tabla-caja">
        <table class="tabla">
          <thead><tr>
            <th class="centro" title="Incluir en las cotizaciones">Incl.</th><th>Repuesto</th><th>Código OEM</th><th class="der">Cant.</th><th>Tipo</th><th>Compatibilidad</th><th>Fuente</th><th></th>
          </tr></thead>
          <tbody>
            ${repuestos.map((p) => {
              const comp = COMPAT[(p.compat && p.compat.estado) || 'por_verificar'] || COMPAT.por_verificar;
              return html`<tr key=${p.id} class=${`${p.padre ? 'hija' : ''} ${p.incluir === false ? 'excluida' : ''}`}>
                <td class="centro"><input type="checkbox" checked=${p.incluir !== false} disabled=${soloVer} aria-label=${`Incluir ${p.nombreEs}`} onChange=${(e) => ponerPieza(p.id, 'incluir', e.target.checked)} /></td>
                <td>
                  <div class="celda-nombre">
                    <input class="entrada chica" value=${p.nombreEs} disabled=${soloVer} placeholder="Nombre del repuesto" aria-label="Nombre en español" onInput=${(e) => ponerPieza(p.id, 'nombreEs', e.target.value)} />
                    <span class="tenue" style="font-size:11.5px">${p.nombreEn || 'Sin nombre en inglés'}${p.lado ? ` · ${p.lado}` : ''}${p.sugerido ? ' · sugerido por la revisión' : ''}${p.origen === 'manual' ? ' · agregado a mano' : ''}</span>
                  </div>
                </td>
                <td class="celda-oem">
                  <input class="entrada chica mono" value=${p.oem} disabled=${soloVer} placeholder="Sin código" aria-label=${`Código OEM de ${p.nombreEs}`} onInput=${(e) => ponerPieza(p.id, 'oem', e.target.value.toUpperCase().trim())} />
                  ${(p.oemAlt || []).length ? html`<div class="tenue mono" style="font-size:11px;margin-top:3px">Alt.: ${p.oemAlt.join(', ')}</div>` : null}
                </td>
                <td class="der" style="width:70px"><${Numero} clase="chica der" valor=${p.cant} min=${1} max=${999} etiqueta=${`Cantidad de ${p.nombreEs}`} onCambio=${(n) => !soloVer && ponerPieza(p.id, 'cant', Math.max(1, Math.round(n || 1)))} /></td>
                <td><span class="chip">${NOMBRE_TIPO_PIEZA[p.tipo] || 'Otro'}</span></td>
                <td style="min-width:170px">
                  <${Pill} tono=${comp.tono}>${comp.nombre}<//>
                  ${p.compat && p.compat.nota ? html`<div class="tenue" style="font-size:11.5px;margin-top:3px">${p.compat.nota.length > 110 ? `${p.compat.nota.slice(0, 108)}…` : p.compat.nota}</div>` : null}
                </td>
                <td style="white-space:nowrap">
                  ${p.fuenteUrl ? html`<${Externo} href=${p.fuenteUrl}>${p.fuenteNombre || dominio(p.fuenteUrl) || 'Fuente'}<//>` : html`<span class="tenue">—</span>`}
                  ${p.diagramaUrl && p.diagramaUrl !== p.fuenteUrl ? html`<div><${Externo} href=${p.diagramaUrl}>Diagrama<//></div>` : null}
                  ${p.verificaciones > 1 ? html`<div class="tenue" style="font-size:11px">${p.verificaciones} fuentes</div>` : null}
                </td>
                <td>
                  <div class="fila-flex" style="flex-wrap:nowrap;gap:6px">
                    <button class="btn icono" aria-label=${`Ver detalle de ${p.nombreEs}`} title="Detalle" disabled=${!!viendoParcial} onClick=${() => setEditando(p.id)}><${Icono} n="editar" t=${15} /></button>
                    <button class="btn icono peligro" aria-label=${`Quitar ${p.nombreEs}`} title="Quitar" disabled=${soloVer} onClick=${() => quitarPieza(p)}><${Icono} n="basura" t=${15} /></button>
                  </div>
                </td>
              </tr>`;
            })}
          </tbody>
        </table>
      </div>` : html`<div class="vacio"><strong>Aún no hay repuestos</strong>${ia.disponible ? 'Inicia la investigación o agrega los repuestos a mano.' : 'Agrega los repuestos a mano con el botón de arriba.'}</div>`}
    </section>

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Posibles daños ocultos</h3>
        <span class="tarjeta-sub">Requieren inspección física antes de cerrar la lista.</span>
        <button class="btn chico empuja" disabled=${soloVer} onClick=${agregarOculto}><${Icono} n="mas" t=${14} />Agregar punto</button>
      </div>
      ${ocultos.length ? html`<div class="lista">
        ${ocultos.map((o) => {
          const pr = PRIORIDAD[o.prioridad] || PRIORIDAD.media;
          return html`<div class="renglon" key=${o.id} style=${o.revisado ? 'opacity:0.6' : ''}>
            <div class="miniatura"><${Icono} n=${o.revisado ? 'check' : 'alerta'} t=${20} /></div>
            <div class="renglon-principal">
              <div class="renglon-titulo">${o.zona || 'Zona por definir'}</div>
              <div class="renglon-sub">${[o.sospecha, o.motivo].filter(Boolean).join(' · ')}</div>
              ${o.inspeccion ? html`<div class="renglon-sub"><strong>Inspección:</strong> ${o.inspeccion}</div>` : null}
            </div>
            <${Pill} tono=${pr.tono}>${pr.nombre}<//>
            <label class="casilla"><input type="checkbox" checked=${!!o.revisado} disabled=${soloVer} onChange=${(e) => actualizarCot((c) => { const x = c.danosOcultos.find((y) => y.id === o.id); if (x) x.revisado = e.target.checked; })} />Inspeccionado</label>
            <button class="btn icono" aria-label="Editar punto de inspección" disabled=${!!viendoParcial} onClick=${() => setOcultoEd(o.id)}><${Icono} n="editar" t=${15} /></button>
            <button class="btn icono peligro" aria-label="Quitar punto de inspección" disabled=${soloVer} onClick=${() => actualizarCot((c) => { c.danosOcultos = c.danosOcultos.filter((y) => y.id !== o.id); })}><${Icono} n="basura" t=${15} /></button>
          </div>`;
        })}
      </div>` : html`<p class="tenue">Sin puntos de inspección registrados.</p>`}
    </section>

    <${Aviso} tono="info" icono="escudo"><strong>Lista sujeta a inspección mecánica.</strong> El objetivo es reunir todos los repuestos para dejar la unidad completamente operativa. Antes de comprar, confirma cada código OEM en su fuente y con el VIN de la unidad.<//>

    <${Pie} siguiente="Buscar precios" />
    ${editando ? html`<${EditorPieza} cot=${cot} id=${editando} bloqueado=${bloqueado} onCerrar=${() => setEditando(null)} />` : null}
    ${ocultoEd ? html`<${EditorOculto} cot=${cot} id=${ocultoEd} bloqueado=${bloqueado} onCerrar=${() => setOcultoEd(null)} />` : null}
  </div>`;
}
