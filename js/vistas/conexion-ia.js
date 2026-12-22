// Ajustes · conexión de IA con clave propia (solo fuera de Claude).

import { html, useState, Icono, Aviso, Pill, Externo } from '../ui.js';
import { poner, tostada } from '../estado.js';
import { PROVEEDORES, proveedorDe, leerConexion, guardarConexion, quitarConexion, conexionLista, listarModelos, capacidadPropia } from '../conexion.js';

const NUEVA = { proveedor: 'anthropic', clave: '', base: '', modelo: '', web: true, fotos: true, recordar: true, info: null };

export function ConexionIA() {
  const guardada = leerConexion();
  const [f, setF] = useState(() => ({ ...NUEVA, ...(guardada || {}) }));
  const [modelos, setModelos] = useState(() => (guardada && guardada.modelo ? [{ id: guardada.modelo, nombre: guardada.modelo, info: guardada.info || {} }] : []));
  const [estado, setEstado] = useState({ tipo: '', texto: '' });
  const [probando, setProbando] = useState(false);
  const [ver, setVer] = useState(false);
  const [aMano, setAMano] = useState(false);

  const p = proveedorDe(f.proveedor);
  const cambio = (parcial) => setF((x) => ({ ...x, ...parcial }));
  const lista = conexionLista(f);
  const activa = conexionLista(guardada);

  const cambiarProveedor = (id) => {
    setF((x) => ({ ...NUEVA, recordar: x.recordar, proveedor: id }));
    setModelos([]);
    setAMano(false);
    setEstado({ tipo: '', texto: '' });
  };

  const probar = async () => {
    setProbando(true);
    setEstado({ tipo: '', texto: '' });
    try {
      const r = await listarModelos(f);
      setModelos(r.lista);
      if (!r.lista.length) {
        setAMano(true);
        setEstado({ tipo: 'info', texto: 'El servicio respondió, pero no devolvió una lista de modelos. Escribe el nombre del modelo a mano.' });
      } else {
        const elegido = r.lista.find((m) => m.id === f.modelo) || r.lista.find((m) => m.id === r.sugerido) || null;
        setAMano(false);
        cambio({ modelo: elegido ? elegido.id : '', info: elegido ? elegido.info : null });
        const cuantos = `${r.lista.length} modelo${r.lista.length === 1 ? '' : 's'} disponible${r.lista.length === 1 ? '' : 's'}`;
        setEstado({ tipo: 'bien', texto: r.claveComprobada ? `La clave funciona: ${cuantos}. Elige uno y guarda.` : `El servicio respondió: ${cuantos}. Elige uno y guarda; la clave se comprueba en la primera consulta.` });
      }
    } catch (e) {
      setEstado({ tipo: 'mal', texto: (e && (e.mensaje || e.message)) || 'No se pudo probar la clave.' });
    } finally {
      setProbando(false);
    }
  };

  const elegirModelo = (id) => {
    if (id === '__mano') { setAMano(true); cambio({ modelo: '', info: null }); return; }
    const m = modelos.find((x) => x.id === id);
    cambio({ modelo: id, info: m ? m.info : null });
  };

  const guardar = () => {
    const c = { ...f, clave: f.clave.trim(), base: (f.base || '').trim(), modelo: f.modelo.trim() };
    if (!guardarConexion(c)) { tostada('Este navegador no permite guardar la conexión.', 'mal'); return; }
    poner({ ia: capacidadPropia() });
    setEstado({ tipo: 'bien', texto: 'Conexión guardada. Ya puedes usar la investigación con IA en los pasos 4 y 5.' });
    tostada(`IA conectada: ${p.corto} · ${c.modelo}.`);
  };

  const quitar = () => {
    quitarConexion();
    poner({ ia: capacidadPropia() });
    setF({ ...NUEVA, proveedor: f.proveedor });
    setModelos([]);
    setAMano(false);
    setEstado({ tipo: 'info', texto: 'Se quitó la conexión y la clave de este navegador.' });
  };

  return html`<section class="tarjeta pila">
    <div class="fila-flex" style="justify-content:space-between">
      <div style="min-width:0">
        <h2 class="tarjeta-titulo">Inteligencia artificial</h2>
        <p class="tarjeta-sub">Conecta la IA que prefieras con tu propia clave de API. Con ella funcionan la identificación de repuestos (paso 4) y la búsqueda de ofertas (paso 5).</p>
      </div>
      ${activa
        ? html`<${Pill} tono="bien">Conectada · ${proveedorDe(guardada.proveedor).corto}<//>`
        : html`<${Pill} tono="aviso">Sin conectar<//>`}
    </div>

    <div class="rejilla-2">
      <label class="campo"><span>Proveedor</span>
        <select value=${f.proveedor} onChange=${(e) => cambiarProveedor(e.target.value)}>
          ${PROVEEDORES.map((x) => html`<option key=${x.id} value=${x.id}>${x.nombre}</option>`)}
        </select>
        <small>${p.web ? `Incluye búsqueda web para confirmar códigos y precios.${p.notaWeb ? ` ${p.notaWeb}` : ''}` : 'Sin búsqueda web: los códigos y precios quedan por verificar a mano.'}</small>
      </label>
      <label class="campo"><span>Clave de API</span>
        <div class="con-boton">
          <input type=${ver ? 'text' : 'password'} value=${f.clave} autocomplete="off" spellcheck="false" placeholder="Pega aquí tu clave"
            onInput=${(e) => cambio({ clave: e.target.value })} />
          <button class="btn icono" type="button" title=${ver ? 'Ocultar la clave' : 'Mostrar la clave'} aria-label=${ver ? 'Ocultar la clave' : 'Mostrar la clave'} onClick=${() => setVer(!ver)}><${Icono} n="ojo" t=${15} /></button>
        </div>
        <small>${p.claves ? html`<${Externo} href=${p.claves} clase="enlace-btn">Crear u obtener una clave en ${p.corto}<//>` : 'La clave que te dio el servicio. Si tu servidor no pide clave, escribe cualquier texto.'}</small>
      </label>
      ${p.propio ? html`<label class="campo" style="grid-column:1 / -1"><span>Dirección del servicio</span>
        <input value=${f.base} spellcheck="false" placeholder="https://mi-servicio.com/v1" onInput=${(e) => cambio({ base: e.target.value })} />
        <small>La dirección base del servicio, sin «/chat/completions» al final. Debe aceptar llamadas desde el navegador.</small>
      </label>` : null}
    </div>

    <div class="fila-flex">
      <button class="btn" disabled=${probando || !f.clave.trim() || (p.propio && !(f.base || '').trim())} onClick=${probar}>
        <${Icono} n=${probando ? 'reloj' : 'enlace'} t=${15} />${probando ? 'Probando…' : 'Probar la clave y ver modelos'}
      </button>
      <span class="tenue" style="font-size:12px">Probar no gasta saldo: solo pide la lista de modelos.</span>
    </div>

    ${estado.texto ? html`<${Aviso} tono=${estado.tipo} icono=${estado.tipo === 'bien' ? 'check' : estado.tipo === 'mal' ? 'alerta' : 'info'}>${estado.texto}<//>` : null}

    <div class="rejilla-2">
      <label class="campo"><span>Modelo</span>
        ${modelos.length && !aMano
          ? html`<select value=${f.modelo} onChange=${(e) => elegirModelo(e.target.value)}>
              <option value="">Elige un modelo…</option>
              ${modelos.map((m) => html`<option key=${m.id} value=${m.id}>${m.nombre}</option>`)}
              <option value="__mano">Otro: escribir el nombre…</option>
            </select>`
          : html`<input value=${f.modelo} spellcheck="false" placeholder=${modelos.length ? 'Nombre exacto del modelo' : 'Prueba la clave para ver la lista'} onInput=${(e) => cambio({ modelo: e.target.value, info: null })} />`}
        <small>Los modelos más capaces identifican mejor las piezas y cuestan más por consulta.</small>
      </label>
      <div class="campo"><span>Opciones</span>
        ${p.web ? html`<label class="casilla"><input type="checkbox" checked=${f.web !== false} onChange=${(e) => cambio({ web: e.target.checked })} />Buscar en la web (catálogos y ofertas)</label>` : null}
        <label class="casilla"><input type="checkbox" checked=${f.fotos !== false} onChange=${(e) => cambio({ fotos: e.target.checked })} />Enviar las fotos a la IA</label>
        <label class="casilla"><input type="checkbox" checked=${f.recordar !== false} onChange=${(e) => cambio({ recordar: e.target.checked })} />Recordar la clave en este navegador</label>
      </div>
    </div>

    <div class="fila-flex">
      <button class="btn pri" disabled=${!lista} onClick=${guardar}><${Icono} n="check" t=${15} />Guardar conexión</button>
      ${activa ? html`<button class="btn peligro" onClick=${quitar}><${Icono} n="basura" t=${15} />Quitar conexión</button>` : null}
    </div>

    <${Aviso} tono="info" icono="escudo">
      <strong>Dónde queda tu clave.</strong> Solo en este navegador${f.recordar === false ? ', hasta que cierres la pestaña' : ''}. No está en el sitio ni pasa por otro servidor: va directo de tu equipo a ${p.propio ? 'tu servicio de IA' : p.corto}. Cada persona o equipo conecta la suya.
      <ul>
        <li>Cada consulta se cobra en tu cuenta de ${p.propio ? 'ese servicio' : p.corto}, según sus precios. Conviene ponerle un tope de gasto a la clave.</li>
        <li>A la IA se le envían la descripción del daño, los datos de la unidad (tipo, marca, modelo, versión, año y VIN) y, si lo dejas activado, las fotos. No se envían los datos del cliente ni tus márgenes.</li>
        <li>No uses esta opción en un equipo compartido: quien use este navegador podría ver la clave.</li>
      </ul>
    <//>
  </section>`;
}
