import { z } from 'zod';
import {
  hectareas as textoHectareas, areaHectareas, caja, CANTONES, FUENTES_BOSQUE, hectareasComunes, identificacionValida, leerGeometria, normalizar,
  PATRON_COORDENADA, ReglaIncumplida, revisarEvidencia, revisarPrecision, revisarTrazado, TENENCIAS, VARIEDADES,
  type ClaseDocumento, type FuenteBosque, type Geometria, type GeometriaEscrita, type Tenencia, type Variedad,
} from '@tendal/nucleo';
import { hoy, siguienteCodigo, type Contexto } from '../../plataforma/base.ts';
import { ErrorHttp, noExiste } from '../../plataforma/http.ts';
import { huellaDe, registrar } from '../../plataforma/registro.ts';

const texto = (max: number, que: string) => z.string().trim().min(1, `Escribe ${que}.`).max(max, 'El texto es demasiado largo.');
const claves = <T extends string>(o: Record<T, unknown>) => Object.keys(o) as [T, ...T[]];

export const DatosProductor = z.object({
  identificacion: z.string().trim().refine(identificacionValida, 'La cédula o el RUC no es válido.'),
  nombre: texto(120, 'el nombre del productor'),
  telefono: z.string().trim().max(20).regex(/^[\d\s+()-]*$/, 'El teléfono solo lleva números.').nullish().transform((v) => v || null),
  canton: z.enum(CANTONES, 'Elige el cantón.'),
  sector: texto(80, 'el recinto o sector'),
});

export const DatosFincaNueva = z.object({
  productorId: z.uuid('Elige el productor.'),
  nombre: texto(80, 'el nombre de la finca'),
  canton: z.enum(CANTONES, 'Elige el cantón.'),
  sector: texto(80, 'el recinto o sector'),
  variedad: z.enum(claves<Variedad>(VARIEDADES)),
  anioSiembra: z.number().int().min(1900).refine((a) => a <= Number(hoy().slice(0, 4)), 'El año de siembra no puede ser futuro.').nullish().transform((v) => v ?? null),
  hectareas: z.number('Indica cuántas hectáreas tiene.').positive('Indica cuántas hectáreas tiene.').max(5000, 'Revisa la superficie: es demasiado grande.'),
  tenencia: z.enum(claves<Tenencia>(TENENCIAS)).nullish().transform((v) => v ?? null),
  referenciaTenencia: z.string().trim().max(160).nullish().transform((v) => v || null),
});
export const DatosFincaEditada = DatosFincaNueva.omit({ productorId: true });

// Las coordenadas llegan como texto: un número de JSON pierde los ceros finales y con ellos la precisión medida.
const coordenada = z.string('Envía cada coordenada como texto, por ejemplo "-79.412345", para conservar sus decimales.')
  .trim().regex(PATRON_COORDENADA, 'Escribe la coordenada en grados decimales, como -79.412345.');
const posicion = z.tuple([coordenada, coordenada]);
export const DatosTrazado = z.object({
  geometria: z.discriminatedUnion('type', [
    z.object({ type: z.literal('Point'), coordinates: posicion }),
    z.object({ type: z.literal('Polygon'), coordinates: z.array(z.array(posicion).max(2000, 'El trazado tiene demasiados vértices.')).min(1).max(10) }),
  ]),
});

export const DatosRevisionBosque = z.object({
  resultado: z.enum(['SIN_DEFORESTACION', 'CON_DEFORESTACION', 'NO_CONCLUYENTE'], 'Elige el resultado.'),
  fuente: z.enum(claves<FuenteBosque>(FUENTES_BOSQUE), 'Elige la fuente.'),
  /** Fecha de la imagen o de la visita. Obligatoria para declarar que no hubo deforestación. */
  fechaEvidencia: z.union([z.literal('').transform(() => null), z.iso.date('Escribe una fecha válida.'), z.null()]).default(null),
  detalle: z.string().trim().min(10, 'Explica en qué te basaste (al menos 10 caracteres).').max(1000),
});

