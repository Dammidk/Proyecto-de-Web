/**
 * Datos de demostración: una asociación ficticia con una campaña en marcha.
 * Recorre los mismos casos de uso que la aplicación, día por día, así que todo cuadra:
 * masa, cupos, precios e historial. Personas, fincas y precios son inventados.
 */
import { randomUUID } from 'node:crypto';
import { areaHectareas, completarCedula, escribirGeometria, POLITICA_INICIAL, TENENCIAS, type AnalisisCalidad, type GeometriaPoligono, type PuertoDeDestino, type PuertoDeSalida, type Rol, type Variedad } from '@tendal/nucleo';
import { crearOrganizacion } from '../contextos/acceso/casos.ts';
import { pagar, recibir } from '../contextos/acopio/casos.ts';
import { mezclarLotes, registrarMerma, secarLote } from '../contextos/bodega/casos.ts';
import { cargarLote, cerrarEmbarque, crearEmbarque } from '../contextos/embarques/casos.ts';
import { confirmarEntrega, despacharEmbarque, reportarHito } from '../contextos/embarques/viaje.ts';
import { adjuntarDocumento, crearFinca, crearProductor, revisarBosque, trazarFinca } from '../contextos/origen/casos.ts';
import { conectar, hoy, type Contexto } from '../plataforma/base.ts';
import { leerConfiguracion } from '../plataforma/configuracion.ts';
import { migrar } from '../plataforma/migrar.ts';
import { registrar } from '../plataforma/registro.ts';
import { cifrarClave } from '../plataforma/sesion.ts';

const base = conectar(leerConfiguracion().BASE_DE_DATOS, 2);
if (process.argv.includes('--reiniciar')) {
  const [t] = await base<{ existe: boolean }[]>`select to_regclass('public.usuarios') is not null as existe`;
  const [reales] = t!.existe ? await base<{ n: number }[]>`select count(*) as n from organizaciones o where not exists (select 1 from usuarios u where u.organizacion_id = o.id and u.correo = 'gerencia@demo.tendal.ec')` : [];
  if (reales && reales.n > 0) {
    console.error('Esta base tiene organizaciones que no son de demostración. No se borró nada.');
    process.exit(1);
  }
  await base.unsafe('drop schema public cascade; create schema public');
}
await migrar(base);
const [hay] = await base<{ n: number }[]>`select count(*) as n from organizaciones`;
if (hay!.n > 0) {
  console.error('La base ya tiene datos. Para borrarla y empezar de cero: npm run demo -- --reiniciar');
  process.exit(1);
}

let semilla = 20261218;
const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
const entre = (a: number, b: number) => a + azar() * (b - a);
const entero = (a: number, b: number) => Math.floor(entre(a, b + 1));
const elegir = <T>(lista: readonly T[]): T => lista[Math.floor(azar() * lista.length)]!;

const DIA = 86_400_000;
const HORA = 3_600_000;
const fin = new Date();
const ultimoDia = 82;
/** Medianoche de hoy en Ecuador, cinco horas detrás de UTC. La campaña termina hoy, sea la hora que sea. */
const medianoche = Math.floor((fin.getTime() - 5 * HORA) / DIA) * DIA + 5 * HORA;
const momento = (dia: number, hora: number) => new Date(medianoche + (dia - ultimoDia) * DIA + hora * HORA);

