// Ajustes: datos del membrete y valores por defecto de las cotizaciones.

import { html, useRef, Icono, Aviso, Numero, useUrlImagen } from '../ui.js';
import * as almacen from '../almacen.js';
import { useEstado, tostada } from '../estado.js';
import { enClaude } from '../plataforma.js';
import { ConexionIA } from './conexion-ia.js';

export function Ajustes() {
  useEstado();
  const aj = almacen.ajustes();
  const inf = almacen.info();
  const bloqueado = inf.soloLectura;
  const archivo = useRef(null);
  const logo = useUrlImagen(aj.logo);
  const poner = (campo, valor) => almacen.guardarAjustes({ ...almacen.ajustes(), [campo]: valor });
  const campo = (clave, rotulo, extra = {}) => html`<label class="campo"><span>${rotulo}</span>
    <input value=${aj[clave] || ''} disabled=${bloqueado} placeholder=${extra.placeholder || ''} maxlength=${extra.max || 120} onInput=${(e) => poner(clave, e.target.value)} />
    ${extra.ayuda ? html`<small>${extra.ayuda}</small>` : null}
  </label>`;
  const subirLogo = async (files) => {
    const f = files && files[0];
    if (!f) return;
    try {
      const { blob } = await almacen.prepararFoto(f, 600);
      const ref = await almacen.subirImagen(blob);
      if (aj.logo) almacen.eliminarImagen(aj.logo);
      poner('logo', ref);
      tostada('Logo actualizado.');
    } catch (e) {
      tostada(e.message || 'No se pudo cargar el logo.', 'mal');
    }
  };

  return html`<div class="pila">
    <div class="encabezado">
      <div>
        <h1>Ajustes</h1>
        <p>${enClaude ? 'Datos del membrete y valores con los que empieza cada cotización nueva. Se guardan solos.' : 'Membrete, valores con los que empieza cada cotización nueva y conexión de la inteligencia artificial.'}</p>
      </div>
    </div>
    ${bloqueado ? html`<${Aviso}>Tu acceso es de solo lectura: no puedes cambiar los ajustes.<//>` : null}

    <section class="tarjeta pila">
      <h2 class="tarjeta-titulo">Membrete de los documentos</h2>
      <div class="fila-flex">
        <div class="mini-foto" style="width:88px;height:64px">${logo ? html`<img src=${logo} alt="Logo actual" style="object-fit:contain" />` : html`<${Icono} n="foto" t=${22} />`}</div>
        <div style="min-width:0;flex:1">
          <div class="etiqueta">Logo</div>
          <div class="tenue" style="font-size:12px">Opcional. Aparece a la izquierda del nombre en el PDF. Se ve mejor sobre fondo blanco.</div>
        </div>
        <input ref=${archivo} type="file" accept="image/*" hidden onChange=${(e) => { subirLogo(e.target.files); e.target.value = ''; }} />
        <button class="btn chico" disabled=${bloqueado} onClick=${() => archivo.current && archivo.current.click()}><${Icono} n="subir" t=${14} />${aj.logo ? 'Cambiar logo' : 'Subir logo'}</button>
        ${aj.logo ? html`<button class="btn chico peligro" disabled=${bloqueado} onClick=${() => { almacen.eliminarImagen(aj.logo); poner('logo', null); }}>Quitar</button>` : null}
      </div>
      <div class="rejilla-2">
        ${campo('nombre', 'Nombre de la empresa', { max: 60 })}
        ${campo('lema', 'Lema o actividad', { max: 90 })}
        ${campo('direccion', 'Dirección', { placeholder: 'Calle y número' })}
        ${campo('ciudad', 'Ciudad y país', { placeholder: 'Ciudad, país' })}
        ${campo('telefono', 'Teléfono', { max: 40 })}
        ${campo('email', 'Correo', { max: 80 })}
        ${campo('web', 'Sitio web', { max: 80 })}
        ${campo('nit', 'NIT', { max: 30 })}
      </div>
    </section>

    <section class="tarjeta pila">
      <h2 class="tarjeta-titulo">Valores por defecto</h2>
      <div class="rejilla-3">
        <label class="campo"><span>Margen inicial · usados</span>
          <div class="con-sufijo"><i>%</i><${Numero} clase="der" valor=${aj.margenUsados} min=${0} max=${1000} etiqueta="Margen inicial de usados" onCambio=${(v) => !bloqueado && poner('margenUsados', v === null ? 0 : v)} /></div>
        </label>
        <label class="campo"><span>Margen inicial · nuevos</span>
          <div class="con-sufijo"><i>%</i><${Numero} clase="der" valor=${aj.margenNuevos} min=${0} max=${1000} etiqueta="Margen inicial de nuevos" onCambio=${(v) => !bloqueado && poner('margenNuevos', v === null ? 0 : v)} /></div>
        </label>
        <label class="campo"><span>Validez de la cotización</span>
          <div class="con-sufijo largo"><i>días</i><${Numero} clase="der" valor=${aj.validezDias} min=${1} max=${365} etiqueta="Días de validez" onCambio=${(v) => !bloqueado && poner('validezDias', Math.max(1, Math.round(v || 1)))} /></div>
        </label>
        ${campo('moneda', 'Símbolo de moneda', { max: 6, ayuda: 'Se antepone a cada importe.' })}
        ${campo('prefijo', 'Prefijo del número', { max: 8, ayuda: `Próxima cotización: ${almacen.siguienteNumero()}` })}
        <label class="campo"><span>Elegir ofertas por</span>
          <select value=${aj.criterioOfertas || 'gratis'} disabled=${bloqueado} onChange=${(e) => poner('criterioOfertas', e.target.value)}>
            <option value="gratis">Envío gratis primero, luego menor precio</option>
            <option value="total">Menor precio más envío</option>
          </select>
        </label>
      </div>
      <label class="campo"><span>Condiciones que salen en la cotización comercial</span>
        <textarea value=${aj.condiciones || ''} disabled=${bloqueado} maxlength="600" onInput=${(e) => poner('condiciones', e.target.value)}></textarea>
      </label>
      <p class="tenue" style="font-size:12px">Los márgenes iniciales solo se aplican a cotizaciones nuevas: en cada cotización el margen se escribe a mano en el paso 6.</p>
    </section>

    ${enClaude ? null : html`<${ConexionIA} />`}

    <section class="tarjeta pila" style="gap:8px">
      <h2 class="tarjeta-titulo">Dónde se guardan los datos</h2>
      <p class="tarjeta-sub">${inf.modo === 'nube'
        ? 'Las cotizaciones, los ajustes y las fotos se guardan en el almacenamiento de este cotizador dentro de Claude y los ve quien tenga acceso a la página.'
        : 'Las cotizaciones, los ajustes y las fotos se guardan en este navegador. No se comparten con otros equipos y se pierden si se borran los datos del navegador.'}</p>
    </section>
  </div>`;
}
