// Asistente de cotización: encabezado, los 7 pasos y los tres primeros (unidad, VIN, fotos).

import { html, useState, useRef, Icono, Pictograma, Pill, Aviso, Externo, Imagen, tituloUnidad } from '../ui.js';
import * as almacen from '../almacen.js';
import { ui, useEstado, irA, irPaso, actualizarCot, duplicarCotizacion, tostada, progreso } from '../estado.js';
import { idCorto } from '../plataforma.js';
import { analizarVin, normalizarVin } from '../vin.js';
import { TIPOS_UNIDAD, MARCAS, enlacesUnidad } from '../fuentes.js';
import { borrarCotizacion } from './cotizaciones.js';
import { Paso4 } from './paso4.js';
import { Paso5 } from './paso5.js';
import { Paso6 } from './paso6.js';
import { Paso7 } from './paso7.js';

export const CATEGORIAS_FOTO = [
  { id: 'exterior', nombre: 'Exterior' },
  { id: 'interior', nombre: 'Interior' },
  { id: 'mecanico', nombre: 'Mecánico' },
  { id: 'estructural', nombre: 'Estructural' },
];
const MAX_FOTOS = 30;

function PiePaso({ siguiente = 'Siguiente', bloqueo = '', cerrado = false }) {
  const n = ui.paso;
  return html`<div class="pie-paso">
    ${n > 1 ? html`<button class="btn" onClick=${() => irPaso(n - 1)}><${Icono} n="flecha-izq" t=${16} />Anterior</button>` : null}
    ${bloqueo ? html`<span class="tenue" style="font-size:12px">${bloqueo}</span>` : null}
    ${n < 7 ? html`<button class="btn pri empuja" disabled=${cerrado} onClick=${() => irPaso(n + 1)}>${siguiente}<${Icono} n="flecha-der" t=${16} /></button>` : null}
  </div>`;
}

// ------------------------------------------------------------------ paso 1