export async function crearProductor(c: Contexto, d: z.output<typeof DatosProductor>) {
  const codigo = await siguienteCodigo(c, 'P');
  const [p] = await c.sql<{ id: string }[]>`insert into productores ${c.sql({ ...d, codigo, organizacionId: c.org })} returning id`;
  await registrar(c, { tipo: 'productor.creado', entidad: 'productor', entidadId: p!.id, resumen: `Registró a ${d.nombre} (${codigo})`, datos: d });
  return { id: p!.id };
}

export async function editarProductor(c: Contexto, id: string, d: z.output<typeof DatosProductor>) {
  const [p] = await c.sql<{ codigo: string }[]>`update productores set ${c.sql(d)} where id = ${id} and organizacion_id = ${c.org} returning codigo`;
  if (!p) throw noExiste('a ese productor');
  await registrar(c, { tipo: 'productor.editado', entidad: 'productor', entidadId: id, resumen: `Actualizó los datos de ${d.nombre} (${p.codigo})`, datos: d });
}

export async function crearFinca(c: Contexto, d: z.output<typeof DatosFincaNueva>) {
  const [p] = await c.sql`select 1 from productores where id = ${d.productorId} and organizacion_id = ${c.org}`;
  if (!p) throw noExiste('a ese productor');
  const codigo = await siguienteCodigo(c, 'F');
  const [f] = await c.sql<{ id: string }[]>`insert into fincas ${c.sql({ ...d, codigo, organizacionId: c.org })} returning id`;
  await registrar(c, { tipo: 'finca.creada', entidad: 'finca', entidadId: f!.id, resumen: `Registró la finca ${d.nombre} (${codigo})`, datos: d });
  return { id: f!.id, codigo };
}

export async function editarFinca(c: Contexto, id: string, d: z.output<typeof DatosFincaEditada>) {
  const f = await bloquearFinca(c, id);
  // Con lindero trazado manda la medida del mapa, no la declarada.
  const hectareas = f.geometria?.type === 'Polygon' ? f.hectareas : d.hectareas;
  await c.sql`update fincas set ${c.sql({ ...d, hectareas })} where id = ${id}`;
  await registrar(c, { tipo: 'finca.editada', entidad: 'finca', entidadId: id, resumen: `Actualizó los datos de la finca ${f.codigo}`, datos: { ...d, hectareas } });
}

type FilaBloqueada = { id: string; codigo: string; hectareas: number; geometria: Geometria | null; versionTrazado: number };
export async function bloquearFinca(c: Contexto, id: string): Promise<FilaBloqueada> {
  const [f] = await c.sql<FilaBloqueada[]>`
    select id, codigo, hectareas, geometria, version_trazado from fincas where id = ${id} and organizacion_id = ${c.org} for update`;
  if (!f) throw noExiste('esa finca');
  return f;
}

