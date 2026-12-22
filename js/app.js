// Cotizador de repuestos LAM — arranque, marco de la aplicación y navegación.

import { html, render, useEffect, useState, Icono, Modal, iniciales } from './ui.js';
import * as almacen from './almacen.js';
import {
  ui, useEstado, conectarAlmacen, poner, tostada, cerrarTostada, irA, abrirCotizacion,
  nuevaCotizacion, cerrarModal, VISTAS,
} from './estado.js';
import { capacidadIA } from './ia.js';
import { estadoEscritorio, ponerIconoEscritorio } from './plataforma.js';
import { Panel } from './vistas/panel.js';
import { Cotizaciones } from './vistas/cotizaciones.js';
import { Asistente } from './vistas/asistente.js';
import { Proveedores } from './vistas/proveedores.js';
import { Ajustes } from './vistas/ajustes.js';

const NAV = [
  { id: 'panel', icono: 'panel', nombre: 'Panel' },
  { id: 'cotizaciones', icono: 'doc', nombre: 'Cotizaciones' },
  { id: 'proveedores', icono: 'tienda', nombre: 'Proveedores' },
  { id: 'ajustes', icono: 'ajustes', nombre: 'Ajustes' },
];

function NotaEstado() {
  const inf = almacen.info();
  const ia = ui.ia;
  const datos = inf.modo === 'nube'
    ? { clase: 'bien', titulo: 'Datos en la nube', texto: inf.soloLectura ? 'Solo lectura para tu cuenta.' : 'Se guardan solos y se comparten con quien tenga acceso.' }
    : inf.modo === 'local'
      ? { clase: 'aviso', titulo: 'Datos en este navegador', texto: 'No se comparten con otros equipos.' }
      : { clase: '', titulo: 'Conectando…', texto: 'Cargando tus cotizaciones.' };
  const inteligencia = ia.pendiente
    ? { clase: '', titulo: 'IA: conectando…', texto: 'Esperando a Claude.' }
    : !ia.disponible
      ? ia.propia
        ? { clase: 'aviso', titulo: 'IA sin conectar', texto: 'Conéctala con tu clave en Ajustes, o carga todo a mano.' }
        : { clase: 'aviso', titulo: 'IA no disponible', texto: 'Puedes cargar repuestos y precios a mano.' }
      : ia.propia
        ? { clase: ia.webSearch ? 'bien' : 'aviso', titulo: `IA: ${ia.proveedor}`, texto: `${ia.modelo} · ${ia.webSearch ? 'con búsqueda web' : 'sin búsqueda web'}${ia.imagenes ? '' : ' · sin fotos'}.` }
      : ia.webSearch
        ? { clase: 'bien', titulo: 'IA con búsqueda web', texto: ia.imagenes ? 'Analiza fotos y consulta catálogos.' : 'Consulta catálogos; sin lectura de fotos.' }
        : { clase: 'aviso', titulo: 'IA sin búsqueda web', texto: 'Los códigos quedan por verificar.' };
  return html`
    <div class="lateral-nota"><i class=${`punto ${inteligencia.clase}`}></i><div><strong>${inteligencia.titulo}</strong>${inteligencia.texto}</div></div>
    <div class="lateral-nota"><i class=${`punto ${datos.clase}`}></i><div><strong>${datos.titulo}</strong>${datos.texto}</div></div>`;
}

function Instalar() {
  const [e, setE] = useState({ estado: 'unavailable', desktop: null });
  useEffect(() => {
    let vivo = true;
    estadoEscritorio().then((r) => { if (vivo) setE(r); });
    return () => { vivo = false; };
  }, []);
  if (e.estado !== 'available') return null;
  const pedir = async () => {
    try {
      await e.desktop.install.request();
      setE(await estadoEscritorio());
    } catch (err) {
      if (!err || err.code !== 'declined') tostada('No se pudo instalar la app en este equipo.', 'mal');
    }
  };
  return html`<button class="nav-accion" onClick=${pedir}><${Icono} n="pc" t=${17} />Instalar como app</button>`;
}

