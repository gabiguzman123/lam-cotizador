// Paso 7 — Los documentos de la cotización: comercial (para el cliente) e interna (costos y proveedores).
// Solo se generan con la selección confirmada y el porcentaje de ganancia escrito.

import { html, useState, useEffect, Icono, Pill, Aviso, Externo, Numero, useUrlImagen } from '../ui.js';
import * as almacen from '../almacen.js';
import { actualizarCot, tostada, irPaso } from '../estado.js';
import { descargar } from '../plataforma.js';
import { dinero, seleccion, margenDefinido } from '../calculo.js';
import { DOCUMENTOS, definirDocumento, textoCelda, generarPDF, generarXLSX, prepararExportacion } from '../exportar.js';
import { Cerrado } from './paso6.js';

// Archivos ya generados, por si la descarga necesita un segundo clic.
const listos = new Map();

function Papel({ def }) {
  const e = def.empresa;
  const logo = useUrlImagen(e.logo);
  const contacto = [
    [e.direccion, e.ciudad].filter(Boolean).join(', '),
    [e.telefono, e.email].filter(Boolean).join(' · '),
    [e.web, e.nit ? `NIT ${e.nit}` : ''].filter(Boolean).join(' · '),
  ].filter(Boolean);
  const alin = (c) => (c.alin === 'der' ? 'der' : c.alin === 'centro' ? 'centro' : '');
  return html`<div class="papel-marco">
    <div class="papel">
      <div class="papel-membrete">
        ${logo ? html`<img src=${logo} alt="" />` : null}
        <div>
          <div class="nombre">${e.nombre || 'LAM GROUP IMPORT'}</div>
          ${e.lema ? html`<div class="lema">${e.lema}</div>` : null}
        </div>
        <div class="contacto">${contacto.map((l) => html`<div>${l}</div>`)}</div>
      </div>
      ${def.ejemplo ? html`<div class="papel-ejemplo">EJEMPLO DE MUESTRA: precios referenciales leídos en diciembre de 2026. No válido como oferta.</div>` : null}
      <div class="papel-cuerpo">
        <div class="papel-titulo">
          <div>
            <h3>${def.nombre}</h3>
            <div>${def.detalle} · N.º <span class="mono">${def.numero}</span></div>
          </div>
          <span class=${`sello ${def.interna ? '' : 'cliente'}`}>${def.sello}</span>
        </div>
        <div class="papel-datos">
          ${def.datos.map((d) => html`<div><span>${d.rotulo}</span><strong class=${d.mono ? 'mono' : ''}>${d.valor}</strong></div>`)}
        </div>
        <table>
          <thead><tr>${def.columnas.map((c) => html`<th class=${alin(c)}>${c.titulo}</th>`)}</tr></thead>
          <tbody>
            ${def.filas.map((f) => html`<tr>
              ${def.columnas.map((c) => {
                if (c.clave === 'enlace') return html`<td class="centro">${f.url ? html`<${Externo} href=${f.url}>Abrir<//>` : '—'}</td>`;
                if (c.clave === 'repuesto') return html`<td><strong>${f.repuesto}</strong>${f.repuestoEn && f.repuestoEn !== f.repuesto ? html`<div style="color:#5a6884">${f.repuestoEn}</div>` : null}</td>`;
                return html`<td class=${`${alin(c)} ${c.mono ? 'mono' : ''}`}>${textoCelda(f, c, def.moneda)}</td>`;
              })}
            </tr>`)}
            ${!def.filas.length ? html`<tr><td colspan=${def.columnas.length} class="centro" style="color:#5a6884;padding:18px">Sin repuestos en esta cotización.</td></tr>` : null}
          </tbody>
        </table>
        <div class="papel-totales">
          ${def.totales.map((t) => html`<div class=${t.fuerte ? 'total' : ''} style=${t.medio ? 'font-weight:700' : ''}><span>${t.rotulo}</span><span>${dinero(t.valor, def.moneda)}</span></div>`)}
        </div>
        ${def.notas.length ? html`<div class="papel-notas"><h4>Condiciones y notas</h4><ul>${def.notas.map((n) => html`<li>${n}</li>`)}</ul></div>` : null}
        ${def.ocultos.length ? html`<div class="papel-notas"><h4>Posibles daños ocultos sujetos a inspección física</h4><ul>${def.ocultos.map((o) => html`<li>${[o.zona, o.sospecha].filter(Boolean).join(': ')}</li>`)}</ul></div>` : null}
      </div>
    </div>
  </div>`;
}

