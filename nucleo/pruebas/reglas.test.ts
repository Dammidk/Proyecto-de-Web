import { describe, expect, it } from 'vitest';
import {
  aGramos, aptaPara, areaHectareas, campanaDe, canonico, cedulaValida, CLAVES_DESTINO, clasificar, completarCedula, comprobarMezcla,
  cupoDeFinca, escribirGeometria, estaRetenido, etapaDeLote, evaluarCupo, evaluarFinca, exigeOrigen, extraer, FECHA_DE_CORTE, geojsonEuropeo,
  geometriaDeGeojson, geometriaEnJson,
  hectareasComunes, humedadConjunta, identificacionValida, JsonEscrito, LIMITES_POR_GRADO, liquidar, mezclar, normalizar, periodoDeProduccion,
  pesoTotal, POLITICA_INICIAL, puedePasar, repartir, requisitosDe, revisarConteo, revisarEmbarque, revisarEvidencia, revisarPrecision, revisarTrazado, secar,
  type AnalisisCalidad, type DatosFinca, type DatosRevision, type GeometriaPoligono, type Posicion, type ResultadoEvaluacion,
} from '../src/index.ts';

/** Cuadrado de lado aproximado en metros, con la esquina suroeste en la posición dada. */
function cuadrado(lon: number, lat: number, metros: number): GeometriaPoligono {
  const d = metros / 111_000;
  return { type: 'Polygon', coordinates: [[[lon, lat], [lon + d, lat], [lon + d, lat + d], [lon, lat + d], [lon, lat]]] };
}
const regla = (codigo: string) => expect.objectContaining({ codigo });

