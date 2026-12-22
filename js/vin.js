// Validación y decodificación local del VIN (ISO 3779 / 49 CFR 565).
// No consulta internet: sirve para detectar errores de tipeo y contrastar el
// año y el fabricante contra lo registrado en el paso 1. La tabla WMI es
// referencial y cubre los fabricantes más comunes.

const VALOR = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const PESOS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

// Código de año (posición 10). El ciclo se repite cada 30 años.
const CODIGOS_ANIO = 'ABCDEFGHJKLMNPRSTVWXY123456789';

const REGIONES = [
  [/^[A-H]/, 'África'],
  [/^[J-R]/, 'Asia'],
  [/^[S-Z]/, 'Europa'],
  [/^[1-5]/, 'Norteamérica'],
  [/^[67]/, 'Oceanía'],
  [/^[89]/, 'Sudamérica'],
];

// País por los dos primeros caracteres (rangos ISO 3780 más usados).
const PAISES = [
  [/^[145]/, 'Estados Unidos'],
  [/^2/, 'Canadá'],
  [/^3[A-X]/, 'México'],
  [/^3[7-9]/, 'México'],
  [/^J/, 'Japón'],
  [/^K[L-R]/, 'Corea del Sur'],
  [/^L/, 'China'],
  [/^M[A-E]/, 'India'],
  [/^M[F-K]/, 'Indonesia'],
  [/^M[L-R]/, 'Tailandia'],
  [/^N[L-R]/, 'Turquía'],
  [/^P[L-R]/, 'Malasia'],
  [/^R[F-G]/, 'Taiwán'],
  [/^S[A-M]/, 'Reino Unido'],
  [/^S[N-T]/, 'Alemania'],
  [/^T[R-V]/, 'Hungría'],
  [/^T[M-P]/, 'República Checa'],
  [/^V[A-E]/, 'Austria'],
  [/^V[F-R]/, 'Francia'],
  [/^V[S-W]/, 'España'],
  [/^W/, 'Alemania'],
  [/^Y[S-W]/, 'Suecia'],
  [/^Y[F-K]/, 'Finlandia'],
  [/^Z[A-R]/, 'Italia'],
  [/^6/, 'Australia'],
  [/^8[A-E]/, 'Argentina'],
  [/^8[X-Z]/, 'Venezuela'],
  [/^9[A-E3-9]/, 'Brasil'],
  [/^9[F-J]/, 'Colombia'],
];

