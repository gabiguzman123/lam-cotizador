// Directorio de fuentes de repuestos en EE.UU. y generador de enlaces de búsqueda.
// Los patrones marcados verificado:true se cargaron y devolvieron resultados durante la
// investigación (dic. 2026). El resto son patrones documentados o deducidos del sitio que
// bloquearon la carga automática: funcionan en el navegador de una persona, pero hay que
// confirmarlos la primera vez.

export const TIPOS_UNIDAD = [
  { id: 'auto', nombre: 'Automóvil', nota: 'Sedán, hatchback, SUV' },
  { id: 'moto', nombre: 'Motocicleta', nota: 'Calle, enduro, ATV' },
  { id: 'camioneta', nombre: 'Camioneta', nota: 'Pickup, van, 4x4' },
  { id: 'camion', nombre: 'Camión', nota: 'Mediano y pesado' },
  { id: 'maquinaria', nombre: 'Maquinaria pesada', nota: 'Construcción y agrícola' },
];

export const NOMBRE_TIPO = Object.fromEntries(TIPOS_UNIDAD.map((t) => [t.id, t.nombre]));

const LIVIANOS = ['Toyota', 'Nissan', 'Honda', 'Hyundai', 'Kia', 'Suzuki', 'Mitsubishi', 'Mazda', 'Subaru', 'Chevrolet', 'Ford', 'Jeep', 'Dodge', 'RAM', 'GMC', 'Volkswagen', 'BMW', 'Mercedes-Benz', 'Audi', 'Lexus', 'Acura', 'Infiniti', 'Volvo', 'Land Rover', 'Isuzu', 'Chrysler', 'Buick', 'Cadillac', 'Lincoln', 'MINI', 'Porsche', 'Tesla'];

export const MARCAS = {
  auto: LIVIANOS,
  camioneta: ['Toyota', 'Nissan', 'Ford', 'Chevrolet', 'RAM', 'GMC', 'Mitsubishi', 'Isuzu', 'Mazda', 'Honda', 'Jeep', 'Volkswagen', 'Hyundai', 'Kia', 'Dodge', 'Land Rover', 'Suzuki', 'Mercedes-Benz'],
  moto: ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'KTM', 'Harley-Davidson', 'BMW Motorrad', 'Ducati', 'Triumph', 'Husqvarna', 'Polaris', 'Can-Am', 'Bajaj', 'Royal Enfield'],
  camion: ['Freightliner', 'Kenworth', 'Peterbilt', 'International', 'Volvo Trucks', 'Mack', 'Western Star', 'Isuzu', 'Hino', 'Mitsubishi Fuso', 'Ford', 'Mercedes-Benz', 'Scania', 'Nissan UD'],
  maquinaria: ['Caterpillar', 'Komatsu', 'John Deere', 'CASE', 'Volvo CE', 'Bobcat', 'Kubota', 'JCB', 'Hitachi', 'New Holland', 'Hyundai', 'Doosan', 'Liebherr', 'Kobelco', 'SANY'],
};

const AUTOS = ['auto', 'camioneta'];
const TODOS = ['auto', 'moto', 'camioneta', 'camion', 'maquinaria'];

/** Categoría de eBay Motors según el tipo de unidad. */
const EBAY_CATEGORIA = { auto: 6028, camioneta: 6028, moto: 10063, camion: 184646, maquinaria: 41489 };

/**
 * @typedef {Object} Fuente
 * @property {string} id
 * @property {string} nombre
 * @property {string} dominio
 * @property {string} url
 * @property {'catalogo'|'usados'|'nuevos'|'vin'} clase
 * @property {string[]} tipos
 * @property {string[]} marcas  Vacío = todas las marcas.
 * @property {string} [pn]      Patrón de búsqueda por número de parte, con {PN}.
 * @property {string} [forma]   Formato que exige el sitio para el número de parte.
 * @property {string} [vin]     Patrón de búsqueda por VIN, con {VIN}.
 * @property {boolean} verificado
 * @property {boolean} [login]
 * @property {boolean} [precio] Muestra precio sin iniciar sesión.
 * @property {string} nota
 */

