# Cotizador de repuestos

Sistema de cotización de repuestos nuevos en 7 pasos: registro de la unidad, VIN, fotos del
daño, identificación de repuestos con códigos OEM, búsqueda de tres o más opciones de compra
por repuesto en EE.UU., solo de piezas originales y nuevas (foto, proveedor, precio, envío y enlace), selección manual y
confirmación, porcentaje de ganancia escrito a mano y costos extra, y documentos en PDF y
Excel con membrete (versión interna con enlaces de compra y versión comercial para el cliente).
La cotización se genera solo con las opciones elegidas y después de confirmarlas.

Es un sitio estático: HTML, CSS y módulos de JavaScript, sin paso de compilación.

## Estructura

| Ruta | Contenido |
|---|---|
| `index.html`, `css/`, `js/` | El sitio completo |
| `js/vistas/` | Pantallas: panel, cotizaciones, asistente de 7 pasos, proveedores, ajustes |
| `js/proveedores/` | Conectores de IA con clave propia (Claude, OpenAI, Gemini y compatibles) |
| `js/vendor/` | Conector oficial de Claude para navegador y sus licencias |
| `datos/` | Cotización de ejemplo (no se publica con el sitio) |
| `amplify.yml` | Configuración de despliegue para AWS Amplify Hosting |

## Probarlo en tu equipo

Hace falta un servidor web cualquiera (los módulos no cargan abriendo el archivo directamente):

```bash
python3 -m http.server 8080
```

Luego abre `http://localhost:8080`.

## Despliegue en AWS Amplify

1. En la consola de Amplify: **New app → Host web app**, elige **GitHub** y autoriza la
   aplicación de Amplify para este repositorio.
2. Selecciona este repositorio y la rama `main`.
3. En la configuración de compilación no hay que cambiar nada: Amplify usa el `amplify.yml`
   de la raíz del repositorio.
4. **Save and deploy**. Con el despliegue continuo, los cambios en `main` se vuelven a publicar.

Los nombres de los botones pueden variar un poco según la versión de la consola.

## Inteligencia artificial

Fuera de Claude, cada persona conecta la IA que prefiera con su propia clave de API en
**Ajustes → Inteligencia artificial**. La clave se guarda solo en el navegador de quien la
escribe y viaja directo al proveedor elegido: no está en este repositorio ni pasa por un
servidor propio. Nunca subas una clave al repositorio.

- Con búsqueda web (confirman códigos y traen precios): Claude, ChatGPT (OpenAI), Gemini.
- Sin búsqueda web: OpenRouter, Groq, DeepSeek, Grok, Mistral u otro servicio compatible con OpenAI.

Sin IA conectada el sistema sigue funcionando: los repuestos y precios se cargan a mano.

## Datos

Las cotizaciones, los ajustes y las fotos se guardan en el navegador de cada equipo
(no hay base de datos compartida). Si se borran los datos del navegador, se pierden.

## Software de terceros

Preact + htm, jsPDF, jsPDF-AutoTable y ExcelJS se cargan desde CDN con verificación de
integridad. El conector de Claude va incluido en `js/vendor/`; sus licencias están en
`js/vendor/LICENCIAS.txt`.