// La misma para los seis usuarios y en cada carga, para enseñar la demostración sin buscarla.
// Si la demostración queda a la vista de otros, cámbiala con CLAVE_DEMO.
const clave = process.env.CLAVE_DEMO || 'Tendal-Demo-2026';
const { organizacionId: org, usuarioId } = await crearOrganizacion(base, {
  organizacion: 'Asociación Cacaotera Río Viche', canton: 'Quinindé', nombre: 'Marlene Cedeño', correo: 'gerencia@demo.tendal.ec', clave,
}, momento(0, 7));
const equipo: Record<Rol, { id: string; nombre: string; rol: Rol }> = { GERENCIA: { id: usuarioId, nombre: 'Marlene Cedeño', rol: 'GERENCIA' } } as never;
const claveHash = await cifrarClave(clave);
for (const [rol, nombre] of [['CAMPO', 'Wilson Angulo'], ['ACOPIO', 'Yadira Mina'], ['CAJA', 'Lorena Perea'], ['BODEGA', 'Segundo Quiñónez'], ['CONSULTA', 'Paola Intriago']] as const) {
  // Consulta es una certificadora de visita: su acceso termina solo.
  const accesoHasta = rol === 'CONSULTA' ? hoy(new Date(fin.getTime() + 45 * DIA)) : null;
  const [u] = await base<{ id: string }[]>`insert into usuarios ${base({ organizacionId: org, nombre, correo: `${rol.toLowerCase()}@demo.tendal.ec`, claveHash, rol, accesoHasta, creadoEn: momento(0, 8) })} returning id`;
  equipo[rol] = { id: u!.id, nombre, rol };
}
const politica = POLITICA_INICIAL;
/** El reloj de la demostración solo avanza: así el historial queda en orden, como en la vida real. */
let reloj = momento(0, 0).getTime();
const como = <T>(rol: Rol, cuando: Date, caso: (c: Contexto) => Promise<T>) => {
  reloj = Math.min(Math.max(cuando.getTime(), reloj + 60_000), fin.getTime());
  return base.begin((sql) => caso({ sql, org, politica, usuario: equipo[rol], ahora: new Date(reloj) })) as Promise<T>;
};
/** Tareas para un día posterior, como cerrar hoy el embarque que se armó ayer. */
let agenda: { dia: number; hacer: (dia: number) => Promise<unknown> }[] = [];

// Precios semanales -----------------------------------------------------------------------------
const PRECIOS: Record<Variedad, [seco: number, baba: number]> = { NACIONAL: [19_200, 6_900], CCN51: [17_600, 6_300], MIXTO: [17_900, 6_400] };
async function fijarPrecios(dia: number) {
  const factor = 1 + 0.05 * Math.sin(dia / 13) + entre(-0.012, 0.012);
  for (const variedad of ['NACIONAL', 'CCN51', 'MIXTO'] as const) for (const [i, estado] of (['SECO', 'BABA'] as const).entries()) {
    const centavosQuintal = Math.round((PRECIOS[variedad][i]! * factor) / 50) * 50;
    const desde = hoy(momento(dia, 7));
    await como('GERENCIA', momento(dia, 7), async (c) => {
      const [p] = await c.sql<{ id: string }[]>`insert into precios ${c.sql({ organizacionId: org, variedad, estado, centavosQuintal, desde })} returning id`;
      await registrar(c, { tipo: 'precio.fijado', entidad: 'precio', entidadId: p!.id, resumen: `Fijó ${variedad === 'CCN51' ? 'CCN-51' : variedad === 'MIXTO' ? 'Mixto' : 'Nacional'} ${estado === 'SECO' ? 'seco' : 'en baba'} a $${(centavosQuintal / 100).toFixed(2)} el quintal`, datos: { centavosQuintal, desde } });
    });
  }
}
await fijarPrecios(0);

// Productores y fincas --------------------------------------------------------------------------
const NOMBRES = ['Rosa Quiñónez', 'Ángel Caicedo', 'Nelly Bone', 'Jacinto Valencia', 'Carmen Preciado', 'Holger Zambrano', 'Digna Estupiñán', 'Luis Bautista',
  'Mercedes Ayoví', 'Ramón Cagua', 'Blanca Rosero', 'Eugenio Tenorio', 'Gladys Olaya', 'Vicente Moreira', 'Tania Nazareno', 'Oswaldo Cheme',
  'Fanny Cortez', 'Manuel Batioja', 'Lidia Loor', 'Pedro Arroyo', 'Irma Castillo', 'Fausto Vera', 'Janeth Montaño', 'Alcides Mera', 'Norma Klinger', 'Byron Gruezo'];