/** @type {Fuente[]} */
export const FUENTES = [
  // ───────── Decodificación de VIN ─────────
  { id: 'nhtsa', nombre: 'NHTSA vPIC · ficha del VIN', dominio: 'vpic.nhtsa.dot.gov', url: 'https://vpic.nhtsa.dot.gov/decoder/', clase: 'vin', tipos: ['auto', 'camioneta', 'moto', 'camion'], marcas: [], vin: 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/{VIN}?format=json', verificado: true, nota: 'Decodificador oficial y gratuito del gobierno de EE.UU. Devuelve marca, modelo, motor, carrocería y planta en datos sin formato. Solo decodifica completo unidades fabricadas para EE.UU. desde 1981: si el modelo sale vacío, la unidad es de otro mercado.' },
  { id: 'nhtsa-web', nombre: 'NHTSA vPIC · decodificador', dominio: 'vpic.nhtsa.dot.gov', url: 'https://vpic.nhtsa.dot.gov/decoder/', clase: 'vin', tipos: ['auto', 'camioneta', 'moto', 'camion'], marcas: [], verificado: true, nota: 'Versión web del decodificador: se pega el VIN en la página.' },
  { id: 'nhtsa-recalls', nombre: 'NHTSA · llamados a revisión', dominio: 'nhtsa.gov', url: 'https://www.nhtsa.gov/recalls', clase: 'vin', tipos: ['auto', 'camioneta', 'moto', 'camion'], marcas: [], vin: 'https://www.nhtsa.gov/recalls?vin={VIN}', verificado: false, nota: 'Campañas de seguridad pendientes de la unidad.' },
  { id: 'vin-7zap', nombre: '7zap · decodificador de VIN', dominio: '7zap.com', url: 'https://7zap.com/en/vin-decoder/', clase: 'vin', tipos: ['auto', 'camioneta'], marcas: [], verificado: false, nota: 'Decodificador ligado a un catálogo OEM de unas 70 marcas, útil para unidades que no son del mercado de EE.UU.' },

  // ───────── Catálogos y diagramas originales ─────────
  { id: 'cat-toyota', nombre: 'Toyota Parts · catálogo oficial', dominio: 'autoparts.toyota.com', url: 'https://autoparts.toyota.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Toyota', 'Scion'], pn: 'https://autoparts.toyota.com/search?search_query={PN}', verificado: true, precio: true, nota: 'Catálogo oficial con diagramas; permite elegir el vehículo por VIN.' },
  { id: 'cat-lexus', nombre: 'Lexus Parts · catálogo oficial', dominio: 'parts.lexus.com', url: 'https://parts.lexus.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Lexus'], pn: 'https://parts.lexus.com/search?search_query={PN}', verificado: true, precio: true, nota: 'Misma plataforma que Toyota.' },
  { id: 'cat-toyotadeal', nombre: 'Toyota Parts Deal · diagramas', dominio: 'toyotapartsdeal.com', url: 'https://www.toyotapartsdeal.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Toyota', 'Scion'], pn: 'https://www.toyotapartsdeal.com/genuine/toyota~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por año, carrocería y grupo, con números originales. Conviene leer el número en la página del diagrama del año y carrocería exactos, no en el recuadro de piezas relacionadas.' },
  { id: 'cat-honda', nombre: 'Honda Parts Now · diagramas', dominio: 'hondapartsnow.com', url: 'https://www.hondapartsnow.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Honda'], pn: 'https://www.hondapartsnow.com/genuine/honda~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-nissan', nombre: 'Nissan Parts Deal · diagramas', dominio: 'nissanpartsdeal.com', url: 'https://www.nissanpartsdeal.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Nissan'], pn: 'https://www.nissanpartsdeal.com/genuine/nissan~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-hyundai', nombre: 'Hyundai Parts Deal · diagramas', dominio: 'hyundaipartsdeal.com', url: 'https://www.hyundaipartsdeal.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Hyundai'], pn: 'https://www.hyundaipartsdeal.com/genuine/hyundai~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-kia', nombre: 'Kia Parts Now · diagramas', dominio: 'kiapartsnow.com', url: 'https://www.kiapartsnow.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Kia'], pn: 'https://www.kiapartsnow.com/genuine/kia~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-subaru', nombre: 'Subaru Parts Deal · diagramas', dominio: 'subarupartsdeal.com', url: 'https://www.subarupartsdeal.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Subaru'], pn: 'https://www.subarupartsdeal.com/genuine/subaru~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-mazda', nombre: 'Mazda Parts Now · diagramas', dominio: 'mazdapartsnow.com', url: 'https://www.mazdapartsnow.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Mazda'], pn: 'https://www.mazdapartsnow.com/genuine/mazda~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-acura', nombre: 'Acura Parts Warehouse · diagramas', dominio: 'acurapartswarehouse.com', url: 'https://www.acurapartswarehouse.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Acura'], pn: 'https://www.acurapartswarehouse.com/genuine/acura~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números originales.' },
  { id: 'cat-gmgiant', nombre: 'GM Parts Giant · diagramas', dominio: 'gmpartsgiant.com', url: 'https://www.gmpartsgiant.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Chevrolet', 'GMC', 'Buick', 'Cadillac'], pn: 'https://www.gmpartsgiant.com/genuine/gm~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números GM.' },
  { id: 'cat-gm', nombre: 'GM Genuine Parts · portal', dominio: 'gmparts.com', url: 'https://www.gmparts.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Chevrolet', 'GMC', 'Buick', 'Cadillac'], verificado: true, nota: 'Portal informativo oficial de GM Genuine Parts y ACDelco.' },
  { id: 'cat-mopar', nombre: 'Mopar Parts Giant · diagramas', dominio: 'moparpartsgiant.com', url: 'https://www.moparpartsgiant.com/', clase: 'catalogo', tipos: AUTOS, marcas: ['Jeep', 'Dodge', 'RAM', 'Chrysler'], pn: 'https://www.moparpartsgiant.com/genuine/mopar~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Diagramas por modelo o VIN con números Mopar.' },
  { id: 'cat-realoem', nombre: 'RealOEM', dominio: 'realoem.com', url: 'https://www.realoem.com/', clase: 'catalogo', tipos: ['auto', 'camioneta', 'moto'], marcas: ['BMW', 'MINI', 'BMW Motorrad'], verificado: false, nota: 'Despiece BMW y MINI; identifica la unidad con los últimos 7 caracteres del VIN.' },
  { id: 'cat-bmwfans', nombre: 'BMWfans.info', dominio: 'bmwfans.info', url: 'https://bmwfans.info/', clase: 'catalogo', tipos: ['auto', 'camioneta', 'moto'], marcas: ['BMW', 'MINI', 'BMW Motorrad'], verificado: true, nota: 'Catálogo de partes BMW con decodificador de VIN dentro del sitio.' },
  { id: 'cat-megazip', nombre: 'Megazip', dominio: 'megazip.net', url: 'https://www.megazip.net/', clase: 'catalogo', tipos: ['auto', 'camioneta', 'moto'], marcas: [], pn: 'https://www.megazip.net/search?q={PN}', verificado: true, precio: true, nota: 'Catálogo OEM multimarca con diagramas y reemplazos de número; anuncia búsqueda por VIN o número de chasis.' },
  { id: 'cat-jpcarparts', nombre: 'JP-CarParts', dominio: 'jp-carparts.com', url: 'https://jp-carparts.com/', clase: 'catalogo', tipos: ['auto', 'camioneta', 'camion'], marcas: ['Toyota', 'Lexus', 'Nissan', 'Honda', 'Subaru', 'Suzuki', 'Mitsubishi', 'Mazda', 'Isuzu', 'Hino', 'Mitsubishi Fuso', 'Nissan UD'], pn: 'https://jp-carparts.com/search.php?part_number={PN}', verificado: true, nota: 'Verifica números de repuestos genuinos japoneses (mercado de Japón), incluidos camiones Hino, Isuzu, Fuso y UD.' },
  { id: 'cat-partsouq', nombre: 'Partsouq', dominio: 'partsouq.com', url: 'https://partsouq.com/en/catalog/genuine', clase: 'catalogo', tipos: AUTOS, marcas: [], verificado: false, nota: 'Catálogo OEM multimarca y multimercado con búsqueda por VIN o chasis. Útil para unidades que no son del mercado de EE.UU.' },
  { id: 'cat-7zap', nombre: '7zap', dominio: '7zap.com', url: 'https://7zap.com/en/catalog/cars/', clase: 'catalogo', tipos: AUTOS, marcas: [], verificado: false, nota: 'Catálogo OEM de unas 70 marcas con diagramas, separado por mercado.' },
  { id: 'cat-amayama', nombre: 'Amayama', dominio: 'amayama.com', url: 'https://www.amayama.com/en', clase: 'catalogo', tipos: AUTOS, marcas: ['Toyota', 'Lexus', 'Nissan', 'Honda', 'Subaru', 'Suzuki', 'Mitsubishi', 'Mazda', 'Infiniti', 'Isuzu'], verificado: false, precio: true, nota: 'Catálogos genuinos japoneses con tienda.' },
  { id: 'cat-yamaha', nombre: 'Yamaha Parts Finder', dominio: 'yamaha-motor.com', url: 'https://yamaha-motor.com/parts/motorcycle', clase: 'catalogo', tipos: ['moto'], marcas: ['Yamaha'], verificado: true, nota: 'Buscador oficial por modelo o VIN (solo modelos vendidos en EE.UU.); se compra por concesionario.' },
  { id: 'cat-kawasaki', nombre: 'Kawasaki Parts & Diagrams', dominio: 'kawasaki.com', url: 'https://www.kawasaki.com/en-us/owner-center/parts', clase: 'catalogo', tipos: ['moto'], marcas: ['Kawasaki'], verificado: true, precio: true, nota: 'Diagramas oficiales por año y modelo o por VIN; el VIN se ingresa en la página.' },
  { id: 'cat-ktm', nombre: 'KTM Spare Parts Finder', dominio: 'sparepartsfinder.ktm.com', url: 'https://sparepartsfinder.ktm.com/', clase: 'catalogo', tipos: ['moto'], marcas: ['KTM'], verificado: true, nota: 'Buscador oficial por número de chasis, modelo o número de motor.' },
  { id: 'cat-bike-honda', nombre: 'Bike-Parts Honda', dominio: 'bike-parts-honda.com', url: 'https://www.bike-parts-honda.com/', clase: 'catalogo', tipos: ['moto'], marcas: ['Honda'], verificado: true, nota: 'Microfichas de repuestos genuinos (catálogo europeo) por chasis o modelo.' },
  { id: 'cat-bike-suz', nombre: 'Bike-Parts Suzuki', dominio: 'bike-parts-suz.com', url: 'https://www.bike-parts-suz.com/', clase: 'catalogo', tipos: ['moto'], marcas: ['Suzuki'], verificado: true, nota: 'Microfichas de repuestos genuinos (catálogo europeo) por chasis o modelo.' },
  { id: 'cat-bike-ducati', nombre: 'Bike-Parts Ducati', dominio: 'bike-parts-ducati.com', url: 'https://www.bike-parts-ducati.com/', clase: 'catalogo', tipos: ['moto'], marcas: ['Ducati'], verificado: true, nota: 'Microfichas de repuestos genuinos (catálogo europeo) por chasis o modelo.' },
  { id: 'cat-partzilla', nombre: 'Partzilla · despieces OEM', dominio: 'partzilla.com', url: 'https://www.partzilla.com/', clase: 'catalogo', tipos: ['moto'], marcas: ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'Polaris', 'Can-Am'], verificado: false, precio: true, nota: 'Despieces OEM de motos y ATV vendidos en EE.UU., con precio.' },
  { id: 'cat-deere', nombre: 'John Deere Parts Catalog', dominio: 'partscatalog.deere.com', url: 'https://partscatalog.deere.com/jdrc/', clase: 'catalogo', tipos: ['maquinaria'], marcas: ['John Deere'], pn: 'https://partscatalog.deere.com/jdrc/search/type/parts/term/{PN}', verificado: true, nota: 'Catálogo oficial público con diagramas, sin iniciar sesión.' },
  { id: 'cat-bobcat', nombre: 'Bobcat Parts Catalog', dominio: 'partscatalog.bobcat.com', url: 'https://partscatalog.bobcat.com/', clase: 'catalogo', tipos: ['maquinaria'], marcas: ['Bobcat'], verificado: true, nota: 'Catálogo oficial público con ilustraciones y números de parte.' },
  { id: 'cat-kubota', nombre: 'Kubota Parts Lookup', dominio: 'kubotausa.com', url: 'https://www.kubotausa.com/parts-service/kubota-parts-lookup', clase: 'catalogo', tipos: ['maquinaria'], marcas: ['Kubota'], verificado: true, nota: 'Guía oficial de partes genuinas por serie y modelo.' },
  { id: 'cat-sis', nombre: 'Cat SIS 2.0', dominio: 'sis2.cat.com', url: 'https://sis2.cat.com/', clase: 'catalogo', tipos: ['maquinaria'], marcas: ['Caterpillar'], verificado: true, login: true, nota: 'Sistema oficial de partes y servicio por prefijo o número de serie. Requiere cuenta Cat; la información de partes es gratuita al vincular la cuenta con un distribuidor.' },
  { id: 'cat-avspare', nombre: 'AVSpare', dominio: 'avspare.com', url: 'https://avspare.com/catalog/', clase: 'catalogo', tipos: ['maquinaria'], marcas: ['Caterpillar', 'Komatsu', 'CASE', 'John Deere', 'Doosan', 'Hitachi', 'JCB', 'Kobelco', 'New Holland', 'Volvo CE'], pn: 'https://avspare.com/search/?q={PN}', verificado: true, nota: 'Catálogo gratuito de terceros para maquinaria pesada, sin iniciar sesión.' },
  { id: 'cat-777', nombre: '777parts', dominio: '777parts.com', url: 'https://777parts.com/', clase: 'catalogo', tipos: ['maquinaria'], marcas: [], pn: 'https://777parts.com/search/number.html?part={PN}', verificado: false, nota: 'Catálogo en línea de repuestos para equipo pesado.' },
  { id: 'cat-partsasist', nombre: 'PartsASIST (Volvo Trucks · Mack)', dominio: 'partsasist.com', url: 'https://www.partsasist.com/', clase: 'catalogo', tipos: ['camion'], marcas: ['Volvo Trucks', 'Mack'], verificado: true, login: true, nota: 'Búsqueda por VIN y esquemas genuinos; la cuenta la autoriza un concesionario.' },
  { id: 'cat-excelerator', nombre: 'Excelerator (Freightliner · Western Star)', dominio: 'excelerator.com', url: 'https://excelerator.com/', clase: 'catalogo', tipos: ['camion'], marcas: ['Freightliner', 'Western Star'], verificado: false, login: true, nota: 'Portal de partes de Daimler Truck; requiere cuenta gestionada por un concesionario.' },
  { id: 'cat-repairlink', nombre: 'RepairLink', dominio: 'repairlinkshop.com', url: 'https://www.repairlinkshop.com/', clase: 'catalogo', tipos: ['camion', 'auto', 'camioneta'], marcas: [], verificado: true, login: true, nota: 'Portal para talleres y flotas: ubica partes OEM y las pide al concesionario. Requiere cuenta.' },

  // ───────── Usados originales ─────────
  { id: 'ebay-usados', nombre: 'eBay Motors · usados', dominio: 'ebay.com', url: 'https://www.ebay.com/b/-/6028', clase: 'usados', tipos: TODOS, marcas: [], pn: 'ebay', verificado: false, precio: true, nota: 'Filtra por usado, envío gratis, ubicación en EE.UU. y ordena por precio más envío. Revisa el número de parte en la foto de la etiqueta.' },
  { id: 'carpart', nombre: 'Car-Part.com', dominio: 'car-part.com', url: 'https://www.car-part.com/', clase: 'usados', tipos: AUTOS, marcas: [], verificado: false, precio: true, nota: 'Red de desarmaderos. No busca por código OEM: se elige año, modelo y pieza. El envío lo cotiza cada desarmadero; la calidad usa los grados A, B y C.' },
  { id: 'lkq', nombre: 'LKQ Online', dominio: 'lkqonline.com', url: 'https://www.lkqonline.com', clase: 'usados', tipos: AUTOS, marcas: [], verificado: false, precio: true, nota: 'Mayor reciclador de EE.UU. Búsqueda por año, marca, modelo y pieza.' },
  { id: 'hollander', nombre: 'HollanderParts', dominio: 'hollanderparts.com', url: 'https://www.hollanderparts.com/', clase: 'usados', tipos: AUTOS, marcas: [], verificado: false, precio: true, nota: 'Inventario de recicladores con intercambio Hollander; búsqueda por vehículo o VIN.' },
  { id: 'recyclers', nombre: 'Recyclers.Net', dominio: 'recyclers.net', url: 'https://www.recyclers.net/', clase: 'usados', tipos: AUTOS, marcas: [], verificado: false, nota: 'Servicio de localización: el desarmadero responde con precio y envío.' },
  { id: 'row52', nombre: 'Row52 · Pick-n-Pull', dominio: 'row52.com', url: 'https://row52.com/Search', clase: 'usados', tipos: AUTOS, marcas: [], verificado: false, nota: 'Lista vehículos completos en patios de autoservicio; sirve para ubicar donantes.' },
  { id: 'htp', nombre: 'HeavyTruckParts.net', dominio: 'heavytruckparts.net', url: 'https://www.heavytruckparts.net/search.php', clase: 'usados', tipos: ['camion'], marcas: [], pn: 'https://www.heavytruckparts.net/search/Any/Any/Any?keywords={PN}', verificado: true, precio: true, nota: 'Inventario de desarmaderos de camiones; muestra el número OEM en cada aviso.' },
  { id: 'tpi', nombre: 'TruckPartsInventory', dominio: 'truckpartsinventory.com', url: 'https://truckpartsinventory.com/parts', clase: 'usados', tipos: ['camion'], marcas: [], pn: 'https://truckpartsinventory.com/parts?s={PN}', verificado: false, nota: 'Buscador de partes de camión usadas por palabra clave.' },
  { id: 'truckpaper', nombre: 'TruckPaper · partes', dominio: 'truckpaper.com', url: 'https://www.truckpaper.com/parts/search/used', clase: 'usados', tipos: ['camion'], marcas: [], verificado: false, precio: true, nota: 'Avisos de partes por fabricante y modelo; mezcla nuevas, usadas y reconstruidas.' },
  { id: 'vanderhaags', nombre: "Vander Haag's", dominio: 'vanderhaags.com', url: 'https://www.vanderhaags.com', clase: 'usados', tipos: ['camion', 'maquinaria'], marcas: [], verificado: false, precio: true, nota: 'Partes de camión pesado nuevas, usadas y reconstruidas con envío nacional.' },
  { id: 'machinerytrader', nombre: 'MachineryTrader · partes', dominio: 'machinerytrader.com', url: 'https://www.machinerytrader.com/parts/search/used', clase: 'usados', tipos: ['maquinaria'], marcas: [], verificado: false, precio: true, nota: 'Partes y máquinas en desarme por fabricante y modelo.' },
  { id: 'yellowiron', nombre: 'YellowIronParts.net', dominio: 'yellowironparts.net', url: 'https://yellowironparts.net/', clase: 'usados', tipos: ['maquinaria'], marcas: [], verificado: false, nota: 'Partes usadas de maquinaria de construcción por marca, modelo y categoría.' },
  { id: 'hrparts', nombre: 'H&R Construction Parts', dominio: 'hrparts.com', url: 'https://www.hrparts.com/used-construction-equipment-parts', clase: 'usados', tipos: ['maquinaria'], marcas: [], verificado: false, nota: 'Desarmadero de Buffalo, NY: Caterpillar, Komatsu, John Deere, Volvo. Cotiza por pedido.' },
  { id: 'allstates', nombre: 'All States Ag Parts', dominio: 'tractorpartsasap.com', url: 'https://www.tractorpartsasap.com/', clase: 'usados', tipos: ['maquinaria'], marcas: [], pn: 'https://www.tractorpartsasap.com/catalogsearch/result/?q={PN}', verificado: false, precio: true, nota: 'Partes agrícolas nuevas, usadas y remanufacturadas.' },
  { id: 'conequip', nombre: 'ConEquip Parts', dominio: 'conequip.com', url: 'https://conequip.com', clase: 'usados', tipos: ['maquinaria'], marcas: [], verificado: false, nota: 'Intermediario que consulta varios desarmaderos; trabaja por cotización.' },
  { id: 'cyclerecyclers', nombre: 'CycleRecyclers.Net', dominio: 'cyclerecyclers.net', url: 'https://www.cyclerecyclers.net/', clase: 'usados', tipos: ['moto'], marcas: [], verificado: false, nota: 'Localizador de partes de moto y ATV en desarmaderos de EE.UU. y Canadá.' },
  { id: 'mrmotorcycle', nombre: 'Mr. Motorcycle Recycler DFW', dominio: 'mrmotorcycledfw.com', url: 'https://mrmotorcycledfw.com/parts/browse', clase: 'usados', tipos: ['moto'], marcas: [], verificado: false, nota: 'Desarmadero de motos en Fort Worth, TX, con inventario filtrable por marca y año.' },

  // ───────── Nuevos originales: tiendas oficiales de marca ─────────
  { id: 'n-toyota', nombre: 'Toyota Parts (oficial)', dominio: 'autoparts.toyota.com', url: 'https://autoparts.toyota.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Toyota', 'Scion'], pn: 'https://autoparts.toyota.com/search?search_query={PN}', verificado: true, precio: true, oficial: true, nota: 'Tienda oficial; vende a través de concesionarios Toyota.' },
  { id: 'n-lexus', nombre: 'Lexus Parts (oficial)', dominio: 'parts.lexus.com', url: 'https://parts.lexus.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Lexus'], pn: 'https://parts.lexus.com/search?search_query={PN}', verificado: true, precio: true, oficial: true, nota: 'Tienda oficial; vende a través de concesionarios Lexus.' },
  { id: 'n-nissan', nombre: 'Nissan Parts (oficial)', dominio: 'parts.nissanusa.com', url: 'https://parts.nissanusa.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Nissan'], pn: 'https://parts.nissanusa.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. El patrón de búsqueda no se pudo confirmar de forma automática.' },
  { id: 'n-infiniti', nombre: 'Infiniti Parts (oficial)', dominio: 'parts.infinitiusa.com', url: 'https://parts.infinitiusa.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Infiniti'], pn: 'https://parts.infinitiusa.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-mitsubishi', nombre: 'Mitsubishi Parts (oficial)', dominio: 'parts.mitsubishicars.com', url: 'https://parts.mitsubishicars.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Mitsubishi'], pn: 'https://parts.mitsubishicars.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-mopar', nombre: 'Mopar eStore (oficial)', dominio: 'store.mopar.com', url: 'https://store.mopar.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Jeep', 'Dodge', 'RAM', 'Chrysler', 'Fiat'], pn: 'https://store.mopar.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial Mopar. Patrón de búsqueda sin confirmar.' },
  { id: 'n-mercedes', nombre: 'Mercedes-Benz Parts (oficial)', dominio: 'mbparts.mbusa.com', url: 'https://mbparts.mbusa.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Mercedes-Benz'], pn: 'https://mbparts.mbusa.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-subaru', nombre: 'Subaru Parts (oficial)', dominio: 'parts.subaru.com', url: 'https://parts.subaru.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Subaru'], pn: 'https://parts.subaru.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-kia', nombre: 'Kia Parts (oficial)', dominio: 'parts.kia.com', url: 'https://parts.kia.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Kia'], pn: 'https://parts.kia.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-mazda', nombre: 'Mazda Parts (oficial)', dominio: 'parts.mazdausa.com', url: 'https://parts.mazdausa.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Mazda'], pn: 'https://parts.mazdausa.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-vw', nombre: 'Volkswagen Parts (oficial)', dominio: 'parts.vw.com', url: 'https://parts.vw.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Volkswagen'], pn: 'https://parts.vw.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-audi', nombre: 'Audi Parts (oficial)', dominio: 'parts.audiusa.com', url: 'https://parts.audiusa.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Audi'], pn: 'https://parts.audiusa.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-volvo', nombre: 'Volvo Cars Parts (oficial)', dominio: 'usparts.volvocars.com', url: 'https://usparts.volvocars.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Volvo'], pn: 'https://usparts.volvocars.com/productSearch.aspx?searchTerm={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial. Patrón de búsqueda sin confirmar.' },
  { id: 'n-honda', nombre: 'Honda DreamShop (oficial)', dominio: 'dreamshop.honda.com', url: 'https://dreamshop.honda.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Honda'], verificado: false, oficial: true, nota: 'Tienda oficial; el pedido lo despacha un concesionario Honda.' },
  { id: 'n-acura', nombre: 'Acura DreamShop (oficial)', dominio: 'dreamshop.acura.com', url: 'https://dreamshop.acura.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Acura'], verificado: false, oficial: true, nota: 'Tienda oficial; el pedido lo despacha un concesionario Acura.' },
  { id: 'n-ford', nombre: 'Ford Parts (oficial)', dominio: 'ford.com', url: 'https://www.ford.com/parts/', clase: 'nuevos', tipos: AUTOS, marcas: ['Ford', 'Lincoln'], verificado: false, oficial: true, nota: 'Tienda oficial de Ford y Motorcraft; se busca dentro del sitio.' },
  { id: 'n-gm', nombre: 'Chevrolet · GM Parts Store (oficial)', dominio: 'parts.chevrolet.com', url: 'https://parts.chevrolet.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Chevrolet', 'GMC', 'Buick', 'Cadillac'], verificado: false, precio: true, oficial: true, nota: 'Tienda oficial GM. No envía fuera de EE.UU. ni a casillas postales: hace falta dirección de un consolidador.' },
  { id: 'n-isuzu', nombre: 'Isuzu Marketplace (oficial)', dominio: 'isuzumarketplace.com', url: 'https://www.isuzumarketplace.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Isuzu'], verificado: true, oficial: true, nota: 'Repuestos Isuzu Genuine y FleetValue entregados por concesionarios.' },

  // ───────── Nuevos originales: minoristas con precio visible ─────────
  { id: 'n-toyotadeal', nombre: 'Toyota Parts Deal', dominio: 'toyotapartsdeal.com', url: 'https://www.toyotapartsdeal.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Toyota', 'Scion'], pn: 'https://www.toyotapartsdeal.com/genuine/toyota~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos: muestra precio, precio de lista y disponibilidad sin iniciar sesión.' },
  { id: 'n-lexusnow', nombre: 'Lexus Parts Now', dominio: 'lexuspartsnow.com', url: 'https://www.lexuspartsnow.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Lexus'], pn: 'https://www.lexuspartsnow.com/genuine/lexus~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-hondanow', nombre: 'Honda Parts Now', dominio: 'hondapartsnow.com', url: 'https://www.hondapartsnow.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Honda'], pn: 'https://www.hondapartsnow.com/genuine/honda~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-acuraw', nombre: 'Acura Parts Warehouse', dominio: 'acurapartswarehouse.com', url: 'https://www.acurapartswarehouse.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Acura'], pn: 'https://www.acurapartswarehouse.com/genuine/acura~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-nissandeal', nombre: 'Nissan Parts Deal', dominio: 'nissanpartsdeal.com', url: 'https://www.nissanpartsdeal.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Nissan'], pn: 'https://www.nissanpartsdeal.com/genuine/nissan~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-subarudeal', nombre: 'Subaru Parts Deal', dominio: 'subarupartsdeal.com', url: 'https://www.subarupartsdeal.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Subaru'], pn: 'https://www.subarupartsdeal.com/genuine/subaru~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-hyundaideal', nombre: 'Hyundai Parts Deal', dominio: 'hyundaipartsdeal.com', url: 'https://www.hyundaipartsdeal.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Hyundai'], pn: 'https://www.hyundaipartsdeal.com/genuine/hyundai~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista que se abastece de concesionarios autorizados.' },
  { id: 'n-kianow', nombre: 'Kia Parts Now', dominio: 'kiapartsnow.com', url: 'https://www.kiapartsnow.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Kia'], pn: 'https://www.kiapartsnow.com/genuine/kia~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },
  { id: 'n-gmgiant', nombre: 'GM Parts Giant', dominio: 'gmpartsgiant.com', url: 'https://www.gmpartsgiant.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Chevrolet', 'GMC', 'Buick', 'Cadillac'], pn: 'https://www.gmpartsgiant.com/genuine/gm~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos GM genuinos con precio visible.' },
  { id: 'n-mopargiant', nombre: 'Mopar Parts Giant', dominio: 'moparpartsgiant.com', url: 'https://www.moparpartsgiant.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Jeep', 'Dodge', 'RAM', 'Chrysler'], pn: 'https://www.moparpartsgiant.com/genuine/mopar~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos Mopar genuinos con precio visible.' },
  { id: 'n-fordgiant', nombre: 'Ford Parts Giant', dominio: 'fordpartsgiant.com', url: 'https://www.fordpartsgiant.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Ford', 'Lincoln'], pn: 'https://www.fordpartsgiant.com/genuine/ford~{PN}.html', forma: 'minus', verificado: false, precio: true, nota: 'Minorista de repuestos Ford genuinos. El enlace directo funcionó en una prueba y falló en otra: si abre la portada, busca el número dentro del sitio.' },
  { id: 'n-mazdanow', nombre: 'Mazda Parts Now', dominio: 'mazdapartsnow.com', url: 'https://www.mazdapartsnow.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Mazda'], pn: 'https://www.mazdapartsnow.com/genuine/mazda~{PN}.html', forma: 'minus', verificado: true, precio: true, nota: 'Minorista de repuestos genuinos con precio visible.' },

  // ───────── Nuevos originales: concesionarios con tienda en línea ─────────
  { id: 'n-tasca', nombre: 'Tasca Parts', dominio: 'tascaparts.com', url: 'https://www.tascaparts.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Ford', 'Lincoln', 'Jeep', 'Dodge', 'RAM', 'Chrysler', 'Chevrolet', 'GMC', 'Buick', 'Cadillac', 'Nissan', 'Subaru', 'Mazda', 'Volvo', 'Volkswagen'], pn: 'https://www.tascaparts.com/search?search_str={PN}', verificado: false, precio: true, nota: 'Concesionario con tienda en línea; declara envíos internacionales con aranceles a cargo del comprador. Patrón de búsqueda sin confirmar.' },
  { id: 'n-autonation', nombre: 'AutoNation Parts', dominio: 'autonationparts.com', url: 'https://www.autonationparts.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Ford', 'Chevrolet', 'GMC', 'Honda', 'Acura', 'Hyundai', 'Land Rover', 'Toyota', 'Jeep', 'Dodge', 'RAM'], pn: 'https://www.autonationparts.com/search?search_str={PN}', verificado: false, precio: true, nota: 'Tienda de un grupo de concesionarios. Patrón de búsqueda sin confirmar.' },
  { id: 'n-getoem', nombre: 'GetOEMParts.com', dominio: 'getoemparts.com', url: 'https://www.getoemparts.com/', clase: 'nuevos', tipos: AUTOS, marcas: [], pn: 'https://www.getoemparts.com/search?search_str={PN}', verificado: false, precio: true, nota: 'Multimarca; declara envíos a todo el mundo. Patrón de búsqueda sin confirmar.' },
  { id: 'n-bernardi', nombre: 'Bernardi Parts', dominio: 'bernardiparts.com', url: 'https://www.bernardiparts.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Honda', 'Acura', 'Audi', 'Toyota', 'Volvo'], verificado: true, precio: true, nota: 'Concesionario con precio visible. Envía solo dentro de EE.UU.: para exportar pide usar un consolidador.' },
  { id: 'n-gmdirect', nombre: 'GM Parts Direct', dominio: 'gmpartsdirect.com', url: 'https://www.gmpartsdirect.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['Chevrolet', 'GMC', 'Buick', 'Cadillac'], pn: 'https://www.gmpartsdirect.com/search?search_str={PN}', verificado: false, precio: true, nota: 'Concesionario GM con tienda en línea. Patrón de búsqueda sin confirmar.' },
  { id: 'n-getbmw', nombre: 'GetBMWParts', dominio: 'getbmwparts.com', url: 'https://www.getbmwparts.com/', clase: 'nuevos', tipos: AUTOS, marcas: ['BMW', 'MINI'], pn: 'https://www.getbmwparts.com/search?search_str={PN}', verificado: false, precio: true, nota: 'Concesionario BMW con tienda en línea (BMW no tiene tienda nacional de repuestos). Patrón sin confirmar.' },

  // ───────── Nuevos originales: motocicletas ─────────
  { id: 'n-harley', nombre: 'Harley-Davidson (oficial)', dominio: 'harley-davidson.com', url: 'https://www.harley-davidson.com/us/en/', clase: 'nuevos', tipos: ['moto'], marcas: ['Harley-Davidson'], pn: 'https://www.harley-davidson.com/us/en/search.html?q={PN}', verificado: true, precio: true, oficial: true, nota: 'Buscador oficial; los resultados cargan dentro de la página.' },
  { id: 'n-partzilla', nombre: 'Partzilla', dominio: 'partzilla.com', url: 'https://www.partzilla.com/', clase: 'nuevos', tipos: ['moto'], marcas: ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'Polaris', 'Can-Am'], verificado: false, precio: true, nota: 'Concesionario con despieces OEM y precio visible; se busca por modelo o número de parte.' },
  { id: 'n-rocky', nombre: 'Rocky Mountain ATV/MC', dominio: 'rockymountainatvmc.com', url: 'https://www.rockymountainatvmc.com/', clase: 'nuevos', tipos: ['moto'], marcas: ['Honda', 'Yamaha', 'Suzuki', 'Kawasaki', 'KTM', 'Husqvarna', 'Polaris', 'Can-Am'], pn: 'https://www.rockymountainatvmc.com/search?term={PN}', verificado: false, precio: true, nota: 'Despieces OEM con reemplazos de número. Envía repuestos OEM solo a direcciones de EE.UU.' },
  { id: 'n-bmwmoto', nombre: 'Shop BMW Motorcycles (oficial)', dominio: 'shopbmwmotorcycles.com', url: 'https://www.shopbmwmotorcycles.com/', clase: 'nuevos', tipos: ['moto'], marcas: ['BMW Motorrad'], pn: 'https://www.shopbmwmotorcycles.com/search?search_str={PN}', verificado: false, precio: true, oficial: true, nota: 'Tienda oficial BMW Motorrad. Patrón de búsqueda sin confirmar.' },

  // ───────── Nuevos originales: camiones ─────────
  { id: 'n-excelerator', nombre: 'Excelerator (Freightliner · Western Star)', dominio: 'excelerator.com', url: 'https://excelerator.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Freightliner', 'Western Star'], verificado: false, login: true, oficial: true, nota: 'Portal de repuestos de Daimler Truck. Requiere cuenta gestionada por un concesionario.' },
  { id: 'n-partsasist', nombre: 'PartsASIST (Volvo Trucks · Mack)', dominio: 'partsasist.com', url: 'https://www.partsasist.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Volvo Trucks', 'Mack'], verificado: true, login: true, oficial: true, nota: 'Portal oficial; la cuenta la autoriza un concesionario.' },
  { id: 'n-kenworth', nombre: 'PACCAR Parts Counter (Kenworth)', dominio: 'partsandservice.kenworth.com', url: 'https://partsandservice.kenworth.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Kenworth'], verificado: true, login: true, oficial: true, nota: 'Solo miembros (registro gratuito); precio e inventario tras iniciar sesión.' },
  { id: 'n-peterbilt', nombre: 'PACCAR Parts Counter (Peterbilt)', dominio: 'partsandservice.peterbilt.com', url: 'https://partsandservice.peterbilt.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Peterbilt'], verificado: true, login: true, oficial: true, nota: 'Solo miembros (registro gratuito); precio e inventario tras iniciar sesión.' },
  { id: 'n-fleetrite', nombre: 'Fleetrite · International', dominio: 'fleetrite.com', url: 'https://www.fleetrite.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['International'], verificado: true, login: true, oficial: true, nota: 'Precios y pedidos con cuenta Fleetrite.' },
  { id: 'n-rush', nombre: 'Rush Truck Centers · Parts Connect', dominio: 'shop.rushtruckcenters.com', url: 'https://shop.rushtruckcenters.com/', clase: 'nuevos', tipos: ['camion'], marcas: [], verificado: true, login: true, nota: 'Red de concesionarios multimarca; registro abierto, búsqueda dentro del sitio.' },
  { id: 'n-hino', nombre: 'Hino Genuine Parts', dominio: 'hino.com', url: 'https://www.hino.com/', clase: 'nuevos', tipos: ['camion'], marcas: ['Hino'], verificado: true, oficial: true, nota: 'Sitio informativo: la compra se hace con un concesionario Hino.' },

  // ───────── Nuevos originales: maquinaria ─────────
  { id: 'n-deere', nombre: 'Shop.Deere.com (oficial)', dominio: 'shop.deere.com', url: 'https://shop.deere.com/us/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['John Deere'], pn: 'https://shop.deere.com/us/search?text={PN}', verificado: true, precio: true, oficial: true, nota: 'Tienda oficial con precio visible; despacha un concesionario.' },
  { id: 'n-cat', nombre: 'Parts.Cat.Com (oficial)', dominio: 'parts.cat.com', url: 'https://parts.cat.com/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['Caterpillar'], pn: 'https://parts.cat.com/en/catcorp/product/{PN}', verificado: false, login: true, oficial: true, nota: 'Tienda oficial; el precio de cliente aparece al iniciar sesión.' },
  { id: 'n-cnh', nombre: 'MyCNH Store (CASE · New Holland)', dominio: 'mycnhistore.com', url: 'https://www.mycnhistore.com/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['CASE', 'New Holland'], verificado: false, oficial: true, nota: 'Tienda oficial: se busca por número de parte o de serie y el pedido va a un concesionario.' },
  { id: 'n-bobcat', nombre: 'Shop Bobcat (oficial)', dominio: 'shop.bobcat.com', url: 'https://shop.bobcat.com/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['Bobcat'], verificado: false, precio: true, oficial: true, nota: 'Tienda oficial Bobcat con precio visible.' },
  { id: 'n-kubota', nombre: 'Shop Kubota (oficial)', dominio: 'shop.kubotausa.com', url: 'https://shop.kubotausa.com/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['Kubota'], verificado: false, oficial: true, nota: 'Tienda oficial de repuestos genuinos Kubota.' },
  { id: 'n-komatsu', nombre: 'My Komatsu (oficial)', dominio: 'mykomatsu.komatsu', url: 'https://mykomatsu.komatsu/', clase: 'nuevos', tipos: ['maquinaria'], marcas: ['Komatsu'], verificado: true, login: true, oficial: true, nota: 'Portal oficial de flota y repuestos; requiere iniciar sesión.' },
  { id: 'ebay-nuevos', nombre: 'eBay Motors · nuevos', dominio: 'ebay.com', url: 'https://www.ebay.com/b/-/6028', clase: 'nuevos', tipos: TODOS, marcas: [], pn: 'ebay', verificado: false, precio: true, nota: 'Varios concesionarios venden repuestos genuinos nuevos en eBay. Confirma que el vendedor sea un concesionario y que el empaque sea original.' },
];

const ALIAS = {
  chevy: 'chevrolet', vw: 'volkswagen', mercedes: 'mercedesbenz', benz: 'mercedesbenz', mb: 'mercedesbenz',
  cat: 'caterpillar', deere: 'johndeere', jd: 'johndeere', harley: 'harleydavidson', hd: 'harleydavidson',
  landrover: 'landrover', rangerover: 'landrover', volvotrucks: 'volvotrucks', case: 'case', caseih: 'case',
  caseconstruction: 'case', bmwmotorrad: 'bmwmotorrad', mini: 'mini', dodgeram: 'ram', navistar: 'international',
};

const llave = (s) => {
  const k = String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
  return ALIAS[k] || k;
};

function coincideMarca(fuente, marca) {
  if (!fuente.marcas.length) return 1;
  const m = llave(marca);
  if (!m) return 0.5;
  return fuente.marcas.some((x) => llave(x) === m) ? 3 : 0;
}

/**
 * Fuentes aplicables a una unidad, de más a menos útiles: primero las de su marca,
 * luego las verificadas, luego las generales.
 * @param {{tipo?: string, marca?: string}} unidad
 * @param {'catalogo'|'usados'|'nuevos'|'vin'} [clase]
 * @returns {Fuente[]}
 */
export function fuentesPara(unidad = {}, clase) {
  const tipo = unidad.tipo || 'auto';
  return FUENTES
    .filter((f) => (!clase || f.clase === clase) && f.tipos.includes(tipo))
    .map((f, i) => ({ f, i, p: coincideMarca(f, unidad.marca) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || Number(b.f.verificado) - Number(a.f.verificado) || a.i - b.i)
    .map((x) => x.f);
}

/** Adapta el número de parte al formato de dirección que exige cada sitio. */
export function formatearPN(pn, forma) {
  const limpio = String(pn || '').trim().toUpperCase().replace(/\s+/g, '');
  const pelado = limpio.replace(/[^A-Z0-9]/g, '');
  switch (forma) {
    case 'cinco': // Toyota, Lexus, Nissan: 5-5
      return (limpio.includes('-') ? limpio : pelado.length === 10 ? `${pelado.slice(0, 5)}-${pelado.slice(5)}` : pelado).toLowerCase();
    case 'honda': // Honda, Acura: 5-3-3
      return (limpio.includes('-') ? limpio : pelado.length === 11 ? `${pelado.slice(0, 5)}-${pelado.slice(5, 8)}-${pelado.slice(8)}` : pelado).toLowerCase();
    case 'sinGuion':
      return pelado.toLowerCase();
    case 'minus':
      return limpio.toLowerCase();
    default:
      return limpio;
  }
}

function enlaceEbay({ consulta, tipo, condicion, envioGratis }) {
  const p = new URLSearchParams();
  p.set('_nkw', consulta);
  p.set('_sacat', String(EBAY_CATEGORIA[tipo] || 6028));
  p.set('LH_ItemCondition', condicion === 'nuevo' ? '1000' : '3000');
  if (envioGratis) p.set('LH_FS', '1');
  p.set('LH_PrefLoc', '1');
  p.set('_sop', '15');
  p.set('_ipg', '60');
  return `https://www.ebay.com/sch/i.html?${p.toString()}`;
}

const google = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

/** Texto de búsqueda para una pieza cuando no hay número de parte. */
export function consultaPieza(rep, unidad = {}) {
  return [unidad.anio, unidad.marca, unidad.modelo, rep.nombreEn || rep.nombreEs].filter(Boolean).join(' ').trim();
}

/**
 * Enlaces de búsqueda listos para abrir para un repuesto.
 * @returns {Array<{id: string, nombre: string, url: string, nota: string, verificado: boolean}>}
 */
export function enlacesRepuesto(rep, unidad = {}, tipoCot = 'usados') {
  const tipo = unidad.tipo || 'auto';
  const pn = String(rep.oem || '').trim();
  const texto = consultaPieza(rep, unidad);
  const consulta = pn || texto;
  if (!consulta) return [];
  const salida = [];
  const agregar = (id, nombre, url, nota, verificado = false) => {
    if (url && !salida.some((s) => s.url === url)) salida.push({ id, nombre, url, nota, verificado });
  };

  if (tipoCot === 'usados') {
    agregar('ebay-fs', 'eBay · usado con envío gratis', enlaceEbay({ consulta, tipo, envioGratis: true }), 'Usados en EE.UU. con envío gratis, del más barato al más caro.');
    agregar('ebay-todos', 'eBay · todos los usados', enlaceEbay({ consulta, tipo, envioGratis: false }), 'Usados en EE.UU. ordenados por precio más envío.');
    if (pn && texto) agregar('ebay-nombre', 'eBay · por nombre', enlaceEbay({ consulta: texto, tipo, envioGratis: false }), 'Por año, modelo y nombre de la pieza, por si el aviso no trae el código.');
  } else {
    agregar('ebay-nuevo', 'eBay · nuevo', enlaceEbay({ consulta, tipo, condicion: 'nuevo', envioGratis: false }), 'Nuevos en EE.UU.; confirma que el vendedor sea un concesionario.');
  }

  for (const f of fuentesPara(unidad, tipoCot)) {
    if (f.pn === 'ebay') continue;
    if (f.pn && pn) {
      agregar(f.id, f.nombre, f.pn.replace('{PN}', encodeURIComponent(formatearPN(pn, f.forma))), f.nota, f.verificado);
    } else if (!f.pn && (f.id === 'carpart' || f.id === 'lkq' || f.oficial)) {
      agregar(f.id, f.nombre, f.url, f.nota, false);
    }
    if (salida.length >= 8) break;
  }

  const frase = pn ? `"${pn}"` : texto;
  agregar('google', 'Google', google(`${frase} ${tipoCot === 'usados' ? 'used OEM' : 'genuine OEM'}`), 'Búsqueda abierta por si aparece otro proveedor.');
  return salida;
}

/** Enlaces para identificar la unidad y abrir su catálogo de despiece. */
export function enlacesUnidad(unidad = {}, vin = '') {
  const v = String(vin || '').trim().toUpperCase();
  const salida = [];
  if (v.length === 17) {
    for (const f of fuentesPara(unidad, 'vin')) {
      salida.push({ id: f.id, nombre: f.nombre, url: f.vin ? f.vin.replace('{VIN}', encodeURIComponent(v)) : f.url, nota: f.nota, verificado: f.verificado });
    }
  }
  for (const f of fuentesPara(unidad, 'catalogo').slice(0, 4)) {
    salida.push({ id: f.id, nombre: f.nombre, url: f.vin && v.length === 17 ? f.vin.replace('{VIN}', encodeURIComponent(v)) : f.url, nota: f.nota, verificado: f.verificado });
  }
  const q = [unidad.anio, unidad.marca, unidad.modelo, 'OEM parts diagram'].filter(Boolean).join(' ');
  if (unidad.marca) salida.push({ id: 'google', nombre: 'Buscar diagramas en Google', url: google(q), nota: 'Búsqueda abierta de despieces originales.', verificado: false });
  return salida;
}

export const CLASES_FUENTE = [
  { id: 'catalogo', nombre: 'Catálogos y diagramas', nota: 'Para identificar el código OEM correcto (paso 4).' },
  { id: 'usados', nombre: 'Usados originales', nota: 'Cotización N.º 1: desarmaderos y mercados de usados.' },
  { id: 'nuevos', nombre: 'Nuevos originales', nota: 'Cotización N.º 2: tiendas oficiales y concesionarios.' },
  { id: 'vin', nombre: 'Decodificación de VIN', nota: 'Para confirmar las características de fábrica (paso 2).' },
];