describe('masa', () => {
  it('reparte sin perder ni inventar un gramo', () => {
    expect(repartir(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(repartir(0, [5, 5])).toEqual([0, 0]);
    let semilla = 7;
    const azar = () => (semilla = (semilla * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 500; i++) {
      const pesos = Array.from({ length: 1 + Math.floor(azar() * 12) }, () => 1 + Math.floor(azar() * 90_000));
      const total = Math.floor(azar() * pesos.reduce((a, b) => a + b, 0));
      const partes = repartir(total, pesos);
      expect(partes.reduce((a, b) => a + b, 0)).toBe(total);
      partes.forEach((p, j) => expect(p).toBeLessThanOrEqual(pesos[j]!));
    }
  });
  it('no reparte masa que no tiene origen', () => expect(() => repartir(10, [])).toThrow(RangeError));
});

describe('identidad', () => {
  it('valida el dígito verificador de la cédula', () => {
    const cedula = completarCedula('080123456');
    expect(cedulaValida(cedula)).toBe(true);
    expect(cedulaValida(cedula.slice(0, 9) + ((Number(cedula[9]) + 1) % 10))).toBe(false);
    expect(cedulaValida('9912345678')).toBe(false);
    expect(identificacionValida(`${cedula}001`)).toBe(true);
    expect(identificacionValida(`${cedula}000`)).toBe(false);
  });
});

describe('geometría de la finca', () => {
  const finca = cuadrado(-79.5, 0.4, 200);
  it('mide la superficie en hectáreas', () => {
    expect(areaHectareas(finca)).toBeGreaterThan(3.95);
    expect(areaHectareas(finca)).toBeLessThan(4.05);
  });
  it('cierra el anillo, quita repetidos y deja seis decimales', () => {
    const g = normalizar({ type: 'Polygon', coordinates: [[[-79.12345678, 0.1], [-79.12345678, 0.1], [-79.1, 0.1], [-79.1, 0.2]]] }) as GeometriaPoligono;
    expect(g.coordinates[0]).toEqual([[-79.123457, 0.1], [-79.1, 0.1], [-79.1, 0.2], [-79.123457, 0.1]]);
  });
  it('rechaza linderos en ocho, fuera del país, con huecos o incompletos', () => {
    const ocho: Posicion[] = [[-79.5, 0.4], [-79.49, 0.41], [-79.49, 0.4], [-79.5, 0.41], [-79.5, 0.4]];
    expect(revisarTrazado(finca)).toBeNull();
    expect(revisarTrazado({ type: 'Polygon', coordinates: [ocho] })?.codigo).toBe('SE_CRUZA');
    expect(revisarTrazado({ type: 'Point', coordinates: [0.4, -79.5] })?.codigo).toBe('FUERA_DEL_PAIS');
    expect(revisarTrazado({ type: 'Polygon', coordinates: [finca.coordinates[0]!, cuadrado(-79.4995, 0.4005, 50).coordinates[0]!] })?.codigo).toBe('CON_HUECOS');
    expect(revisarTrazado({ type: 'Polygon', coordinates: [[[-79.5, 0.4], [-79.49, 0.4], [-79.5, 0.4]]] })?.codigo).toBe('INCOMPLETO');
    expect(revisarTrazado(cuadrado(-79.5, 0.4, 10))?.codigo).toBe('MUY_PEQUENA');
  });
  it('mide cuánto se pisan dos fincas', () => {
    const vecina = cuadrado(-79.5 + 100 / 111_000, 0.4, 200);
    expect(hectareasComunes(finca, vecina) / areaHectareas(finca)).toBeCloseTo(0.5, 2);
    expect(hectareasComunes(finca, cuadrado(-79.6, 0.4, 200))).toBe(0);
  });
});

describe('calidad NTE INEN 176', () => {
  const grano: AnalisisCalidad = { humedad: 7, fermentados: 80, violetas: 13, pizarrosos: 6, mohosos: 1, defectuosos: 0.5, materialExtrano: 0.5, infestado: false };
  it('asigna el grado por el peor de sus valores', () => {
    expect(clasificar(grano).grado).toBe(1);
    expect(clasificar({ ...grano, mohosos: 2 })).toEqual({ grado: 2, limitantes: ['mohosos 2 % (máximo 1 %)'] });
    expect(clasificar({ ...grano, fermentados: 55, violetas: 25 }).grado).toBe(3);
    expect(clasificar({ ...grano, fermentados: 40 }).grado).toBeNull();
    expect(clasificar({ ...grano, infestado: true }).grado).toBeNull();
  });
  it('exige contar los cien granos', () => {
    expect(revisarConteo(grano)).toBeNull();
    expect(revisarConteo({ ...grano, fermentados: 75 })).toContain('suma 95');
    expect(revisarConteo({ ...grano, fermentados: 81 })).toContain('suma 101');
    for (const l of Object.values(LIMITES_POR_GRADO)) expect(l.fermentados + l.violetas + l.pizarrosos + l.mohosos).toBe(100);
  });
});

describe('liquidación de la compra', () => {
  const base = { estado: 'SECO' as const, brutoGramos: aGramos(101), taraGramos: aGramos(1), humedad: 7, materialExtrano: 0.5, grado: 2 as const, origenVerificado: false, precioBaseCentavos: 20000 };
  it('paga el peso neto cuando el grano cumple', () => {
    const l = liquidar(base, POLITICA_INICIAL);
    expect(l.pagadoGramos).toBe(100_000);
    expect(l.totalCentavos).toBe(Math.round((100_000 * 20000) / 45359));
  });
  it('descuenta por humedad la diferencia de materia seca', () => {
    const l = liquidar({ ...base, humedad: 10 }, POLITICA_INICIAL);
    expect(l.descuentoHumedadGramos).toBe(Math.round(100_000 * (1 - 90 / 93)));
    expect(l.pagadoGramos * 0.93).toBeCloseTo(100_000 * 0.9, -1);
  });
  it('no premia el grano demasiado seco ni descuenta impurezas dentro de la tolerancia', () => {
    const l = liquidar({ ...base, humedad: 5, materialExtrano: 0.75 }, POLITICA_INICIAL);
    expect(l.pagadoGramos).toBe(100_000);
  });
  it('suma el ajuste por grado y el premio por origen verificado', () => {
    expect(liquidar({ ...base, grado: 1, origenVerificado: true }, POLITICA_INICIAL).precioFinalCentavos).toBe(20800);
    expect(liquidar({ ...base, grado: null }, POLITICA_INICIAL).precioFinalCentavos).toBe(18500);
  });
  it('en baba no aplica humedad ni grado', () => {
    const l = liquidar({ ...base, estado: 'BABA', humedad: 60, grado: null }, POLITICA_INICIAL);
    expect([l.descuentoHumedadGramos, l.ajusteGradoCentavos]).toEqual([0, 0]);
  });
});

describe('cupo por finca', () => {
  it('cambia de campaña el 1 de octubre', () => {
    expect(campanaDe('2026-09-30').nombre).toBe('2025-2026');
    expect(campanaDe('2026-10-01')).toEqual({ nombre: '2026-2027', desde: '2026-10-01', hasta: '2027-09-30' });
  });
  it('avisa al 80 % y marca el exceso', () => {
    const cupo = cupoDeFinca(2, 'NACIONAL', POLITICA_INICIAL);
    expect(cupo).toBe(2_000_000);
    expect(evaluarCupo(1_599_999, cupo).nivel).toBe('HOLGADO');
    expect(evaluarCupo(1_600_000, cupo).nivel).toBe('CERCA');
    expect(evaluarCupo(2_000_000, cupo).nivel).toBe('CERCA');
    expect(evaluarCupo(2_000_001, cupo).nivel).toBe('EXCEDIDO');
  });
});

describe('habilitación de la finca', () => {
  const buena: DatosFinca = {
    tipoGeometria: 'Polygon', hectareas: 6, versionTrazado: 2, tenencia: 'ESCRITURA', referenciaTenencia: 'Notaría 2, 1450', documentosTenencia: 1,
    evaluacion: { resultado: 'SIN_DEFORESTACION', versionTrazado: 2, fechaEvidencia: '2026-08-14' }, solapes: [{ codigo: 'F-0009', proporcion: 0.02 }],
  };
  it('habilita cuando todo está en regla, con tolerancia de GPS', () => expect(evaluarFinca(buena)).toEqual({ estado: 'HABILITADA', motivos: [] }));
  it('exige lindero completo desde 4 ha', () => {
    expect(evaluarFinca({ ...buena, tipoGeometria: 'Point', hectareas: 3.9 }).estado).toBe('HABILITADA');
    expect(evaluarFinca({ ...buena, tipoGeometria: 'Point', hectareas: 4 }).motivos[0]?.requisito).toBe('UBICACION');
  });
  it('invalida la revisión de bosque si cambió el lindero', () =>
    expect(evaluarFinca({ ...buena, versionTrazado: 3 }).motivos[0]?.requisito).toBe('BOSQUE'));
  it('la deforestación bloquea aunque haya cambiado el lindero', () =>
    expect(evaluarFinca({ ...buena, versionTrazado: 9, evaluacion: { resultado: 'CON_DEFORESTACION', versionTrazado: 2, fechaEvidencia: null } }).estado).toBe('BLOQUEADA'));
  it('una revisión sin fecha de evidencia no basta para habilitar', () =>
    expect(evaluarFinca({ ...buena, evaluacion: { resultado: 'SIN_DEFORESTACION', versionTrazado: 2, fechaEvidencia: null } }))
      .toMatchObject({ estado: 'PENDIENTE', motivos: [{ requisito: 'BOSQUE', mensaje: expect.stringContaining('repetirla') }] }));
  it('la evidencia de bosque tiene fecha, no es futura y es posterior al corte', () => {
    const revisar = (resultado: ResultadoEvaluacion, fechaEvidencia: string | null) => () => revisarEvidencia({ resultado, fechaEvidencia }, '2026-12-21');
    expect(revisar('SIN_DEFORESTACION', '2026-12-21')).not.toThrow();
    expect(revisar('SIN_DEFORESTACION', null)).toThrow(regla('SIN_FECHA_DE_EVIDENCIA'));
    expect(revisar('SIN_DEFORESTACION', FECHA_DE_CORTE)).toThrow(regla('EVIDENCIA_ANTERIOR_AL_CORTE'));
    expect(revisar('SIN_DEFORESTACION', '2026-12-22')).toThrow(regla('EVIDENCIA_FUTURA'));
    expect(revisar('NO_CONCLUYENTE', null)).not.toThrow();
    expect(revisar('CON_DEFORESTACION', '2027-01-01')).toThrow(regla('EVIDENCIA_FUTURA'));
    expect(revisar('SIN_DEFORESTACION', null)).toThrow(expect.objectContaining({ detalles: { campos: { fechaEvidencia: expect.any(String) } } }));
  });
  it('para Europa la tenencia necesita tipo, referencia y archivo', () => {
    const tenencia = (d: Partial<DatosFinca>) => evaluarFinca({ ...buena, ...d }).motivos.filter((m) => m.requisito === 'TENENCIA').map((m) => m.mensaje);
    expect(tenencia({ documentosTenencia: 0 })).toEqual([expect.stringContaining('adjuntar el documento')]);
    expect(evaluarFinca({ ...buena, documentosTenencia: 0 }).estado).toBe('PENDIENTE');
    expect(tenencia({ tenencia: null, documentosTenencia: 0 })).toHaveLength(2);
    expect(tenencia({ referenciaTenencia: null })).toEqual([expect.stringContaining('referencia')]);
  });
  it('reúne todos los pendientes', () =>
    expect(evaluarFinca({ ...buena, evaluacion: null, referenciaTenencia: ' ', solapes: [{ codigo: 'F-0009', proporcion: 0.4 }] }).motivos.map((m) => m.requisito))
      .toEqual(['BOSQUE', 'TENENCIA', 'LINDEROS']));
});

describe('lotes', () => {
  const lote = new Map([['a', 60_000], ['b', 30_000], ['c', 10_001]]);
  it('extraer conserva la masa y la proporción', () => {
    const { sale, queda } = extraer(lote, 33_333);
    expect(pesoTotal(sale)).toBe(33_333);
    expect(pesoTotal(sale) + pesoTotal(queda)).toBe(pesoTotal(lote));
    expect(mezclar([sale, queda])).toEqual(lote);
  });
  it('no entrega más de lo que hay', () => expect(() => extraer(lote, 100_002)).toThrow(regla('SALDO_INSUFICIENTE')));
  it('impide mezclar destinos o estados distintos', () => {
    const l = { codigo: 'L-1', estado: 'SECO' as const, destino: 'UE' as const, humedad: 7, fincasSinHabilitar: 0 };
    expect(() => comprobarMezcla([l, { ...l, codigo: 'L-2', destino: 'NACIONAL' }])).toThrow(regla('MEZCLA_DESTINOS'));
    expect(() => comprobarMezcla([l, { ...l, estado: 'BABA' }])).toThrow(regla('MEZCLA_ESTADOS'));
    expect(() => comprobarMezcla([l])).toThrow(regla('MEZCLA_INCOMPLETA'));
    expect(() => comprobarMezcla([l, { ...l, codigo: 'L-2' }])).not.toThrow();
  });
  it('retiene el lote europeo cuando una de sus fincas pierde la habilitación', () => {
    const l = { codigo: 'L-1', estado: 'SECO' as const, destino: 'UE' as const, humedad: 7, fincasSinHabilitar: 0 };
    const retenido = { ...l, codigo: 'L-2', fincasSinHabilitar: 1 };
    expect(() => comprobarMezcla([l, retenido])).toThrow(regla('MEZCLA_RETENIDA'));
    expect([l, retenido, { ...l, humedad: 7.1 }, { ...l, humedad: null }, { ...l, estado: 'BABA' as const }].map(etapaDeLote)).toEqual(['LISTO_UE', 'LISTO_NACIONAL', 'POR_SECAR', 'POR_SECAR', 'BABA']);
    // En mercado nacional la habilitación no limita las mezclas.
    expect(() => comprobarMezcla([{ ...retenido, destino: 'NACIONAL' }, { ...l, destino: 'NACIONAL' }])).not.toThrow();
  });
  it('pondera la humedad por peso', () => {
    expect(humedadConjunta([{ gramos: 300, humedad: 6 }, { gramos: 100, humedad: 8 }])).toBe(6.5);
    expect(humedadConjunta([{ gramos: 300, humedad: 6 }, { gramos: 100, humedad: null }])).toBeNull();
  });
  it('al secar, lo que sale más la merma es lo que entró', () => {
    const r = secar(lote, { estado: 'BABA', humedad: null }, { gramos: 38_000, humedad: 7 }, POLITICA_INICIAL);
    expect(pesoTotal(r.composicion)).toBe(38_000);
    expect(pesoTotal(r.composicion) + pesoTotal(r.merma)).toBe(pesoTotal(lote));
  });
  it('rechaza secados que no son creíbles', () => {
    const baba = { estado: 'BABA' as const, humedad: null };
    expect(() => secar(lote, baba, { gramos: 60_000, humedad: 7 }, POLITICA_INICIAL)).toThrow(regla('RENDIMIENTO_NO_CREIBLE'));
    expect(() => secar(lote, baba, { gramos: 100_001, humedad: 7 }, POLITICA_INICIAL)).toThrow(regla('SECADO_SIN_MERMA'));
    const seco = { estado: 'SECO' as const, humedad: 12 };
    expect(() => secar(lote, seco, { gramos: 99_000, humedad: 13 }, POLITICA_INICIAL)).toThrow(regla('HUMEDAD_NO_BAJA'));
    expect(() => secar(lote, seco, { gramos: 80_000, humedad: 7 }, POLITICA_INICIAL)).toThrow(regla('RENDIMIENTO_NO_CREIBLE'));
    expect(secar(lote, seco, { gramos: 94_600, humedad: 7 }, POLITICA_INICIAL).rendimiento).toBeCloseTo(0.946, 3);
  });
});

describe('embarque', () => {
  const habilitacion = { estado: 'HABILITADA' as const, motivos: [] };
  const datos: DatosRevision = {
    destino: 'UE', gramos: 500, comprador: 'Chocolaterie Dumont', paisDestino: 'Bélgica', registroIntegro: true,
    fincas: [{ id: '1', codigo: 'F-0001', gramos: 500, habilitacion, excedioCupo: false }],
    lotes: [{ id: '9', codigo: 'L-0001', gramos: 500, humedad: 6.8 }],
  };
  const clave = (d: DatosRevision, k: string) => revisarEmbarque(d).puntos.find((p) => p.clave === k);
  it('se puede cerrar cuando todo cumple', () => expect(revisarEmbarque(datos).puedeCerrar).toBe(true));
  it('una sola finca pendiente impide el cierre hacia la Unión Europea', () => {
    const pendiente = { ...datos.fincas[0]!, habilitacion: { estado: 'PENDIENTE' as const, motivos: [{ requisito: 'BOSQUE' as const, bloquea: false, mensaje: 'Falta revisar' }] } };
    expect(revisarEmbarque({ ...datos, fincas: [pendiente] }).puedeCerrar).toBe(false);
    expect(clave({ ...datos, fincas: [pendiente] }, 'BOSQUE')?.afectados[0]?.codigo).toBe('F-0001');
    expect(revisarEmbarque({ ...datos, destino: 'NACIONAL', fincas: [pendiente] }).puedeCerrar).toBe(true);
  });
  it('exceder el cupo avisa, pero no impide', () => {
    const d = { ...datos, fincas: [{ ...datos.fincas[0]!, excedioCupo: true }] };
    expect(clave(d, 'CUPO')?.resultado).toBe('AVISO');
    expect(revisarEmbarque(d).puedeCerrar).toBe(true);
  });
  it('impide cerrar si la masa, la humedad o el historial no cuadran', () => {
    expect(clave({ ...datos, gramos: 501 }, 'ORIGEN')?.resultado).toBe('IMPIDE');
    expect(clave({ ...datos, lotes: [{ ...datos.lotes[0]!, humedad: 7.1 }] }, 'HUMEDAD')?.resultado).toBe('IMPIDE');
    expect(clave({ ...datos, registroIntegro: false }, 'REGISTRO')?.resultado).toBe('IMPIDE');
    expect(revisarEmbarque({ ...datos, gramos: 0, fincas: [], lotes: [] }).puedeCerrar).toBe(false);
  });
  it('un embarque despachado no cambia de estado', () => {
    expect(puedePasar('BORRADOR', 'CERRADO')).toBe(true);
    expect(puedePasar('BORRADOR', 'DESPACHADO')).toBe(false);
    expect(puedePasar('DESPACHADO', 'ANULADO')).toBe(false);
  });
});

describe('circuitos de destino', () => {
  const pendiente = { estado: 'PENDIENTE' as const, motivos: [{ requisito: 'TENENCIA' as const, bloquea: false, mensaje: 'Falta el archivo' }] };
  const bloqueada = { estado: 'BLOQUEADA' as const, motivos: [{ requisito: 'BOSQUE' as const, bloquea: true, mensaje: 'Deforestación' }] };
  it('Europa exige los cuatro requisitos y el mercado nacional ninguno', () => {
    expect(CLAVES_DESTINO).toEqual(['UE', 'NACIONAL']);
    expect(requisitosDe('UE')).toEqual(['UBICACION', 'BOSQUE', 'TENENCIA', 'LINDEROS']);
    expect([exigeOrigen('UE'), exigeOrigen('NACIONAL')]).toEqual([true, false]);
  });
  it('al mercado nacional puede ir cualquier finca; a Europa, solo las habilitadas', () => {
    expect([pendiente, bloqueada].map((h) => aptaPara('NACIONAL', h))).toEqual([true, true]);
    expect([pendiente, bloqueada].map((h) => aptaPara('UE', h))).toEqual([false, false]);
    expect(aptaPara('UE', { estado: 'HABILITADA', motivos: [] })).toBe(true);
  });
  it('un lote se retiene solo en un circuito que exige origen', () => {
    expect(estaRetenido({ destino: 'UE', fincasSinHabilitar: 1 })).toBe(true);
    expect(estaRetenido({ destino: 'NACIONAL', fincasSinHabilitar: 1 })).toBe(false);
  });
});

describe('coordenadas como texto', () => {
  it('exige seis decimales contados en el texto, no en el número', () => {
    expect(revisarPrecision({ type: 'Point', coordinates: ['-79.400000', '0.100000'] })).toBeNull();
    expect(revisarPrecision({ type: 'Point', coordinates: ['-79.412', '0.123456'] })).toMatchObject({ codigo: 'POCA_PRECISION', mensaje: expect.stringContaining('-79.412') });
    expect(revisarPrecision({ type: 'Polygon', coordinates: [[['-79.5', '0.4'], ['-79.49', '0.4'], ['-79.49', '0.41'], ['-79.5', '0.4']]] })?.mensaje).toMatch(/^8 coordenadas/);
  });
  it('escribe siempre seis decimales, también los ceros finales', () => {
    expect(escribirGeometria({ type: 'Point', coordinates: [-79.4, 0.1] }).coordinates).toEqual(['-79.400000', '0.100000']);
    expect(geometriaEnJson({ type: 'Point', coordinates: [-79.4, 0.1234567] })).toBe('{"coordinates":[-79.400000,0.123457],"type":"Point"}');
    expect(canonico({ g: new JsonEscrito('[1.000000]') })).toBe('{"g":[1.000000]}');
  });
  it('lee un GeoJSON sin perder los decimales del archivo', () => {
    const archivo = '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"nota":"[1, 2]","Area":2.5},"geometry":{"type":"Point","coordinates":[-79.400000,0.100000,12.5]}}]}';
    expect(geometriaDeGeojson(archivo)).toEqual({ type: 'Point', coordinates: ['-79.400000', '0.100000'] });
    expect(revisarPrecision(geometriaDeGeojson('{"type":"Point","coordinates":[-79.4123,0.1]}')!)?.codigo).toBe('POCA_PRECISION');
    const dos = { type: 'MultiPolygon', coordinates: [cuadrado(-79.5, 0.4, 100).coordinates, cuadrado(-79.4, 0.4, 100).coordinates] };
    expect(() => geometriaDeGeojson(JSON.stringify(dos))).toThrow(regla('VARIOS_POLIGONOS'));
    expect(geometriaDeGeojson('no es json')).toBeNull();
  });
});

describe('expediente', () => {
  it('declara el área como número y el país en ISO2', () => {
    const texto = geojsonEuropeo([{ productor: 'Rosa Quiñónez', lugar: 'La Unión, Quinindé', hectareas: 2.345, geometria: { type: 'Point', coordinates: [-79.4, 0.1] } }]);
    expect(JSON.parse(texto).features[0].properties).toEqual({ ProducerName: 'Rosa Quiñónez', ProducerCountry: 'EC', ProductionPlace: 'La Unión, Quinindé', Area: 2.35 });
    expect(texto).toContain('"coordinates":[-79.400000,0.100000]');
  });
  it('agrega para el importador el código de la finca y con qué estado salió', () => {
    const texto = geojsonEuropeo([{ codigo: 'F-0007', productor: 'Rosa', lugar: 'La Unión', hectareas: 2, geometria: { type: 'Point', coordinates: [-79.4, 0.1] }, habilitacion: 'HABILITADA' }]);
    const g = JSON.parse(texto);
    expect(g.features[0].properties).toMatchObject({ ProducerCountry: 'EC', plotCode: 'F-0007', eligibility: 'eligible' });
    expect(Object.keys(g).sort()).toEqual(['features', 'type']);
  });
  it('el periodo de producción va de la primera a la última compra', () => {
    expect(periodoDeProduccion([{ from: '2026-11-03', to: '2026-12-01' }, { from: '2026-10-20', to: '2026-11-15' }])).toEqual({ from: '2026-10-20', to: '2026-12-01' });
    expect(periodoDeProduccion([])).toBeNull();
    const g = geojsonEuropeo([{ productor: 'Rosa', lugar: 'La Unión', hectareas: 2, geometria: { type: 'Point', coordinates: [-79.4, 0.1] }, productionPeriod: { from: '2026-10-20', to: '2026-12-01' } }]);
    expect(JSON.parse(g).features[0].properties.productionPeriod).toEqual({ from: '2026-10-20', to: '2026-12-01' });
  });
  it('el texto canónico no depende del orden de las claves', () => {
    expect(canonico({ b: 1, a: [{ d: null, c: 'ñ' }], x: undefined })).toBe('{"a":[{"c":"ñ","d":null}],"b":1}');
  });
});
