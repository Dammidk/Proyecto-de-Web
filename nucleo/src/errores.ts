/** Una regla del negocio impide la operación. El mensaje está escrito para quien usa el sistema. */
export class ReglaIncumplida extends Error {
  readonly codigo: string;
  readonly detalles: unknown;
  constructor(codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.name = 'ReglaIncumplida';
    this.codigo = codigo;
    this.detalles = detalles;
  }
}