export function Paso7({ cot, bloqueado, Pie }) {
  const [actual, setActual] = useState('comercial');
  const [ocupado, setOcupado] = useState('');
  const [, refrescar] = useState(0);
  const aj = almacen.ajustes();

  // Las bibliotecas se cargan al entrar para que la descarga responda al primer clic.
  useEffect(() => {
    prepararExportacion('pdf').catch(() => {});
    prepararExportacion('xlsx').catch(() => {});
  }, []);

  const s = seleccion(cot);
  if (!s.confirmada) {
    return html`<div class="pila">
      <${Cerrado} n=${7} titulo="Documentos de la cotización" s=${s} />
      <${Pie} />
    </div>`;
  }
  if (!margenDefinido(cot)) {
    return html`<div class="pila">
      <section class="tarjeta cerrado">
        <div class="cerrado-icono"><${Icono} n="porcentaje" t=${26} /></div>
        <div class="titulo-paso" style="justify-content:center"><span>PASO 7</span><h2>Documentos de la cotización</h2></div>
        <p><strong>Falta el porcentaje de ganancia.</strong></p>
        <p class="tarjeta-sub" style="max-width:520px">Tu selección ya está confirmada. Escribe a mano el porcentaje de ganancia en el paso 6 y aquí aparecerán los documentos.</p>
        <button class="btn pri" onClick=${() => irPaso(6)}><${Icono} n="flecha-izq" t=${16} />Ir a escribir la ganancia</button>
      </section>
      <${Pie} />
    </div>`;
  }

  const def = definirDocumento(cot, actual, aj);
  const fotosDoc = (cot.fotos || []).length + (cot.repuestos || []).filter((r) => r.imagen).length;

  const entregar = async (clave) => {
    const a = listos.get(clave);
    if (!a) return;
    try {
      const r = await descargar(a.nombre, a.blob);
      if (r === 'guardado') { tostada(`Se guardó ${a.nombre}.`); listos.delete(clave); }
    } catch (e) {
      tostada(`${e.message} El archivo quedó listo: usa el botón «Guardar ${a.nombre}».`, 'mal');
    }
    refrescar((x) => x + 1);
  };

  const generar = async (docId, formato) => {
    const clave = `${cot.id}|${docId}|${formato}`;
    setOcupado(clave);
    try {
      const d = definirDocumento(cot, docId, aj);
      const blob = formato === 'pdf' ? await generarPDF(d) : await generarXLSX(d);
      listos.set(clave, { blob, nombre: `${d.archivo}.${formato}` });
      await entregar(clave);
    } catch (e) {
      tostada(e.message || 'No se pudo generar el archivo.', 'mal');
    } finally {
      setOcupado('');
    }
  };

  const pendientes = [...listos.entries()].filter(([k]) => k.startsWith(`${cot.id}|`));

  return html`<div class="pila">
    <section class="tarjeta pila">
      <div class="titulo-paso"><span>PASO 7</span><h2>Documentos generados</h2></div>
      <p class="tarjeta-sub">Dos documentos con el membrete de ${aj.nombre}, solo con las opciones que elegiste y confirmaste. El comercial muestra el precio final al cliente; el interno muestra costos reales, proveedor, enlace de compra y ganancia.</p>
      <div class="docs">
        ${DOCUMENTOS.map((d) => {
          const dd = definirDocumento(cot, d.id, aj);
          const total = dd.resumen.precioFinal;
          const cPdf = `${cot.id}|${d.id}|pdf`;
          const cXls = `${cot.id}|${d.id}|xlsx`;
          return html`<div class=${`doc ${d.modo === 'comercial' ? 'cliente' : ''}`} aria-current=${actual === d.id ? 'true' : null}>
            <div class="doc-cab">
              <div class="doc-icono"><${Icono} n=${d.modo === 'comercial' ? 'doc' : 'escudo'} t=${19} /></div>
              <div style="min-width:0;flex:1">
                <div class="renglon-titulo">${d.nombre}</div>
                <div class="renglon-sub">${dd.detalle}</div>
              </div>
              <${Pill} tono=${d.modo === 'comercial' ? 'bien' : 'mal'} sinPunto>${d.uso}<//>
            </div>
            <div class="fila-flex">
              <span class="tenue" style="font-size:12px">${dd.filas.length} repuesto${dd.filas.length === 1 ? '' : 's'}${dd.resumen.sinPrecio ? ` · ${dd.resumen.sinPrecio} sin precio` : ''}</span>
              <strong class="num empuja">${d.modo === 'comercial' ? dinero(total, dd.moneda) : `Costo ${dinero(dd.resumen.costoTotal, dd.moneda)}`}</strong>
            </div>
            <div class="fila-flex">
              <button class=${`btn chico ${actual === d.id ? 'suave' : ''}`} onClick=${() => setActual(d.id)}><${Icono} n="ojo" t=${14} />Vista previa</button>
              <button class="btn chico pri empuja" disabled=${!!ocupado} onClick=${() => generar(d.id, 'pdf')}>
                <${Icono} n=${ocupado === cPdf ? 'girar' : 'descargar'} t=${14} clase=${ocupado === cPdf ? 'girando' : ''} />PDF</button>
              <button class="btn chico" disabled=${!!ocupado} onClick=${() => generar(d.id, 'xlsx')}>
                <${Icono} n=${ocupado === cXls ? 'girar' : 'tabla'} t=${14} clase=${ocupado === cXls ? 'girando' : ''} />Excel</button>
            </div>
          </div>`;
        })}
      </div>
      ${pendientes.length ? html`<${Aviso} tono="info" icono="descargar">
        <strong>Archivos listos para guardar</strong>
        <div class="fila-flex" style="margin-top:6px">
          ${pendientes.map(([k, a]) => html`<button class="btn chico" onClick=${() => entregar(k)}>Guardar ${a.nombre}</button>`)}
        </div>
      <//>` : null}
    </section>

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Opciones de los documentos</h3>
      </div>
      <div class="rejilla-2">
        <label class="campo" style="max-width:260px"><span>Validez de la cotización</span>
          <div class="con-sufijo largo"><i>días</i><${Numero} clase="der" valor=${cot.doc.validezDias} min=${1} max=${365} etiqueta="Días de validez"
            onCambio=${(v) => !bloqueado && actualizarCot((c) => { c.doc.validezDias = Math.max(1, Math.round(v || 1)); })} /></div>
        </label>
        <label class="casilla" style="align-self:end;padding-bottom:10px"><input type="checkbox" checked=${cot.doc.incluirFotos !== false} disabled=${bloqueado}
          onChange=${(e) => actualizarCot((c) => { c.doc.incluirFotos = e.target.checked; })} />Incluir anexo de fotografías (${fotosDoc} disponible${fotosDoc === 1 ? '' : 's'})</label>
      </div>
      <label class="campo"><span>Nota para el cliente</span>
        <textarea style="min-height:64px" value=${cot.doc.notas || ''} disabled=${bloqueado} placeholder="Tiempo de entrega, forma de pago, condiciones de garantía…"
          onInput=${(e) => actualizarCot((c) => { c.doc.notas = e.target.value; })}></textarea>
        <small>Sale solo en las cotizaciones comerciales. Los datos del membrete se cambian en Ajustes.</small>
      </label>
    </section>

    <section class="tarjeta pila" style="gap:14px">
      <div class="tarjeta-cab" style="margin-bottom:0">
        <h3 class="tarjeta-titulo">Vista previa</h3>
        <div class="segmento empuja" role="tablist" aria-label="Documento en vista previa">
          ${DOCUMENTOS.map((d) => html`<button role="tab" aria-selected=${actual === d.id ? 'true' : 'false'} onClick=${() => setActual(d.id)}>${d.modo === 'interna' ? 'Interna' : 'Comercial'}</button>`)}
        </div>
      </div>
      ${!def.interna ? html`<${Aviso} tono="info" icono="info">La cotización comercial no muestra la ganancia ni los enlaces de compra del proveedor: esos enlaces revelarían el costo real. Están en la cotización interna.<//>` : null}
      <${Papel} def=${def} />
    </section>

    <${Pie} />
  </div>`;
}