/** Guarda el lindero, mide la finca y recalcula con qué vecinas se pisa. */
export async function trazarFinca(c: Contexto, id: string, d: { geometria: GeometriaEscrita }) {
  // La precisión se mira antes de pasar a números, que es cuando se perdería.
  const precision = revisarPrecision(d.geometria);
  if (precision) throw new ReglaIncumplida(precision.codigo, precision.mensaje);
  const geometria = normalizar(leerGeometria(d.geometria));
  const problema = revisarTrazado(geometria);
  if (problema) throw new ReglaIncumplida(problema.codigo, problema.mensaje);
  const f = await bloquearFinca(c, id);
  const hectareas = geometria.type === 'Polygon' ? Number(areaHectareas(geometria).toFixed(4)) : f.hectareas;
  const k = caja(geometria);
  await c.sql`
    update fincas set geometria = ${c.sql.json(geometria)}, hectareas = ${hectareas}, version_trazado = version_trazado + 1,
      oeste = ${k.oeste}, sur = ${k.sur}, este = ${k.este}, norte = ${k.norte}
    where id = ${id}`;
  await c.sql`delete from solapes where ${id} in (finca_a, finca_b)`;
  const cercanas = await c.sql<{ id: string; geometria: Geometria }[]>`
    select id, geometria from fincas
    where organizacion_id = ${c.org} and id <> ${id} and geometria is not null
      and oeste <= ${k.este} and este >= ${k.oeste} and sur <= ${k.norte} and norte >= ${k.sur}`;
  for (const v of cercanas) {
    const comunes = Number(hectareasComunes(geometria, v.geometria).toFixed(4));
    if (comunes <= 0) continue;
    const [a, b] = [id, v.id].sort() as [string, string];
    await c.sql`insert into solapes (organizacion_id, finca_a, finca_b, hectareas) values (${c.org}, ${a}, ${b}, ${comunes})`;
  }
  await registrar(c, {
    tipo: 'finca.trazada', entidad: 'finca', entidadId: id,
    resumen: `Trazó ${geometria.type === 'Polygon' ? `el lindero de ${textoHectareas(hectareas)}` : 'el punto'} de la finca ${f.codigo}`,
    datos: { version: f.versionTrazado + 1, hectareas, geometria },
  });
}

export async function revisarBosque(c: Contexto, id: string, d: z.output<typeof DatosRevisionBosque>) {
  revisarEvidencia(d, hoy(c.ahora));
  const f = await bloquearFinca(c, id);
  if (!f.geometria) throw new ReglaIncumplida('SIN_UBICACION', 'Primero ubica la finca en el mapa: la revisión se hace sobre ese lugar.');
  await c.sql`insert into revisiones_bosque ${c.sql({ ...d, organizacionId: c.org, fincaId: id, versionTrazado: f.versionTrazado, usuarioId: c.usuario.id, creadaEn: c.ahora })}`;
  const textos = { SIN_DEFORESTACION: 'sin deforestación', CON_DEFORESTACION: 'con deforestación', NO_CONCLUYENTE: 'no concluyente' };
  await registrar(c, { tipo: 'finca.revisada', entidad: 'finca', entidadId: id, resumen: `Revisión de bosque de ${f.codigo}: ${textos[d.resultado]}`, datos: { ...d, version: f.versionTrazado } });
}

const FIRMAS: [tipo: string, prueba: (b: Buffer) => boolean][] = [
  ['application/pdf', (b) => b.subarray(0, 5).toString('latin1') === '%PDF-'],
  ['image/png', (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))],
  ['image/jpeg', (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
];

/**
 * El tipo se decide por el contenido real del archivo, nunca por lo que declara el navegador.
 * La clase dice si es el documento de tenencia, el único que cuenta para habilitar la finca.
 */
export async function adjuntarDocumento(c: Contexto, id: string, nombre: string, contenido: Buffer, clase: ClaseDocumento = 'OTRO') {
  const tipoMime = FIRMAS.find(([, prueba]) => prueba(contenido))?.[0];
  if (!tipoMime) throw new ErrorHttp(415, 'ARCHIVO_NO_ADMITIDO', 'Adjunta un PDF, JPG o PNG.');
  const f = await bloquearFinca(c, id);
  const huella = huellaDe(contenido);
  const limpio = nombre.replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 120) || 'documento';
  const [doc] = await c.sql<{ id: string }[]>`
    insert into documentos (organizacion_id, finca_id, nombre, clase, tipo_mime, contenido, huella, usuario_id)
    values (${c.org}, ${id}, ${limpio}, ${clase}, ${tipoMime}, ${contenido}, ${huella}, ${c.usuario.id}) returning id`;
  const que = clase === 'TENENCIA' ? 'el documento de tenencia' : 'el documento';
  await registrar(c, { tipo: 'finca.documento', entidad: 'finca', entidadId: id, resumen: `Adjuntó ${que} "${limpio}" a la finca ${f.codigo}`, datos: { documento: doc!.id, clase, huella } });
  return { id: doc!.id };
}
