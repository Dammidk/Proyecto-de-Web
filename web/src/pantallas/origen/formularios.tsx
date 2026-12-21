import { CANTONES, completarCedula, FUENTES_BOSQUE, TENENCIAS, VARIEDADES, type FincaDetalle, type ProductorResumen, type ResultadoEvaluacion } from '@tendal/nucleo';
import { pedir, useDatos } from '../../api.ts';
import { escribirNumero, hoy, leerNumero } from '../../formato.ts';
import { Nota } from '../../piezas/basicas.tsx';
import { Buscador } from '../../piezas/Buscador.tsx';
import { CampoArea, CampoLista, CampoOpciones, CampoTexto, VentanaFormulario } from '../../piezas/formulario.tsx';

const cantones = CANTONES.map((c) => [c, c] as const);
const pares = (o: Record<string, string>) => Object.entries(o);

export function VentanaProductor({ productor, alCerrar, alTerminar }: { productor?: ProductorResumen; alCerrar: () => void; alTerminar?: (id: string) => void }) {
  return (
    <VentanaFormulario titulo={productor ? 'Editar productor' : 'Registrar productor'} alCerrar={alCerrar} boton="Guardar productor" exito={productor ? 'Productor actualizado' : 'Productor registrado'}
      inicial={{ identificacion: productor?.identificacion ?? '', nombre: productor?.nombre ?? '', telefono: productor?.telefono ?? '', canton: productor?.canton ?? '', sector: productor?.sector ?? '' }}
      enviar={(v) => pedir<{ id: string } | null>(productor ? 'PUT' : 'POST', `/api/productores${productor ? `/${productor.id}` : ''}`, v)} alTerminar={(r) => r && alTerminar?.(r.id)}>
      {(f) => <>
        <CampoTexto etiqueta="Nombre completo" {...f.campo('nombre')} />
        <div className="fila-campos">
          <CampoTexto etiqueta="Cédula o RUC" {...f.campo('identificacion')} numerico maxLength={13}
            ayuda={f.valores.identificacion.length === 9 && /^\d+$/.test(f.valores.identificacion) ? `Falta el último dígito. Debería terminar en ${completarCedula(f.valores.identificacion).slice(-1)}.` : undefined} />
          <CampoTexto etiqueta="Teléfono" opcional tipo="tel" {...f.campo('telefono')} />
        </div>
        <div className="fila-campos"><CampoLista etiqueta="Cantón" vacia="Elige" opciones={cantones} {...f.campo('canton')} /><CampoTexto etiqueta="Recinto o sector" {...f.campo('sector')} /></div>
      </>}
    </VentanaFormulario>
  );
}