// Fabricantes por WMI. Se busca primero por 3 caracteres y luego por 2.
const WMI = {
  // Toyota / Lexus
  JT: 'Toyota (Japón)', JTH: 'Lexus (Japón)', JTJ: 'Lexus (Japón)',
  '2T1': 'Toyota (Canadá)', '2T3': 'Toyota (Canadá)', '4T1': 'Toyota (EE. UU.)', '4T3': 'Toyota (EE. UU.)',
  '4T4': 'Toyota (EE. UU.)', '5TD': 'Toyota (EE. UU.)', '5TF': 'Toyota (EE. UU.)', '5TE': 'Toyota (EE. UU.)',
  '5YF': 'Toyota (EE. UU.)', '3TM': 'Toyota (México)', MR0: 'Toyota (Tailandia)', MR2: 'Toyota (Tailandia)',
  '8AJ': 'Toyota (Argentina)', '9BR': 'Toyota (Brasil)', NMT: 'Toyota (Turquía)',
  // Honda / Acura
  JHM: 'Honda (Japón)', JHL: 'Honda (Japón)', JH4: 'Acura (Japón)', JH2: 'Honda motocicletas (Japón)',
  '1HG': 'Honda (EE. UU.)', '2HG': 'Honda (Canadá)', '2HK': 'Honda (Canadá)', '5FN': 'Honda (EE. UU.)',
  '5J6': 'Honda (EE. UU.)', '19X': 'Honda (EE. UU.)', '3HG': 'Honda (México)', '93H': 'Honda (Brasil)',
  MRH: 'Honda (Tailandia)', ME4: 'Honda motocicletas (India)', MLH: 'Honda motocicletas (Tailandia)',
  '9C2': 'Honda motocicletas (Brasil)',
  // Nissan / Infiniti
  JN1: 'Nissan (Japón)', JN6: 'Nissan (Japón)', JN8: 'Nissan (Japón)',
  '1N4': 'Nissan (EE. UU.)', '1N6': 'Nissan (EE. UU.)', '5N1': 'Nissan (EE. UU.)',
  '3N1': 'Nissan (México)', '3N6': 'Nissan (México)', '94D': 'Nissan (Brasil)',
  // Mazda, Mitsubishi, Subaru, Suzuki, Isuzu
  JM1: 'Mazda (Japón)', JM3: 'Mazda (Japón)', JMZ: 'Mazda (Japón)', '3MZ': 'Mazda (México)',
  JA3: 'Mitsubishi (Japón)', JA4: 'Mitsubishi (Japón)', JMB: 'Mitsubishi (Japón)', JMY: 'Mitsubishi (Japón)',
  MMB: 'Mitsubishi (Tailandia)', '4A3': 'Mitsubishi (EE. UU.)', '4A4': 'Mitsubishi (EE. UU.)',
  JF1: 'Subaru (Japón)', JF2: 'Subaru (Japón)', '4S3': 'Subaru (EE. UU.)', '4S4': 'Subaru (EE. UU.)',
  JS1: 'Suzuki motocicletas (Japón)', JS2: 'Suzuki (Japón)', JS3: 'Suzuki (Japón)', JSA: 'Suzuki (Japón)',
  MA3: 'Maruti Suzuki (India)',
  JAA: 'Isuzu (Japón)', JAL: 'Isuzu (Japón)', JAC: 'Isuzu (Japón)', MPA: 'Isuzu (Tailandia)',
  // Hyundai / Kia
  KMH: 'Hyundai (Corea del Sur)', KM8: 'Hyundai (Corea del Sur)', KMF: 'Hyundai comerciales (Corea del Sur)',
  '5NP': 'Hyundai (EE. UU.)', '5NM': 'Hyundai (EE. UU.)', MAL: 'Hyundai (India)',
  KNA: 'Kia (Corea del Sur)', KND: 'Kia (Corea del Sur)', '5XX': 'Kia (EE. UU.)', '5XY': 'Kia (EE. UU.)',
  '3KP': 'Kia (México)',
  // Ford / Lincoln
  '1FA': 'Ford (EE. UU.)', '1FM': 'Ford (EE. UU.)', '1FT': 'Ford camionetas (EE. UU.)', '1FD': 'Ford (EE. UU.)',
  '1FB': 'Ford (EE. UU.)', '1ZV': 'Ford (EE. UU.)', '2FM': 'Ford (Canadá)', '3FA': 'Ford (México)',
  WF0: 'Ford (Alemania)', '9BF': 'Ford (Brasil)', '8AF': 'Ford (Argentina)', MAJ: 'Ford (India)',
  '5LM': 'Lincoln (EE. UU.)',
  // General Motors
  '1G1': 'Chevrolet (EE. UU.)', '1GC': 'Chevrolet camionetas (EE. UU.)', '1GN': 'Chevrolet (EE. UU.)',
  '1GT': 'GMC (EE. UU.)', '1GK': 'GMC (EE. UU.)', '1G6': 'Cadillac (EE. UU.)', '1GY': 'Cadillac (EE. UU.)',
  '1G4': 'Buick (EE. UU.)', '2G1': 'Chevrolet (Canadá)', '3G1': 'Chevrolet (México)', '3GC': 'Chevrolet (México)',
  '3GN': 'Chevrolet (México)', '9BG': 'Chevrolet (Brasil)', '8AG': 'Chevrolet (Argentina)', KL1: 'Chevrolet / GM Corea',
  // Stellantis (Chrysler, Dodge, Jeep, Ram)
  '1C3': 'Chrysler (EE. UU.)', '1C4': 'Chrysler / Jeep / Dodge (EE. UU.)', '1C6': 'Ram (EE. UU.)',
  '2C3': 'Chrysler / Dodge (Canadá)', '2C4': 'Chrysler (Canadá)', '3C4': 'Chrysler / Jeep / Dodge (México)',
  '3C6': 'Ram (México)', '3D7': 'Dodge Ram (México)', '1D7': 'Dodge camionetas (EE. UU.)',
  '1J4': 'Jeep (EE. UU.)', '1J8': 'Jeep (EE. UU.)', '1B3': 'Dodge (EE. UU.)',
  // Grupo Volkswagen
  WVW: 'Volkswagen (Alemania)', WVG: 'Volkswagen (Alemania)', WV1: 'Volkswagen comerciales (Alemania)',
  WV2: 'Volkswagen comerciales (Alemania)', '3VW': 'Volkswagen (México)', '1VW': 'Volkswagen (EE. UU.)',
  '9BW': 'Volkswagen (Brasil)', '8AW': 'Volkswagen (Argentina)', WAU: 'Audi (Alemania)', WA1: 'Audi (Alemania)',
  TRU: 'Audi (Hungría)', WP0: 'Porsche (Alemania)', WP1: 'Porsche (Alemania)',
  // BMW / MINI
  WBA: 'BMW (Alemania)', WBS: 'BMW M (Alemania)', WBY: 'BMW i (Alemania)', '5UX': 'BMW (EE. UU.)',
  '4US': 'BMW (EE. UU.)', WB1: 'BMW Motorrad (Alemania)', WMW: 'MINI (Reino Unido)',
  // Mercedes-Benz
  WDB: 'Mercedes-Benz (Alemania)', WDC: 'Mercedes-Benz (Alemania)', WDD: 'Mercedes-Benz (Alemania)',
  WDF: 'Mercedes-Benz (Alemania)', W1K: 'Mercedes-Benz (Alemania)', W1N: 'Mercedes-Benz (Alemania)',
  '4JG': 'Mercedes-Benz (EE. UU.)', '55S': 'Mercedes-Benz (EE. UU.)',
  // Otros europeos
  YV1: 'Volvo (Suecia)', YV4: 'Volvo (Suecia)', YV2: 'Volvo camiones (Suecia)',
  SAL: 'Land Rover (Reino Unido)', SAJ: 'Jaguar (Reino Unido)',
  VF1: 'Renault (Francia)', VF3: 'Peugeot (Francia)', VF7: 'Citroën (Francia)',
  ZFA: 'Fiat (Italia)', '9BD': 'Fiat (Brasil)', ZAR: 'Alfa Romeo (Italia)', ZFF: 'Ferrari (Italia)',
  '5YJ': 'Tesla (EE. UU.)', '7SA': 'Tesla (EE. UU.)',
  // Motocicletas
  JYA: 'Yamaha motocicletas (Japón)', '9C6': 'Yamaha motocicletas (Brasil)', JKA: 'Kawasaki (Japón)',
  JKB: 'Kawasaki (Japón)', '1HD': 'Harley-Davidson (EE. UU.)', VBK: 'KTM (Austria)', ZDM: 'Ducati (Italia)',
  SMT: 'Triumph (Reino Unido)', MD2: 'Bajaj (India)',
  // Camiones
  '1FU': 'Freightliner (EE. UU.)', '1FV': 'Freightliner (EE. UU.)', '3AK': 'Freightliner (México)',
  '3AL': 'Freightliner (México)', '1XK': 'Kenworth (EE. UU.)', '1NK': 'Kenworth (EE. UU.)',
  '3WK': 'Kenworth (México)', '1XP': 'Peterbilt (EE. UU.)', '1NP': 'Peterbilt (EE. UU.)',
  '2NP': 'Peterbilt (Canadá)', '1HT': 'International (EE. UU.)', '1HS': 'International (EE. UU.)',
  '3HA': 'International (México)', '3HS': 'International (México)', '3HT': 'International (México)',
  '4V4': 'Volvo Trucks (EE. UU.)', '4V5': 'Volvo Trucks (EE. UU.)', '1M1': 'Mack (EE. UU.)',
  '1M2': 'Mack (EE. UU.)', '5PV': 'Hino (EE. UU.)', JHD: 'Hino (Japón)', JL6: 'Mitsubishi Fuso (Japón)',
  // Maquinaria (código de fabricante del PIN, ISO 10261)
  CAT: 'Caterpillar', KMT: 'Komatsu', JCB: 'JCB', VCE: 'Volvo Construction Equipment',
  HCM: 'Hitachi Construction Machinery', '1T0': 'John Deere', '1DW': 'John Deere', '1FF': 'John Deere',
};