function Lateral() {
  const lista = almacen.listaCotizaciones();
  const aj = almacen.ajustes();
  const ultima = lista.find((c) => !c.ejemplo) || lista[0];
  const actual = ui.vista === 'cotizacion' ? 'cotizaciones' : ui.vista;
  return html`<aside class="lateral" aria-label="Menú principal">
    <div class="marca">
      <div class="marca-sello"><${Icono} n="tuerca" t=${21} /></div>
      <div>
        <div class="marca-nombre">${aj.nombre || 'LAM GROUP IMPORT'}</div>
        <div class="marca-sub">Cotizador de repuestos</div>
      </div>
    </div>
    <nav class="nav">
      ${NAV.map((n) => html`<button class="nav-item" aria-current=${actual === n.id ? 'page' : null} onClick=${() => irA(n.id)}>
        <${Icono} n=${n.icono} />${n.nombre}
        ${n.id === 'cotizaciones' && lista.length ? html`<span class="cuenta">${lista.length}</span>` : null}
      </button>`)}
    </nav>
    <div class="nav">
      <div class="nav-titulo">Acciones rápidas</div>
      <button class="nav-accion pri" onClick=${nuevaCotizacion} disabled=${almacen.info().soloLectura}><${Icono} n="mas" t=${17} />Nueva cotización</button>
      ${ultima ? html`<button class="nav-accion" onClick=${() => abrirCotizacion(ultima.id)}><${Icono} n="flecha-der" t=${17} />Continuar la última</button>` : null}
      <button class="nav-accion" onClick=${() => irA('proveedores')}><${Icono} n="mundo" t=${17} />Fuentes en EE.UU.</button>
    </div>
    <div class="lateral-pie">
      <${Instalar} />
      <${NotaEstado} />
    </div>
  </aside>`;
}

function Barra() {
  const aj = almacen.ajustes();
  const buscar = (e) => {
    const v = e.target.value;
    poner({ busqueda: v });
    if (v && ui.vista !== 'cotizaciones') irA('cotizaciones');
  };
  return html`<header class="barra">
    <button class="btn icono barra-menu" onClick=${() => poner({ menu: !ui.menu })} aria-label="Abrir el menú"><${Icono} n="menu" /></button>
    <label class="buscador">
      <${Icono} n="buscar" t=${17} />
      <span class="sr">Buscar cotizaciones</span>
      <input type="search" placeholder="Buscar por cliente, unidad, VIN o código OEM" value=${ui.busqueda} onInput=${buscar} />
    </label>
    <div class="barra-fin">
      <claude-people></claude-people>
      <claude-comment></claude-comment>
      <claude-share></claude-share>
      <div class="usuario">
        <div class="avatar">${iniciales(aj.nombre)}</div>
        <div class="usuario-texto">
          <div class="usuario-nombre">${aj.nombre}</div>
          <div class="usuario-rol">Cotizaciones de repuestos</div>
        </div>
      </div>
    </div>
  </header>`;
}

function Tostadas() {
  if (!ui.tostadas.length) return null;
  return html`<div class="tostadas" role="status" aria-live="polite">
    ${ui.tostadas.map((t) => html`<div class=${`tostada ${t.tono}`} key=${t.id}>
      <span>${t.msg}</span>
      <button onClick=${() => cerrarTostada(t.id)} aria-label="Cerrar aviso"><${Icono} n="x" t=${15} /></button>
    </div>`)}
  </div>`;
}

function Confirmacion() {
  const m = ui.modal;
  if (!m || m.tipo !== 'confirmar') return null;
  const aceptar = () => {
    cerrarModal();
    try { m.accion(); } catch (e) { tostada(e.message || 'No se pudo completar la acción.', 'mal'); }
  };
  return html`<${Modal} titulo=${m.titulo} onCerrar=${cerrarModal}
    pie=${html`<button class="btn" onClick=${cerrarModal}>Cancelar</button>
      <button class=${`btn ${m.peligro ? 'peligro' : 'pri'}`} onClick=${aceptar}>${m.etiqueta}</button>`}>
    <p class="tenue">${m.texto}</p>
  <//>`;
}

