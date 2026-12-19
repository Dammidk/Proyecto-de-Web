/** Valida una cédula ecuatoriana con el dígito verificador módulo 10. */
export function cedulaValida(valor: string): boolean {
  if (!/^\d{10}$/.test(valor)) return false;
  const provincia = Number(valor.slice(0, 2));
  if (!((provincia >= 1 && provincia <= 24) || provincia === 30)) return false;
  if (Number(valor[2]) > 5) return false;
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let digito = Number(valor[i]);
    if (i % 2 === 0) {
      digito *= 2;
      if (digito > 9) digito -= 9;
    }
    suma += digito;
  }
  return (10 - (suma % 10)) % 10 === Number(valor[9]);
}

/** Cédula, o RUC de 13 dígitos (en personas naturales se valida además la cédula que contiene). */
export function identificacionValida(valor: string): boolean {
  if (cedulaValida(valor)) return true;
  if (!/^\d{13}$/.test(valor) || valor.endsWith('000')) return false;
  return Number(valor[2]) <= 5 ? cedulaValida(valor.slice(0, 10)) : /^[69]$/.test(valor[2]!);
}

/** Completa el dígito verificador de una cédula. Solo para datos de demostración y pruebas. */
export function completarCedula(nueve: string): string {
  for (let d = 0; d <= 9; d++) if (cedulaValida(nueve + d)) return nueve + d;
  throw new RangeError('Los nueve dígitos no forman una cédula');
}
