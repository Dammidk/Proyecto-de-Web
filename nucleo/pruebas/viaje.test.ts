import { describe, expect, it } from 'vitest';
import {
  avanceEnElMar, escribirGuia, estaSellado, etapaAlcanzada, etapasPosibles, leerGuia, llegadaEstimada, nuevaGuia, nuevoCodigoDeEntrega, partirRuta, puedePasar, PUERTOS_DESTINO, PUERTOS_SALIDA, revisarEntrega, revisarHito, rutaMaritima,
  type EtapaViaje, type PuertoDeDestino, type PuertoDeSalida,
} from '../src/index.ts';

const randomInt = (n: number) => Math.floor(Math.random() * n);
const regla = (codigo: string) => expect.objectContaining({ codigo });
const dia = (n: number) => `2026-11-${String(n).padStart(2, '0')}T15:00:00.000Z`;
const salio = { etapa: 'SALIDA' as const, ocurridoEn: dia(1) };

describe('viaje del embarque', () => {
  const reportar = (etapa: EtapaViaje, cuando: string, hitos = [salio] as { etapa: EtapaViaje; ocurridoEn: string }[]) =>
    () => revisarHito({ destino: 'UE', hitos, etapa, ocurridoEn: new Date(cuando), ahora: new Date(dia(28)) });
  it('avanza en orden, puede saltar una etapa que nadie avisó y nunca retrocede', () => {
    expect(etapasPosibles('UE', [salio])).toEqual(['PUERTO', 'ZARPE', 'ARRIBO']);
    expect(reportar('ZARPE', dia(4))).not.toThrow();
    expect(reportar('PUERTO', dia(6), [salio, { etapa: 'ZARPE', ocurridoEn: dia(4) }])).toThrow(regla('ETAPA_FUERA_DE_ORDEN'));
    expect(etapasPosibles('NACIONAL', [salio])).toEqual([]);
  });
  it('no acepta fechas futuras ni anteriores a lo último reportado', () => {
    expect(reportar('PUERTO', dia(29))).toThrow(regla('FECHA_FUTURA'));
    expect(reportar('NOVEDAD', '2026-10-31T10:00:00Z')).toThrow(regla('FECHA_ANTERIOR'));
  });
  it('las novedades no mueven la carga y después de la entrega no hay más', () => {
    expect(etapaAlcanzada('UE', [salio, { etapa: 'NOVEDAD', ocurridoEn: dia(3) }])).toBe('SALIDA');
    expect(reportar('NOVEDAD', dia(20), [salio, { etapa: 'ENTREGA', ocurridoEn: dia(19) }])).toThrow(regla('YA_ENTREGADO'));
    expect(reportar('PUERTO', dia(2), [])).toThrow(regla('SIN_DESPACHAR'));
  });
  it('una diferencia de peso mayor a 1 % exige explicación', () => {
    expect(revisarEntrega(10_000_000, 9_950_000, null).diferencia).toBeCloseTo(-0.005);
    expect(() => revisarEntrega(10_000_000, 9_700_000, null)).toThrow(regla('DIFERENCIA_SIN_EXPLICAR'));
    expect(revisarEntrega(10_000_000, 9_700_000, 'Tres sacos mojados en el puerto').diferencia).toBeCloseTo(-0.03);
  });
  it('un embarque termina entregado, y sigue sellado', () => {
    expect(puedePasar('DESPACHADO', 'ENTREGADO') && !puedePasar('CERRADO', 'ENTREGADO') && !puedePasar('ENTREGADO', 'ANULADO')).toBe(true);
    expect((['BORRADOR', 'CERRADO', 'DESPACHADO', 'ENTREGADO', 'ANULADO'] as const).filter(estaSellado)).toEqual(['CERRADO', 'DESPACHADO', 'ENTREGADO']);
  });
});

describe('guías', () => {
  it('se leen aunque se escriban con guiones, minúsculas o letras confundidas', () => {
    for (let i = 0; i < 200; i++) {
      const g = nuevaGuia(randomInt);
      expect(leerGuia(escribirGuia(g).toLowerCase())).toBe(g);
      expect(leerGuia(g.replace(/0/g, 'O').replace(/1/g, 'l').replace(/2/g, 'z'))).toBe(g);
    }
    expect(escribirGuia('7K3M9QXP4WTB')).toBe('7K3M-9QXP-4WTB');
  });
  it('detectan un carácter cambiado o dos invertidos', () => {
    const g = nuevaGuia(randomInt);
    for (let i = 0; i < g.length; i++) {
      for (const otro of '0123456789ABCDEFGHJKMNPQRSTVWXY') if (otro !== g[i]) expect(leerGuia(g.slice(0, i) + otro + g.slice(i + 1))).toBeNull();
      if (i < 10 && g[i] !== g[i + 1]) expect(leerGuia(g.slice(0, i) + g[i + 1] + g[i] + g.slice(i + 2))).toBeNull();
    }
    expect(leerGuia('7K3M-9QXP')).toBeNull();
    expect(nuevoCodigoDeEntrega(randomInt)).toHaveLength(8);
  });
});

describe('rutas marítimas', () => {
  it('estima el avance por los días desde el zarpe, sin dar por llegado a nadie', () => {
    const zarpo = { etapa: 'ZARPE' as const, ocurridoEn: dia(1) };
    const al = (n: number) => new Date(Date.parse(dia(1)) + n * 86_400_000);
    expect(avanceEnElMar([salio], al(10))).toBe(0);
    expect(avanceEnElMar([salio, zarpo], al(10.5))).toBeCloseTo(0.5);
    expect(avanceEnElMar([salio, zarpo], al(60))).toBe(0.95);
    expect(avanceEnElMar([salio, zarpo, { etapa: 'ARRIBO', ocurridoEn: dia(20) }], al(60))).toBe(1);
    expect(llegadaEstimada([salio, zarpo])).toBe(dia(22));
    expect(llegadaEstimada([salio])).toBeNull();
  });
  it('parte la ruta en un punto sin perder ni repetir tramos', () => {
    const recta: [number, number][] = [[0, 0], [1, 0], [4, 0]];
    expect(partirRuta(recta, 0.5)).toEqual([[[0, 0], [1, 0], [2, 0]], [[2, 0], [4, 0]]]);
    expect(partirRuta(recta, 0)[0]).toEqual([[0, 0], [0, 0]]);
    expect(partirRuta(recta, 1)[1]).toEqual([[4, 0], [4, 0]]);
  });
  it('unen cada puerto con cada destino por el canal de Panamá', () => {
    for (const s of Object.keys(PUERTOS_SALIDA) as PuertoDeSalida[]) for (const d of Object.keys(PUERTOS_DESTINO) as PuertoDeDestino[]) {
      const ruta = rutaMaritima(s, d);
      expect(ruta[0]).toEqual(PUERTOS_SALIDA[s].lugar);
      expect(ruta.at(-1)).toEqual(PUERTOS_DESTINO[d].lugar);
      expect(ruta.some(([lon, lat]) => Math.hypot(lon + 79.6, lat - 9.05) < 0.3)).toBe(true);
    }
  });
});