const ZONAS = [
  { canton: 'Quinindé', sector: 'Viche', lon: -79.545, lat: 0.655 }, { canton: 'Quinindé', sector: 'La Unión', lon: -79.415, lat: 0.215 },
  { canton: 'Quinindé', sector: 'Cube', lon: -79.6, lat: 0.43 }, { canton: 'Quinindé', sector: 'Malimpia', lon: -79.38, lat: 0.38 },
  { canton: 'Esmeraldas', sector: 'Majua', lon: -79.5, lat: 0.735 }, { canton: 'Rioverde', sector: 'Chontaduro', lon: -79.33, lat: 0.93 },
] as const;
const APODOS = ['La Esperanza', 'El Guayacán', 'San José', 'Los Laureles', 'Santa Rosa', 'El Progreso', 'La Palma', 'Dos Esteros', 'El Porvenir', 'La Fortuna', 'San Vicente', 'El Mirador',
  'Las Delicias', 'Nueva Vida', 'El Recuerdo', 'La Envidia', 'Buenos Aires', 'El Ceibo', 'La Colina', 'Agua Clara'];

/** Contorno irregular alrededor de un centro. Al girar siempre en el mismo sentido, nunca se cruza. */
function contorno(lon: number, lat: number, hectareas: number): GeometriaPoligono {
  const n = entero(7, 11);
  const radio = Math.sqrt((hectareas * 10_000) / Math.PI) / 111_000;
  const fase = azar() * 6.28;
  const puntos = Array.from({ length: n }, (_, i) => {
    const angulo = fase + ((i + entre(-0.25, 0.25)) / n) * 2 * Math.PI;
    const r = radio * entre(0.78, 1.22);
    return [lon + r * Math.cos(angulo) * 1.15, lat + (r * Math.sin(angulo)) / 1.15] as [number, number];
  });
  const g: GeometriaPoligono = { type: 'Polygon', coordinates: [[...puntos, puntos[0]!]] };
  const escala = Math.sqrt(hectareas / areaHectareas(g));
  return { type: 'Polygon', coordinates: [g.coordinates[0]!.map(([x, y]) => [lon + (x - lon) * escala, lat + (y - lat) * escala])] };
}