export function VentanaFinca({ finca, dueno, alCerrar, alTerminar }: { finca?: FincaDetalle; dueno?: Pick<ProductorResumen, 'id' | 'canton' | 'sector'>; alCerrar: () => void; alTerminar?: (id: string) => void }) {
  const productores = useDatos<ProductorResumen[]>(finca || dueno ? null : '/api/productores');
  const medida = finca?.geometria?.type === 'Polygon';
  return (
    <VentanaFormulario titulo={finca ? 'Editar finca' : 'Registrar finca'} alCerrar={alCerrar} boton="Guardar finca" exito={finca ? 'Finca actualizada' : 'Finca registrada. Ahora ubícala en el mapa.'}
      inicial={{
        productorId: dueno?.id ?? finca?.productor.id ?? '', nombre: finca?.nombre ?? '', canton: finca?.canton ?? dueno?.canton ?? '', sector: finca?.sector ?? dueno?.sector ?? '', variedad: finca?.variedad ?? 'NACIONAL',
        anioSiembra: escribirNumero(finca?.anioSiembra), hectareas: escribirNumero(finca?.hectareas), tenencia: finca?.tenencia ?? '', referenciaTenencia: finca?.referenciaTenencia ?? '',
      }}
      enviar={({ productorId, ...v }) => pedir<{ id: string } | null>(finca ? 'PUT' : 'POST', `/api/fincas${finca ? `/${finca.id}` : ''}`, {
        ...v, ...(finca ? {} : { productorId }), hectareas: leerNumero(v.hectareas), anioSiembra: leerNumero(v.anioSiembra), tenencia: v.tenencia || null,
      })} alTerminar={(r) => r && alTerminar?.(r.id)}>
      {(f) => <>
        {!finca && !dueno && (
          <Buscador etiqueta="Productor" ayuda="Si no aparece, regístralo primero en la pestaña Productores." valor={f.valores.productorId} error={f.errores.productorId} alElegir={(id) => {
            const p = productores.data?.find((x) => x.id === id);
            f.poner({ productorId: id, ...(p ? { canton: p.canton, sector: p.sector } : {}) });
          }} opciones={(productores.data ?? []).map((p) => ({ id: p.id, texto: p.nombre, detalle: `${p.codigo}, ${p.sector}`, busca: p.identificacion }))} />
        )}
        <CampoTexto etiqueta="Nombre de la finca" {...f.campo('nombre')} />
        <div className="fila-campos"><CampoLista etiqueta="Cantón" vacia="Elige" opciones={cantones} {...f.campo('canton')} /><CampoTexto etiqueta="Recinto o sector" {...f.campo('sector')} /></div>
        <CampoOpciones etiqueta="Variedad de cacao" opciones={pares(VARIEDADES).map(([valor, texto]) => ({ valor, texto }))} {...f.campo('variedad')} />
        <div className="fila-campos">
          {medida ? <Nota>La superficie, {finca!.hectareas.toFixed(2).replace('.', ',')} ha, sale del lindero trazado.</Nota> : <CampoTexto etiqueta="Superficie" numerico sufijo="ha" ayuda="Aproximada. Al trazar el lindero se mide sola." {...f.campo('hectareas')} />}
          <CampoTexto etiqueta="Año de siembra" opcional numerico maxLength={4} {...f.campo('anioSiembra')} />
        </div>
        <div className="fila-campos">
          <CampoLista etiqueta="Tenencia de la tierra" opcional vacia="Sin documento todavía" opciones={pares(TENENCIAS)} {...f.campo('tenencia')} />
          {f.valores.tenencia && <CampoTexto etiqueta="Número o referencia" ayuda="Sin él, la finca no queda habilitada para Europa." {...f.campo('referenciaTenencia')} />}
        </div>
      </>}
    </VentanaFormulario>
  );
}

export function VentanaRevision({ finca, alCerrar }: { finca: FincaDetalle; alCerrar: () => void }) {
  return (
    <VentanaFormulario titulo={`Revisión de bosque de ${finca.codigo}`} alCerrar={alCerrar} boton="Guardar revisión" exito="Revisión guardada"
      inicial={{ resultado: '', fuente: 'SATELITE', fechaEvidencia: '', detalle: '' }} enviar={(v) => pedir('POST', `/api/fincas/${finca.id}/revisiones`, v)}>
      {(f) => <>
        <p className="suave">Compara el lugar con su estado al 31 de diciembre de 2020. La revisión queda firmada con tu nombre y vale para el lindero actual.</p>
        <CampoOpciones<ResultadoEvaluacion> etiqueta="¿Qué encontraste?" {...f.campo('resultado')} opciones={[
          { valor: 'SIN_DEFORESTACION', texto: 'Sin deforestación', detalle: 'La habilita' }, { valor: 'NO_CONCLUYENTE', texto: 'No es claro', detalle: 'Pide una visita' }, { valor: 'CON_DEFORESTACION', texto: 'Hubo deforestación', detalle: 'La bloquea' },
        ]} />
        <div className="fila-campos">
          <CampoLista etiqueta="¿Con qué lo comprobaste?" opciones={pares(FUENTES_BOSQUE)} {...f.campo('fuente')} />
          <CampoTexto etiqueta={f.valores.fuente === 'VISITA' ? 'Fecha de la visita' : 'Fecha de la imagen'} tipo="date" max={hoy()} opcional={f.valores.resultado !== 'SIN_DEFORESTACION'}
            {...f.campo('fechaEvidencia')} ayuda="La más reciente que revisaste. Tiene que ser posterior al 31 de diciembre de 2020." />
        </div>
        <CampoArea etiqueta="En qué te basaste" ayuda="Qué imágenes comparaste, qué se ve en el lindero, quién acompañó la visita." maxLength={1000} {...f.campo('detalle')} />
        {f.valores.resultado === 'CON_DEFORESTACION' && <Nota tono="ambar">El cacao de esta finca dejará de poder ir a la Unión Europea, y se marcarán los embarques que ya lo contienen.</Nota>}
      </>}
    </VentanaFormulario>
  );
}
