import { describe, expect, it } from 'vitest';
import { aBase32, codigoEn, cofre, huellaRespaldo, nuevoSecreto, nuevosRespaldos, pasoDe, pasoDelCodigo } from '../src/plataforma/factor.ts';

describe('segundo factor', () => {
  it('coincide con los vectores de prueba del RFC 6238', () => {
    const secreto = aBase32(Buffer.from('12345678901234567890'));
    for (const [segundos, esperado] of [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']] as const) {
      expect(codigoEn(secreto, pasoDe(new Date(segundos * 1000)))).toBe(esperado);
    }
  });
  it('tolera 30 segundos de diferencia y no acepta dos veces el mismo código', () => {
    const s = nuevoSecreto(), ahora = new Date(), paso = pasoDe(ahora);
    expect(pasoDelCodigo(s, codigoEn(s, paso - 1), ahora, 0)).toBe(paso - 1);
    expect(pasoDelCodigo(s, codigoEn(s, paso), ahora, paso)).toBeNull();
    expect(pasoDelCodigo(s, codigoEn(s, paso - 4), ahora, 0)).toBeNull();
  });
  it('el secreto cifrado no se abre con otra clave, para otra persona ni si lo alteran', () => {
    const c = cofre('una clave maestra de prueba');
    const sellado = c.cerrar('SECRETO', 'persona-1');
    expect(sellado).not.toContain('SECRETO');
    expect(c.abrir(sellado, 'persona-1')).toBe('SECRETO');
    expect(() => c.abrir(sellado, 'persona-2')).toThrow();
    expect(() => cofre('otra clave maestra').abrir(sellado, 'persona-1')).toThrow();
    expect(() => c.abrir(sellado.slice(0, -2) + (sellado.endsWith('A') ? 'BB' : 'AA'), 'persona-1')).toThrow();
  });
  it('entrega diez códigos de respaldo distintos, que se pueden escribir sin guion', () => {
    const r = nuevosRespaldos();
    expect(new Set(r).size).toBe(10);
    expect(huellaRespaldo(r[0]!)).toBe(huellaRespaldo(r[0]!.replace('-', ' ').toUpperCase()));
  });
});