function Paso1({ cot, bloqueado }) {
  const u = cot.unidad;
  const poner = (campo, valor) => actualizarCot((c) => { c.unidad[campo] = valor; });
  const ponerCliente = (campo, valor) => actualizarCot((c) => { c.cliente[campo] = valor; });
  const anioActual = new Date().getFullYear() + 1;
  const anioRaro = u.anio && (Number(u.anio) < 1950 || Number(u.anio) > anioActual);
  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 1</span><h2>Registro de la unidad</h2></div>
      <div>
        <div class="etiqueta" style="margin-bottom:8px">Tipo de unidad</div>
        <div class="tipos" role="group" aria-label="Tipo de unidad">
          ${TIPOS_UNIDAD.map((t) => html`<button class="tipo" aria-pressed=${u.tipo === t.id ? 'true' : 'false'} disabled=${bloqueado}
            onClick=${() => poner('tipo', t.id)}>
            <${Pictograma} tipo=${t.id} />
            ${t.nombre}
          </button>`)}
        </div>
      </div>
      <div class="rejilla-2">
        <label class="campo"><span>Marca</span>
          <input list="lista-marcas" value=${u.marca} placeholder="Toyota" disabled=${bloqueado} onInput=${(e) => poner('marca', e.target.value)} />
          <datalist id="lista-marcas">${(MARCAS[u.tipo] || []).map((m) => html`<option value=${m}></option>`)}</datalist>
        </label>
        <label class="campo"><span>Modelo</span>
          <input value=${u.modelo} placeholder="Corolla" disabled=${bloqueado} onInput=${(e) => poner('modelo', e.target.value)} />
        </label>
        <label class="campo"><span>Versión</span>
          <input value=${u.version} placeholder="LE 1.8 L sedán" disabled=${bloqueado} onInput=${(e) => poner('version', e.target.value)} />
          <small>Nivel de equipamiento, motor o carrocería. Ayuda a elegir el repuesto exacto.</small>
        </label>
        <label class="campo"><span>Año de fabricación</span>
          <input inputmode="numeric" maxlength="4" value=${u.anio} placeholder="2019" disabled=${bloqueado}
            onInput=${(e) => poner('anio', e.target.value.replace(/\D/g, '').slice(0, 4))} />
          ${anioRaro ? html`<small style="color:var(--mal)">Revisa el año: debe estar entre 1950 y ${anioActual}.</small>` : null}
        </label>
      </div>
    </section>
    <section class="tarjeta pila">
      <div>
        <h3 class="tarjeta-titulo">Cliente</h3>
        <p class="tarjeta-sub">Aparece en las cotizaciones comerciales. Puedes completarlo después.</p>
      </div>
      <div class="rejilla-2">
        <label class="campo"><span>Nombre o empresa</span>
          <input value=${cot.cliente.nombre} placeholder="Nombre del cliente" disabled=${bloqueado} onInput=${(e) => ponerCliente('nombre', e.target.value)} />
        </label>
        <label class="campo"><span>Contacto</span>
          <input value=${cot.cliente.contacto} placeholder="Teléfono o correo" disabled=${bloqueado} onInput=${(e) => ponerCliente('contacto', e.target.value)} />
        </label>
      </div>
    </section>
    <${PiePaso} siguiente="Continuar con el VIN" />
  </div>`;
}

// ------------------------------------------------------------------ paso 2

const GRUPOS_VIN = [
  { clave: 'wmi', rotulo: 'Fabricante', clase: 'g1', desde: 0, hasta: 3 },
  { clave: 'vds', rotulo: 'Modelo y motor', clase: 'g2', desde: 3, hasta: 8 },
  { clave: 'verificador', rotulo: 'Control', clase: 'g3', desde: 8, hasta: 9 },
  { clave: 'anio', rotulo: 'Año', clase: 'g4', desde: 9, hasta: 10 },
  { clave: 'planta', rotulo: 'Planta', clase: '', desde: 10, hasta: 11 },
  { clave: 'serie', rotulo: 'Número de serie', clase: '', desde: 11, hasta: 17 },
];

function Placa({ vin }) {
  return html`<div class="placa" aria-label=${vin ? `VIN ${vin}` : 'VIN sin escribir'}>
    ${GRUPOS_VIN.map((g) => html`<div class=${`placa-grupo ${g.clase}`}>
      <div class="placa-celdas">
        ${Array.from({ length: g.hasta - g.desde }, (_, i) => {
          const c = vin[g.desde + i];
          return html`<div class=${`placa-celda ${c ? '' : 'vacia'}`}>${c || '·'}</div>`;
        })}
      </div>
      <div class="placa-rotulo">${g.rotulo}</div>
    </div>`)}
  </div>`;
}

function compacto(a) {
  return {
    valido: a.valido, esVin17: a.esVin17, fabricante: a.fabricante, pais: a.pais, region: a.region,
    anio: a.anio, anios: a.anios, digitoOk: a.digitoOk, planta: a.planta, serie: a.serie,
  };
}

function Paso2({ cot, bloqueado }) {
  const u = cot.unidad;
  const valor = (cot.vin && cot.vin.valor) || '';
  const a = analizarVin(valor, u);
  const esSerie = u.tipo === 'maquinaria';
  const cambiar = (texto) => {
    const v = normalizarVin(texto).slice(0, esSerie || u.tipo === 'moto' ? 20 : 17);
    actualizarCot((c) => { c.vin = { valor: v, decod: v ? compacto(analizarVin(v, c.unidad)) : null }; });
  };
  const enlaces = enlacesUnidad(u, a.esVin17 && !a.errores.length ? a.vin : '');
  const usarAnio = a.anio && String(a.anio) !== String(u.anio || '');
  const usarMarca = a.fabricante && !u.marca;
  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 2</span><h2>${esSerie ? 'Número de serie o PIN' : 'Registro del VIN'}</h2></div>
      <label class="campo">
        <span>${esSerie ? 'Número de serie / PIN de la máquina' : 'VIN de 17 caracteres'}</span>
        <input class="vin-entrada" value=${valor} maxlength=${esSerie || u.tipo === 'moto' ? 24 : 20} autocomplete="off" spellcheck="false"
          autocapitalize="characters" placeholder=${esSerie ? 'CAT0320DXXXXX0000' : '5YFBURHE5KP000000'} disabled=${bloqueado}
          onInput=${(e) => cambiar(e.target.value)} />
        <small>${esSerie ? 'Está en la placa de identificación de la máquina.' : 'Está en la base del parabrisas del lado del conductor, en el marco de la puerta y en los documentos de la unidad.'} ${valor ? `${valor.length} caracter${valor.length === 1 ? '' : 'es'}.` : ''}</small>
      </label>
      ${a.esVin17 || !valor || (!esSerie && u.tipo !== 'moto') ? html`<${Placa} vin=${valor} />` : null}
      ${a.errores.map((e) => html`<${Aviso} tono="mal">${e}<//>`)}
      ${a.avisos.map((e) => html`<${Aviso}>${e}<//>`)}
      ${valor && a.valido && !a.errores.length && !a.avisos.length ? html`<${Aviso} tono="bien" icono="check">${a.esVin17 ? 'El VIN tiene el formato correcto y su dígito verificador coincide.' : 'Número de serie registrado.'}<//>` : null}
    </section>

    ${a.esVin17 ? html`<section class="tarjeta pila">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Lo que dice el VIN</h3>
        <span class="tarjeta-sub empuja">Lectura local, sin conexión</span>
      </div>
      <dl class="datos" style="margin:0">
        <div class="dato"><dt>Fabricante (WMI ${a.segmentos.wmi})</dt><dd>${a.fabricante || 'No está en la tabla local'}</dd></div>
        <div class="dato"><dt>País de ensamble</dt><dd>${a.pais || a.region || 'Sin dato'}</dd></div>
        <div class="dato"><dt>Año modelo</dt><dd>${a.anio ? `${a.anio}${a.anios.length > 1 ? ` (o ${a.anios.filter((x) => x !== a.anio).join(', ')})` : ''}` : 'No codificado'}</dd></div>
        <div class="dato"><dt>Dígito verificador</dt><dd>${a.digitoOk === null ? 'No se pudo calcular' : a.digitoOk ? 'Coincide' : `No coincide (se esperaba ${a.digitoEsperado})`}</dd></div>
        <div class="dato"><dt>Planta (posición 11)</dt><dd class="mono">${a.planta}</dd></div>
        <div class="dato"><dt>Número de serie</dt><dd class="mono">${a.serie}</dd></div>
      </dl>
      ${(usarAnio || usarMarca) && !bloqueado ? html`<div class="fila-flex">
        ${usarAnio ? html`<button class="btn chico suave" onClick=${() => actualizarCot((c) => { c.unidad.anio = String(a.anio); })}>Usar ${a.anio} como año de la unidad</button>` : null}
        ${usarMarca ? html`<button class="btn chico suave" onClick=${() => actualizarCot((c) => { c.unidad.marca = a.fabricante.split(/[ (/]/)[0]; })}>Usar ${a.fabricante.split(/[ (/]/)[0]} como marca</button>` : null}
      </div>` : null}
      <p class="tenue" style="font-size:12px">El VIN confirma fabricante, año y planta. La versión, el motor y el equipamiento de fábrica se confirman en el decodificador oficial y en el catálogo de la marca.</p>
    </section>` : null}

    <section class="tarjeta pila">
      <div>
        <h3 class="tarjeta-titulo">Verificar características originales</h3>
        <p class="tarjeta-sub">Se abren en una pestaña nueva. Las que llevan una marca de verificación se probaron en diciembre de 2026.</p>
      </div>
      <div class="enlaces-rapidos">
        ${enlaces.map((e) => html`<${Externo} clase="enlace-chip" href=${e.url}><${Icono} n="externo" t=${13} />${e.nombre}${e.verificado ? html` <${Icono} n="check" t=${13} />` : null}<//>`)}
        ${!enlaces.length ? html`<span class="tenue">Registra la marca en el paso 1 para ver los catálogos que le corresponden.</span>` : null}
      </div>
    </section>
    <${PiePaso} siguiente="Continuar con las fotos" />
  </div>`;
}

// ------------------------------------------------------------------ paso 3

function Paso3({ cot, bloqueado }) {
  const [sobre, setSobre] = useState(false);
  const [subiendo, setSubiendo] = useState(null);
  const [cat, setCat] = useState('exterior');
  const entrada = useRef(null);
  const fotos = cot.fotos || [];
  const inf = almacen.info();

  const agregar = async (archivos) => {
    const lista = [...archivos].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name || ''));
    if (!lista.length) { tostada('Elige archivos de imagen (JPG, PNG o WebP).', 'mal'); return; }
    const cupo = MAX_FOTOS - ((ui.cot && ui.cot.fotos) || []).length;
    if (cupo <= 0) { tostada(`Una cotización admite hasta ${MAX_FOTOS} fotos.`, 'mal'); return; }
    const aSubir = lista.slice(0, cupo);
    if (lista.length > cupo) tostada(`Solo se agregaron ${cupo} fotos: el máximo es ${MAX_FOTOS}.`);
    const idCot = cot.id;
    for (let i = 0; i < aSubir.length; i++) {
      setSubiendo({ hechas: i, total: aSubir.length });
      try {
        const { blob, w, h } = await almacen.prepararFoto(aSubir[i]);
        const ref = await almacen.subirImagen(blob);
        if (!ui.cot || ui.cot.id !== idCot) { almacen.eliminarImagen(ref); break; }
        actualizarCot((c) => { c.fotos.push({ id: idCorto('ft'), ...ref, cat, nota: '', w, h }); });
      } catch (e) {
        tostada(e.message || 'No se pudo agregar una foto.', 'mal');
      }
    }
    setSubiendo(null);
  };

  const quitar = (foto) => {
    actualizarCot((c) => { c.fotos = c.fotos.filter((f) => f.id !== foto.id); });
    almacen.eliminarImagen(foto);
  };
  const cambiar = (id, campo, valor) => actualizarCot((c) => {
    const f = c.fotos.find((x) => x.id === id);
    if (f) f[campo] = valor;
  });

  const soltar = (e) => {
    e.preventDefault();
    setSobre(false);
    if (!bloqueado && e.dataTransfer && e.dataTransfer.files) agregar(e.dataTransfer.files);
  };

  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 3</span><h2>Fotografías de la unidad</h2></div>
      <p class="tarjeta-sub">Sube varias fotos donde se vean los daños exteriores, interiores, mecánicos y estructurales. Cuanto más cerca y nítidas, mejor identifica la IA cada pieza.</p>
      <div class="fila-flex">
        <span class="etiqueta">Las próximas fotos son de:</span>
        <div class="segmento" role="group" aria-label="Categoría de las fotos">
          ${CATEGORIAS_FOTO.map((c) => html`<button aria-pressed=${cat === c.id ? 'true' : 'false'} onClick=${() => setCat(c.id)}>${c.nombre}</button>`)}
        </div>
      </div>
      <div class=${`zona ${sobre ? 'sobre' : ''}`}
        onDragOver=${(e) => { e.preventDefault(); setSobre(true); }} onDragLeave=${() => setSobre(false)} onDrop=${soltar}>
        <${Icono} n="subir" t=${28} />
        <strong>${subiendo ? `Subiendo foto ${subiendo.hechas + 1} de ${subiendo.total}…` : 'Arrastra las fotos aquí'}</strong>
        <span class="tenue">JPG, PNG o WebP. Se reducen solas para que carguen rápido. Hasta ${MAX_FOTOS} fotos.</span>
        <input ref=${entrada} type="file" accept="image/*" multiple hidden onChange=${(e) => { agregar(e.target.files); e.target.value = ''; }} />
        <button class="btn pri" disabled=${bloqueado || !!subiendo} onClick=${() => entrada.current && entrada.current.click()}><${Icono} n="camara" t=${17} />Elegir fotos</button>
      </div>
      ${inf.modo === 'nube' && !inf.puedeSubir ? html`<${Aviso} tono="info" icono="info">Tu acceso no permite subir archivos al cotizador: las fotos que agregues se guardan solo en este navegador.<//>` : null}
    </section>

    ${fotos.length ? html`<section class="tarjeta pila">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">${fotos.length} foto${fotos.length === 1 ? '' : 's'}</h3>
        <span class="tarjeta-sub empuja">El número de cada foto es el que usa la IA para citarla.</span>
      </div>
      <div class="fotos">
        ${fotos.map((f, i) => html`<div class="foto" key=${f.id}>
          <div class="foto-img">
            <${Imagen} refImg=${f} alt=${`Foto ${i + 1}`} tipo=${cot.unidad.tipo} />
            <span class="foto-n">${i + 1}</span>
            ${!bloqueado ? html`<button class="btn icono foto-quitar" aria-label=${`Quitar la foto ${i + 1}`} onClick=${() => quitar(f)}><${Icono} n="basura" t=${15} /></button>` : null}
          </div>
          <div class="foto-pie">
            <select class="entrada chica" value=${f.cat} disabled=${bloqueado} aria-label=${`Categoría de la foto ${i + 1}`} onChange=${(e) => cambiar(f.id, 'cat', e.target.value)}>
              ${CATEGORIAS_FOTO.map((c) => html`<option value=${c.id}>${c.nombre}</option>`)}
            </select>
            <input class="entrada chica" value=${f.nota || ''} disabled=${bloqueado} placeholder="Nota: qué se ve en la foto" aria-label=${`Nota de la foto ${i + 1}`}
              onInput=${(e) => cambiar(f.id, 'nota', e.target.value)} />
          </div>
        </div>`)}
      </div>
    </section>` : null}

    <section class="tarjeta pila">
      <label class="campo">
        <span>Descripción del daño</span>
        <textarea value=${cot.descripcionDanos} disabled=${bloqueado}
          placeholder="Ejemplo: choque frontal derecho a baja velocidad. No enciende el faro derecho, el capó no cierra y pierde refrigerante."
          onInput=${(e) => actualizarCot((c) => { c.descripcionDanos = e.target.value; })}></textarea>
        <small>Cuenta lo que las fotos no muestran: ruidos, fugas, testigos encendidos, piezas que faltan. Sin fotos, la identificación se hace solo con este texto.</small>
      </label>
    </section>
    <${PiePaso} siguiente="Identificar repuestos" />
  </div>`;
}

// ------------------------------------------------------------------ marco

export function Asistente() {
  useEstado();
  const cot = ui.cot;
  if (!cot) return null;
  const pasos = progreso(cot);
  const inf = almacen.info();
  const bloqueado = inf.soloLectura;
  const pendiente = almacen.hayCambiosPendientes(cot.id);
  const cuerpo = (() => {
    switch (ui.paso) {
      case 2: return html`<${Paso2} cot=${cot} bloqueado=${bloqueado} />`;
      case 3: return html`<${Paso3} cot=${cot} bloqueado=${bloqueado} />`;
      case 4: return html`<${Paso4} cot=${cot} bloqueado=${bloqueado} Pie=${PiePaso} />`;
      case 5: return html`<${Paso5} cot=${cot} bloqueado=${bloqueado} Pie=${PiePaso} />`;
      case 6: return html`<${Paso6} cot=${cot} bloqueado=${bloqueado} Pie=${PiePaso} />`;
      case 7: return html`<${Paso7} cot=${cot} bloqueado=${bloqueado} Pie=${PiePaso} />`;
      default: return html`<${Paso1} cot=${cot} bloqueado=${bloqueado} />`;
    }
  })();

  return html`<div class="pila">
    <div class="encabezado" style="margin-bottom:0">
      <div style="min-width:0">
        <div class="migas"><button onClick=${() => irA('cotizaciones')}>Cotizaciones</button><span>/</span><span class="mono">${cot.numero}</span></div>
        <h1>${tituloUnidad(cot)}</h1>
        <p>${(cot.cliente && cot.cliente.nombre) || 'Sin cliente asignado'}${cot.vin && cot.vin.valor ? html` · <span class="mono">${cot.vin.valor}</span>` : null}</p>
      </div>
      <div class="encabezado-fin">
        ${cot.ejemplo ? html`<${Pill} tono="info" sinPunto>Ejemplo de muestra<//>` : null}
        ${bloqueado ? html`<${Pill} tono="aviso">Solo lectura<//>` : html`<${Pill} tono=${pendiente ? 'aviso' : 'bien'}>${pendiente ? 'Guardando…' : 'Guardado'}<//>`}
        <button class="btn" disabled=${bloqueado} onClick=${() => duplicarCotizacion(cot.id)}><${Icono} n="copiar" t=${16} />Duplicar</button>
        <button class="btn peligro" disabled=${bloqueado} onClick=${() => borrarCotizacion(cot)}><${Icono} n="basura" t=${16} />Eliminar</button>
      </div>
    </div>

    ${cot.ejemplo ? html`<${Aviso} tono="info" icono="info">Esta cotización es un ejemplo de muestra con datos reales de catálogo leídos en diciembre de 2026. Los precios cambian: úsala para conocer el sistema, no para vender. Puedes duplicarla o eliminarla.<//>` : null}

    <nav class="pasos" aria-label="Pasos de la cotización">
      ${pasos.map((p) => html`<button class=${`paso ${p.hecho ? 'hecho' : ''}`} aria-current=${ui.paso === p.n ? 'step' : null} onClick=${() => irPaso(p.n)}>
        <span class="paso-n">${p.hecho && ui.paso !== p.n ? html`<${Icono} n="check" t=${14} />` : p.n}</span>
        <span style="min-width:0">
          <span class="paso-t" style="display:block">${p.titulo}</span>
          <span class="paso-s" style="display:block">${p.nota}</span>
        </span>
      </button>`)}
    </nav>

    ${cuerpo}
  </div>`;
}
