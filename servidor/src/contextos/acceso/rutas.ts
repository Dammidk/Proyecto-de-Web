import type { FastifyInstance } from 'fastify';
import type { Base } from '../../plataforma/base.ts';
import type { Configuracion } from '../../plataforma/configuracion.ts';
import { cofre } from '../../plataforma/factor.ts';
import { rutasCuenta } from './cuenta.ts';
import { rutasEquipo } from './equipo.ts';
import { rutasIngreso } from './ingreso.ts';

/** Solo sirve en local: en producción, la aplicación no arranca sin su propia clave. */
const CLAVE_LOCAL = 'solo-para-desarrollo-local-sin-valor';

export function rutasAcceso(app: FastifyInstance, base: Base, config: Configuracion) {
  const guarda = cofre(config.CLAVE_DE_CIFRADO ?? CLAVE_LOCAL);
  rutasIngreso(app, base, config, guarda);
  rutasCuenta(app, base, config, guarda);
  rutasEquipo(app, base);
}