type Finca = { id: string; codigo: string; variedad: Variedad; hectareas: number; buena: boolean; peso: number };
const fincas: Finca[] = [];
const ocupados: [number, number][] = [];
/** Un PDF de una página, para que la ficha tenga un documento de tenencia que se pueda abrir. Es tan inventado como todo lo demás. */
function pdfDeDemostracion(lineas: string[]): Buffer {
  const texto = lineas.map((l, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 60 ${760 - i * 24} Td (${l.replace(/[\\()]/g, '\\$&')}) Tj ET`).join('\n');
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${Buffer.byteLength(texto, 'latin1')} >>\nstream\n${texto}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const inicios = objetos.map((o, i) => {
    const inicio = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return inicio;
  });
  const indice = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${inicios.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

function lugarLibre(zona: (typeof ZONAS)[number]): [number, number] {
  for (;;) {
    const p: [number, number] = [zona.lon + entre(-0.017, 0.017), zona.lat + entre(-0.017, 0.017)];
    if (ocupados.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > 0.0048)) { ocupados.push(p); return p; }
  }
}
let previo: { lon: number; lat: number; hectareas: number } | null = null;
for (const [i, nombre] of NOMBRES.entries()) {
  const zona = ZONAS[i % ZONAS.length]!;
  const productor = await como('CAMPO', momento(1 + Math.floor(i / 5), 8 + (i % 5)), (c) => crearProductor(c, {
    identificacion: completarCedula(`08${String(entero(0, 5))}${String(entero(100_000, 999_999))}`), nombre,
    telefono: `09${entero(80, 99)}${String(entero(100_000, 999_999))}`, canton: zona.canton, sector: zona.sector,
  }));
  for (let k = 0; k < (i % 3 === 0 ? 2 : 1); k++) {
    const n = fincas.length;
    const ahora = momento(1 + Math.floor(i / 5), 8 + (i % 5) + 0.3 * (k + 1));
    const hectareas = n === 4 ? 1.1 : Number(entre(2.2, 8.5).toFixed(2));
    const variedad: Variedad = n % 4 === 3 ? 'CCN51' : n % 11 === 10 ? 'MIXTO' : 'NACIONAL';
    const sinTenencia = n === 12;
    const tenencia = sinTenencia ? null : elegir(['ESCRITURA', 'ADJUDICACION', 'POSESION'] as const);
    const referenciaTenencia = sinTenencia ? null : `Trámite ${entero(1000, 9999)}-${entero(2004, 2022)}`;
    const f = await como('CAMPO', ahora, (c) => crearFinca(c, {
      productorId: productor.id, nombre: APODOS[n % APODOS.length]!, canton: zona.canton, sector: zona.sector, variedad, anioSiembra: entero(1994, 2017), hectareas,
      tenencia, referenciaTenencia,
    }));
    if (tenencia) {
      const pdf = pdfDeDemostracion([
        'Documento de demostración', `${TENENCIAS[tenencia]}: ${referenciaTenencia}`, `Finca ${f.codigo}, ${zona.sector}, ${zona.canton}`, `A nombre de ${nombre}`,
        'Datos inventados para probar Tendal. No tiene valor legal.',
      ]);
      await como('CAMPO', ahora, (c) => adjuntarDocumento(c, f.id, `tenencia-${f.codigo}.pdf`, pdf, 'TENENCIA'));
    }
    let [lon, lat] = lugarLibre(zona);
    // Una finca queda pisando a la anterior, para mostrar el conflicto de linderos.
    if (n === 20 && previo) [lon, lat] = [previo.lon + Math.sqrt(previo.hectareas) * 0.00055, previo.lat];
    const soloPunto = n === 7;
    if (n !== 27) {
      const geometria = escribirGeometria(soloPunto ? { type: 'Point', coordinates: [lon, lat] } : contorno(lon, lat, hectareas));
      await como('CAMPO', ahora, (c) => trazarFinca(c, f.id, { geometria }));
      if (n !== 15) {
        // La visita fue el día anterior a registrarla; la imagen satelital más reciente, de unas semanas antes.
        const visita = n % 5 === 0;
        const fechaEvidencia = hoy(new Date(ahora.getTime() + (visita ? 1 : -(10 + (n % 4) * 9)) * DIA));
        await como('CAMPO', new Date(ahora.getTime() + 2 * DIA), (c) => revisarBosque(c, f.id, n === 30
          ? { resultado: 'CON_DEFORESTACION', fuente: 'SATELITE', fechaEvidencia, detalle: 'Claro de unas 0,8 ha abierto en 2022 dentro del lindero.' }
          : { resultado: 'SIN_DEFORESTACION', fuente: visita ? 'VISITA' : 'SATELITE', fechaEvidencia, detalle: visita ? 'Recorrido del lindero. Plantación adulta con sombra de laurel y guayacán.' : 'Serie de imágenes de 2018 a 2026 sin pérdida de cobertura arbórea.' }));
      }
    }
    const buena = ![7, 12, 15, 19, 20, 27, 30].includes(n);
    fincas.push({ id: f.id, codigo: f.codigo, variedad, hectareas, buena, peso: n === 4 ? 0 : hectareas * (buena ? 1 : 0.35) });
    if (n === 19) previo = { lon, lat, hectareas };
  }
}

// Campaña, día por día --------------------------------------------------------------------------
type LoteVivo = { id: string; dia: number; kilos: number; variedad: Variedad; buena: boolean };
let enBaba: LoteVivo[] = [];
let secos: LoteVivo[] = [];
const porPagar: { id: string; dia: number }[] = [];
const total = fincas.reduce((s, f) => s + f.peso, 0);
const sortear = (): Finca => {
  let punto = azar() * total;
  return fincas.find((f) => (punto -= f.peso) <= 0) ?? fincas[0]!;
};
const analizar = (): AnalisisCalidad => {
  const fermentados = entero(64, 88);
  const mohosos = elegir([0, 0, 1, 1, 2]);
  const violetas = Math.round((100 - fermentados - mohosos) * entre(0.55, 0.8));
  return {
    humedad: Number(entre(6.4, 9.2).toFixed(1)), fermentados, violetas, pizarrosos: 100 - fermentados - mohosos - violetas, mohosos,
    defectuosos: elegir([0.2, 0.4, 0.5, 0.8, 1.2]), materialExtrano: elegir([0.3, 0.5, 0.6, 0.9, 1.4]), infestado: false,
  };
};

async function comprar(f: Finca, dia: number, hora: number, kilosFijos?: number, motivo?: string) {
  const baba = !kilosFijos && azar() < 0.45;
  const neto = kilosFijos ?? (baba ? entre(260, 820) : entre(90, 420));
  const sacos = Math.ceil(neto / (baba ? 55 : 62));
  const taraKg = Number((sacos * 0.7).toFixed(1));
  const abiertos = baba ? enBaba.filter((l) => dia - l.dia <= 1) : secos.filter((l) => dia - l.dia <= 6);
  const lote = abiertos.find((l) => l.variedad === f.variedad && l.buena === f.buena);
  const r = await como(motivo ? 'GERENCIA' : 'ACOPIO', momento(dia, hora), (c) => recibir(c, {
    id: randomUUID(), fincaId: f.id, loteId: lote?.id ?? null, estadoGrano: baba ? 'BABA' : 'SECO', sacos,
    brutoKg: Number((neto + taraKg).toFixed(1)), taraKg, analisis: baba ? null : analizar(), motivoExcesoCupo: motivo ?? null,
  }));
  const [d] = await base<{ loteId: string; netoG: number }[]>`select lote_id, neto_g from recepciones where id = ${r.id}`;
  if (lote) lote.kilos += d!.netoG / 1000;
  else (baba ? enBaba : secos).push({ id: d!.loteId, dia, kilos: d!.netoG / 1000, variedad: f.variedad, buena: f.buena });
  porPagar.push({ id: r.id, dia });
}
const humedadDe = async (id: string) => (await base<{ humedad: number | null; saldoG: number }[]>`select humedad, saldo_g from lotes where id = ${id}`)[0]!;

/** Seca lo que haga falta, junta lotes europeos de la misma variedad y arma un embarque. */
/** Días después del despacho en que pasa cada cosa. Lo que cae más allá de hoy todavía no ocurre. */
type Salida = {
  contenedor: string; puertoSalida: PuertoDeSalida; puertoDestino: PuertoDeDestino; buque: string;
  hitos: [dias: number, hora: number, etapa: 'PUERTO' | 'ZARPE' | 'ARRIBO' | 'NOVEDAD', nota?: string][];
  entrega?: { dias: number; nombre: string; merma: number };
};
async function embarcar(dia: number, variedad: Variedad, datos: { comprador: string; paisDestino: string; contrato: string }, salida?: Salida) {
  const listos = secos.filter((l) => l.variedad === variedad && l.buena);
  secos = secos.filter((l) => !listos.includes(l));
  const mezcla = await como('BODEGA', momento(dia, 17.2), (c) => mezclarLotes(c, { lotes: listos.map((l) => l.id), ubicacion: 'Bodega 1' }));
  let id = mezcla.id;
  const { humedad, saldoG } = await humedadDe(id);
  if (humedad! > 7) {
    const kilos = Number(((saldoG / 1000) * ((100 - humedad!) / (100 - 6.8)) - 2).toFixed(1));
    id = (await como('BODEGA', momento(dia, 17.4), (c) => secarLote(c, id, { kilos, humedad: 6.8, ubicacion: 'Bodega 1' }))).id;
  }
  const kilos = Number(((await humedadDe(id)).saldoG / 1000).toFixed(1));
  const carga = Number((kilos * 0.94).toFixed(1));
  secos.push({ id, dia: dia - 60, kilos: kilos - carga, variedad, buena: true });
  agenda.push({ dia: dia + 1, hacer: async (d) => {
    const e = await como('BODEGA', momento(d, 17.2), (c) => crearEmbarque(c, { destino: 'UE', ...datos }));
    await como('BODEGA', momento(d, 17.4), (c) => cargarLote(c, e.id, { loteId: id, kilos: carga }));
    await como('GERENCIA', momento(d, 17.8), (c) => cerrarEmbarque(c, e.id));
    if (salida) agenda.push({ dia: d + 1, hacer: async (x) => {
      const { contenedor, puertoSalida, puertoDestino, buque, hitos, entrega } = salida;
      const { codigoEntrega } = await como('BODEGA', momento(x, 17.5), (c) => despacharEmbarque(c, e.id, { contenedor, referenciaDds: null, puertoSalida, puertoDestino }));
      for (const [dias, hora, etapa, nota] of hitos) {
        agenda.push({ dia: x + dias, hacer: (y) => como('BODEGA', momento(y, hora), (c) => reportarHito(c, e.id, { etapa, ocurridoEn: c.ahora, lugar: null, nota: nota ?? null, buque: etapa === 'ZARPE' ? buque : null })) });
      }
      if (entrega) agenda.push({ dia: x + entrega.dias, hacer: (y) => como('CONSULTA', momento(y, 9), (c) => confirmarEntrega(c, e.id, { codigo: codigoEntrega, nombre: entrega.nombre, kilos: Number((carga * (1 - entrega.merma)).toFixed(1)), observacion: null })) });
    } });
  } });
}

/** Un día de descanso por semana, siempre en el mismo punto de la campaña y no en el domingo del calendario:
    así la demostración sale con los mismos códigos cualquier día que se cargue. */
const descanso = (dia: number) => dia % 7 === 4;
const pequena = fincas[4]!;
for (let dia = 8; dia <= ultimoDia; dia++) {
  if (descanso(dia)) continue;
  if (dia % 7 === 0) await fijarPrecios(dia);
  const esHoy = dia === ultimoDia;

  for (const l of enBaba.filter((x) => dia - x.dia >= 7)) {
    const kilos = Number((l.kilos * entre(0.365, 0.395)).toFixed(1));
    const seco = await como('BODEGA', momento(dia, 7.5), (c) => secarLote(c, l.id, { kilos, humedad: Number(entre(6.5, 7.6).toFixed(1)), ubicacion: 'Tendal 2' }));
    secos.push({ ...l, id: seco.id, kilos, dia: dia - 10 });
  }
  enBaba = enBaba.filter((x) => dia - x.dia < 7);

  // El grano seco que llegó húmedo se junta por clase y vuelve al tendal.
  for (const l of secos.filter((x) => dia - x.dia >= 8 && dia - x.dia < 40)) {
    const { humedad, saldoG } = await humedadDe(l.id);
    if (humedad === null || humedad <= 7 || saldoG < 20_000) continue;
    const kilos = Number(((saldoG / 1000) * ((100 - humedad) / (100 - 6.6)) - 0.4).toFixed(1));
    const seco = await como('BODEGA', momento(dia, 7.8), (c) => secarLote(c, l.id, { kilos, humedad: 6.6, ubicacion: 'Tendal 1' }));
    Object.assign(l, { id: seco.id, kilos });
  }

  const compras = esHoy ? 3 : entero(2, 5);
  for (let i = 0; i < compras; i++) await comprar(sortear(), dia, 8 + i * 1.6 + azar());
  if (dia === 14) await comprar(pequena, dia, 14, entre(215, 235));
  if (dia === 66) await comprar(pequena, dia, 14, 260, 'Incluye cosecha represada de septiembre, comprobada en visita del 2 de diciembre.');

  for (const [i, p] of porPagar.filter((x) => dia - x.dia >= 3).entries()) {
    await como('CAJA', momento(dia, 16 + i * 0.08), (c) => pagar(c, p.id, azar() < 0.4 ? { metodo: 'TRANSFERENCIA', referencia: String(entero(1_000_000, 9_999_999)) } : { metodo: 'EFECTIVO', referencia: null }));
    porPagar.splice(porPagar.indexOf(p), 1);
  }
  if (dia === 36) await embarcar(dia, 'NACIONAL', { comprador: 'Chocolaterie Val-Dumont', paisDestino: 'Bélgica', contrato: 'CD-2026-041' }, {
    contenedor: 'MSKU 704218-3', puertoSalida: 'GUAYAQUIL', puertoDestino: 'AMBERES', buque: 'Andes Horizon',
    hitos: [[1, 18, 'PUERTO'], [3, 18.2, 'ZARPE'], [24, 18.1, 'ARRIBO'], [25, 18.3, 'NOVEDAD', 'La aduana revisó los documentos y liberó la carga el mismo día.']], entrega: { dias: 27, nombre: 'Elise Dumont', merma: 0.0024 },
  });
  if (dia === 45 && secos[0]) await como('BODEGA', momento(dia, 17), (c) => registrarMerma(c, secos[0]!.id, { kilos: 3.4, motivo: 'Limpieza de granza y polvo' }));
  if (dia === 57) await embarcar(dia, 'NACIONAL', { comprador: 'Grachtkade Cacao', paisDestino: 'Países Bajos', contrato: 'GC-1188' }, {
    contenedor: 'TCLU 381940-6', puertoSalida: 'POSORJA', puertoDestino: 'ROTERDAM', buque: 'Pacific Ceibo',
    hitos: [[1, 18, 'PUERTO'], [5, 18.2, 'ZARPE'], [12, 18.1, 'NOVEDAD', 'El buque esperó dos días su turno en el canal de Panamá. Se calcula la misma fecha de llegada.']],
  });
  if (dia === 71) await embarcar(dia, 'CCN51', { comprador: 'Elbtal Kakaokontor', paisDestino: 'Alemania', contrato: 'EK-26-307' });

  const tareas = agenda.filter((x) => x.dia <= dia);
  agenda = agenda.filter((x) => x.dia > dia);
  for (const tarea of tareas) await tarea.hacer(dia);
}

// Cierre: queda un embarque a medio preparar y, con él abierto, llega una alerta sobre una finca que ya exportó.
const borrador = await como('BODEGA', momento(ultimoDia, 13), (c) => crearEmbarque(c, { destino: 'UE', comprador: 'Maison Vauclaire Cacao', paisDestino: null, contrato: null }));
const disponibles = secos.filter((l) => l.variedad === 'NACIONAL' && l.buena).sort((x, y) => y.kilos - x.kilos).slice(0, 3);
for (const l of disponibles) await como('BODEGA', momento(ultimoDia, 13.2), async (c) => cargarLote(c, borrador.id, { loteId: l.id, kilos: (await humedadDe(l.id)).saldoG / 1000 }));
const [alcanzada] = await base<{ id: string }[]>`
  select r.finca_id as id from composicion_embarques x join recepciones r on r.id = x.recepcion_id join embarques e on e.id = x.embarque_id
  where e.codigo in ('E-0002', 'E-0004') group by r.finca_id having count(distinct e.id) = 2 order by min(x.gramos) limit 1`;
await como('CAMPO', momento(ultimoDia, 14), (c) => revisarBosque(c, alcanzada!.id, {
  resultado: 'NO_CONCLUYENTE', fuente: 'SATELITE', fechaEvidencia: hoy(momento(ultimoDia - 3, 10)), detalle: 'La imagen de noviembre muestra un claro en el borde norte. Puede ser renovación de cacao viejo: falta visita.',
}));

const [r] = await base<Record<string, number>[]>`select (select count(*) from fincas) as fincas, (select count(*) from recepciones) as compras, (select count(*) from lotes) as lotes, (select count(*) from eventos) as eventos`;
console.log(`Demostración lista: ${r!.fincas} fincas, ${r!.compras} compras, ${r!.lotes} lotes y ${r!.eventos} registros.`);
console.log(`Entra con gerencia@demo.tendal.ec, campo@, acopio@, caja@, bodega@ o consulta@demo.tendal.ec. Contraseña: ${clave}`);
await base.end();
