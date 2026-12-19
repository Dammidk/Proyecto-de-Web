import { describe, expect, it } from 'vitest';
import { exigeSegundoFactor, pasoPendiente, revisarClave, ROLES, type Rol } from '../src/index.ts';

describe('contraseñas', () => {
  it('acepta frases y rechaza lo que se adivina', () => {
    expect(revisarClave('la lluvia moja el tendal')).toBeNull();
    for (const mala of ['corta', 'aaaaaaaaaaaa', '0991234567', 'Contraseña2026', 'Esmeraldas.123', 'cacao202612']) expect(revisarClave(mala), mala).not.toBeNull();
  });
  it('no admite el nombre ni el correo de la persona', () => {
    const persona = { nombre: 'Yadira Mina', correo: 'yadi.mina@ejemplo.ec' };
    expect(revisarClave('yadira-trabaja-aqui', persona)).toMatch(/nombre/);
    expect(revisarClave('yadi.mina y algo', persona)).toMatch(/nombre/);
    expect(revisarClave('siete sacos al sol', persona)).toBeNull();
  });
});

describe('paso pendiente', () => {
  const base = { factorActivo: false, factorVerificado: false, claveTemporal: false, politica: 'OPCIONAL', rol: 'CAJA' } as const;
  it('pide el código antes que cualquier otra cosa', () => {
    expect(pasoPendiente({ ...base, factorActivo: true, claveTemporal: true })).toBe('CODIGO');
    expect(pasoPendiente({ ...base, factorActivo: true, factorVerificado: true, claveTemporal: true })).toBe('CAMBIAR_CLAVE');
    expect(pasoPendiente({ ...base, factorActivo: true, factorVerificado: true })).toBeNull();
  });
  it('exige activar el segundo factor a quien la organización decidió', () => {
    expect(pasoPendiente(base)).toBeNull();
    expect(pasoPendiente({ ...base, politica: 'TODOS' })).toBe('ACTIVAR_FACTOR');
    expect((Object.keys(ROLES) as Rol[]).filter((r) => exigeSegundoFactor('GERENCIA', r))).toEqual(['GERENCIA']);
  });
});