export function normalizarVin(texto) {
  return String(texto || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function digitoVerificador(vin) {
  let suma = 0;
  for (let i = 0; i < 17; i++) {
    const c = vin[i];
    const v = /[0-9]/.test(c) ? Number(c) : VALOR[c];
    if (v === undefined) return null;
    suma += v * PESOS[i];
  }
  const r = suma % 11;
  return r === 10 ? 'X' : String(r);
}

/** Años posibles para el código de la posición 10 (ciclo de 30 años desde 1980). */
export function aniosPosibles(codigo, hasta = new Date().getFullYear() + 1) {
  const i = CODIGOS_ANIO.indexOf(codigo);
  if (i < 0) return [];
  const out = [];
  for (let a = 1980 + i; a <= hasta; a += 30) out.push(a);
  return out;
}

function buscar(tabla, texto) {
  for (const [re, nombre] of tabla) if (re.test(texto)) return nombre;
  return null;
}

/**
 * Analiza un VIN o número de serie.
 * @param {string} texto  lo que escribió la persona
 * @param {{tipo?: string, anio?: number|string, marca?: string}} unidad  datos del paso 1
 */
export function analizarVin(texto, unidad = {}) {
  const vin = normalizarVin(texto);
  const res = {
    vin,
    largo: vin.length,
    esVin17: false,
    valido: false,
    errores: [],
    avisos: [],
    segmentos: null,
    region: null, pais: null, fabricante: null,
    anios: [], anio: null,
    digito: null, digitoEsperado: null, digitoOk: null,
    planta: null, serie: null,
  };
  if (!vin) return res;

  const maquinaria = unidad.tipo === 'maquinaria';

  if (vin.length !== 17) {
    if (maquinaria || unidad.tipo === 'moto') {
      // Maquinaria y motos antiguas usan números de serie de largo libre.
      if (vin.length >= 5) {
        res.valido = true;
        res.avisos.push(`Número de serie de ${vin.length} caracteres. No es un VIN de 17, así que no se puede decodificar: verifica la placa de identificación.`);
        const w = WMI[vin.slice(0, 3)];
        if (w) res.fabricante = w;
      } else {
        res.errores.push('El número de serie es demasiado corto.');
      }
    } else {
      res.errores.push(`El VIN debe tener 17 caracteres y este tiene ${vin.length}.`);
    }
    return res;
  }

  res.esVin17 = true;
  const prohibidas = [...new Set(vin.split('').filter((c) => 'IOQ'.includes(c)))];
  if (prohibidas.length) {
    res.errores.push(`Un VIN no usa las letras I, O ni Q (aparece ${prohibidas.join(', ')}). Revisa si es 1 o 0.`);
  }

  const wmi = vin.slice(0, 3);
  res.segmentos = { wmi, vds: vin.slice(3, 8), verificador: vin[8], anio: vin[9], planta: vin[10], serie: vin.slice(11) };
  res.region = buscar(REGIONES, wmi);
  res.pais = buscar(PAISES, wmi);
  res.fabricante = WMI[wmi] || WMI[wmi.slice(0, 2)] || null;
  res.planta = vin[10];
  res.serie = vin.slice(11);

  // Dígito verificador (posición 9). Obligatorio en Norteamérica.
  res.digito = vin[8];
  res.digitoEsperado = prohibidas.length ? null : digitoVerificador(vin);
  if (res.digitoEsperado !== null) {
    res.digitoOk = res.digito === res.digitoEsperado;
    if (!res.digitoOk) {
      const na = /^[1-5]/.test(vin);
      if (maquinaria) {
        res.avisos.push('El PIN de maquinaria no siempre usa dígito verificador: confirma el número contra la placa.');
      } else if (na) {
        res.errores.push(`El dígito verificador no coincide (posición 9: se lee ${res.digito}, se esperaba ${res.digitoEsperado}). Suele ser un error de tipeo.`);
      } else {
        res.avisos.push(`El dígito verificador no coincide (se lee ${res.digito}, se esperaba ${res.digitoEsperado}). Fuera de Norteamérica no es obligatorio, pero revisa el número.`);
      }
    }
  }

  // Año modelo (posición 10).
  if (!maquinaria) {
    res.anios = aniosPosibles(vin[9]);
    if (!res.anios.length) {
      res.avisos.push(`La posición 10 (${vin[9]}) no corresponde a un código de año. Algunos mercados no codifican el año en el VIN.`);
    } else {
      const declarado = Number(unidad.anio) || null;
      // En vehículos livianos de Norteamérica la posición 7 distingue el ciclo:
      // numérica = 1980–2009, letra = 2010–2039.
      let elegido = null;
      if (/^[1-5]/.test(vin) && res.anios.length > 1) {
        const nuevo = /[A-Z]/.test(vin[6]);
        elegido = res.anios.find((a) => (nuevo ? a >= 2010 : a < 2010)) || null;
      }
      if (!elegido && declarado) {
        elegido = res.anios.reduce((m, a) => (Math.abs(a - declarado) < Math.abs(m - declarado) ? a : m), res.anios[0]);
      }
      res.anio = elegido || res.anios[res.anios.length - 1];
      if (declarado && !res.anios.includes(declarado)) {
        res.avisos.push(`El VIN indica año modelo ${res.anios.join(' o ')}, pero en el paso 1 se registró ${declarado}.`);
      }
    }
  }

  // Marca declarada contra el fabricante del WMI.
  if (res.fabricante && unidad.marca) {
    const m = String(unidad.marca).trim().toLowerCase();
    const f = res.fabricante.toLowerCase();
    const grupos = [
      ['toyota', 'lexus', 'scion'], ['honda', 'acura'], ['nissan', 'infiniti', 'datsun'],
      ['hyundai', 'genesis'], ['ford', 'lincoln', 'mercury'],
      ['chevrolet', 'gmc', 'buick', 'cadillac', 'gm'], ['chrysler', 'dodge', 'jeep', 'ram'],
      ['volkswagen', 'vw'], ['bmw', 'mini'], ['mercedes', 'mercedes-benz', 'benz'],
      ['caterpillar', 'cat'], ['john deere', 'deere'], ['international', 'navistar'],
    ];
    const alias = grupos.find((g) => g.some((x) => m.includes(x))) || [m];
    if (m && !alias.some((x) => f.includes(x))) {
      res.avisos.push(`El prefijo ${wmi} corresponde a ${res.fabricante}, y en el paso 1 se registró la marca ${unidad.marca}.`);
    }
  }

  res.valido = res.errores.length === 0;
  return res;
}