function Vista() {
  const inf = almacen.info();
  if (!inf.listo) {
    return html`<div class="tarjeta vacio">
      <strong>Cargando tus cotizaciones…</strong>
      ${inf.lento ? 'Está tardando más de lo normal. Revisa tu conexión; la página sigue intentando.' : 'Un momento.'}
    </div>`;
  }
  switch (ui.vista) {
    case 'cotizaciones': return html`<${Cotizaciones} />`;
    case 'cotizacion': return ui.cot ? html`<${Asistente} />` : html`<${Cotizaciones} />`;
    case 'proveedores': return html`<${Proveedores} />`;
    case 'ajustes': return html`<${Ajustes} />`;
    default: return html`<${Panel} />`;
  }
}

function App() {
  useEstado();
  return html`<div class=${`app ${ui.menu ? 'menu-abierto' : ''}`} onClick=${(e) => { if (ui.menu && e.target === e.currentTarget) poner({ menu: false }); }}>
    <${Lateral} />
    <div class="principal">
      <${Barra} />
      <main class="contenido"><${Vista} /></main>
    </div>
    <${Confirmacion} />
    <${Tostadas} />
  </div>`;
}

// ------------------------------------------------------------------ arranque

function vistaInicial() {
  const h = (location.hash || '').slice(1);
  return VISTAS.includes(h) ? h : 'panel';
}

// Lo que la página recuerda cuando se publica una versión nueva mientras está abierta.
let previo = {};
function estadoVivo() {
  const cot = ui.cot;
  return {
    vista: ui.vista,
    paso: ui.paso,
    cotId: cot ? cot.id : null,
    busqueda: ui.busqueda,
    pendiente: cot && almacen.hayCambiosPendientes(cot.id) ? cot : null,
  };
}

let restaurada = false;
function restaurar() {
  if (restaurada || !almacen.info().listo) return;
  restaurada = true;
  const d = previo || {};
  if (d.busqueda) ui.busqueda = String(d.busqueda);
  if (d.vista === 'cotizacion' && d.cotId) {
    if (d.pendiente && d.pendiente.id === d.cotId && !almacen.info().soloLectura) almacen.guardarCotizacion(d.pendiente, { ya: true });
    if (almacen.cotizacion(d.cotId)) { abrirCotizacion(d.cotId, d.paso); return; }
  } else if (VISTAS.includes(d.vista) && d.vista !== 'cotizacion') {
    irA(d.vista);
    return;
  }
  const quiere = vistaInicial();
  if (quiere === 'cotizacion') {
    let id = null;
    try { id = sessionStorage.getItem('lam.abierta'); } catch { /* sin memoria de sesión */ }
    if (id && almacen.cotizacion(id)) abrirCotizacion(id);
    else irA('cotizaciones');
  } else {
    irA(quiere);
  }
}

async function detectarIA() {
  let cap = await capacidadIA(2500);
  poner({ ia: cap });
  if (cap.pendiente) {
    cap = await capacidadIA(90000);
    poner({ ia: cap.pendiente ? { ...cap, pendiente: false } : cap });
  }
}

function iniciar(datos) {
  previo = datos && typeof datos === 'object' ? datos : {};
  ui.vista = vistaInicial() === 'cotizacion' ? 'cotizaciones' : vistaInicial();
  conectarAlmacen();
  almacen.suscribir(restaurar);
  almacen.suscribirErrores((msg) => tostada(msg, 'mal'));
  almacen.iniciar();
  window.addEventListener('hashchange', () => {
    const h = (location.hash || '').slice(1);
    if (VISTAS.includes(h) && h !== ui.vista && (h !== 'cotizacion' || ui.cot)) irA(h);
  });
  render(html`<${App} />`, document.getElementById('app'));
  restaurar();
  detectarIA();
  ponerIconoEscritorio();
}

const hot = (typeof window !== 'undefined' && window.claude && window.claude.hot) || null;
try { if (hot && hot.snapshot) hot.snapshot(estadoVivo); } catch { /* sin continuidad entre versiones */ }
if (hot && typeof hot.ready === 'function') hot.ready(iniciar);
else iniciar((hot && hot.data) || {});
