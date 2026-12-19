import { describe, expect, it } from 'vitest';
import { ACCIONES, FICHA_DE_ROL, INCOMPATIBLES, puede, ROLES, type Accion, type Rol } from '../src/index.ts';

const roles = Object.keys(ROLES) as Rol[];
const acciones = Object.keys(ACCIONES) as Accion[];

describe('permisos', () => {
  it('solo Gerencia reúne tareas incompatibles', () => {
    for (const { una, otra } of INCOMPATIBLES) {
      expect(roles.filter((r) => puede(r, una) && puede(r, otra)), `${una} y ${otra}`).toEqual(['GERENCIA']);
    }
  });
  it('cada tarea la hace alguien además de Gerencia, salvo las que son su responsabilidad', () => {
    const solas = acciones.filter((a) => roles.filter((r) => puede(r, a)).length === 1);
    expect(solas).toEqual(['acopio.anular', 'acopio.exceder-cupo', 'embarque.cerrar', 'ajustes.precios', 'ajustes.politica', 'ajustes.usuarios']);
  });
  it('quien consulta no cambia nada', () => {
    expect(acciones.filter((a) => puede('CONSULTA', a)).every((a) => a.startsWith('ver.'))).toBe(true);
  });
  it('cada quien ve solo lo que su trabajo necesita', () => {
    expect(puede('BODEGA', 'ver.productores') || puede('BODEGA', 'ver.compras')).toBe(false);
    expect(puede('CAMPO', 'ver.compras')).toBe(false);
    expect(puede('CAJA', 'ver.compras')).toBe(true);
  });
  it('todo rol tiene su ficha', () => {
    expect(Object.keys(FICHA_DE_ROL)).toEqual(roles);
  });
});
