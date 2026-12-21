# Limitaciones

Lo que Tendal **no** hace, dicho sin rodeos. Cada punto tiene una razón y, cuando aplica, lo que haría falta para
cubrirlo. Cómo atiende lo que sí hace está en [cumplimiento-eudr.md](cumplimiento-eudr.md).

## Frente al reglamento europeo

- **No certifica.** El origen que muestra el expediente es una declaración de la organización, respaldada por sus
  registros. La página pública lo dice con esas palabras. Un tercero independiente no interviene en ningún paso.
- **No presenta la declaración de diligencia debida.** La presenta el operador que pone el cacao en el mercado europeo,
  normalmente el importador, en el sistema de información de la Unión. Tendal le prepara el expediente y el GeoJSON, y
  guarda la referencia de la declaración cuando se despacha. No se conecta con la API de ese sistema.
- **No detecta deforestación por sí mismo.** No cruza los linderos con mapas de cobertura forestal como el de la Unión
  para 2020, ni recibe alertas satelitales. Una persona revisa cada finca con imágenes, mapas oficiales o una visita, y
  firma el resultado con la fuente y la fecha de su evidencia. La calidad de esa revisión depende de quien la hace.
- **La revisión de bosque llega hasta la fecha de su evidencia.** Si la imagen es de agosto y la cosecha de diciembre,
  esos meses no están revisados. El expediente muestra las dos fechas para que el importador lo vea, pero el sistema no
  exige que la evidencia sea posterior a la producción ni pide repetir la revisión cada campaña.
- **No evalúa toda la legislación pertinente.** Comprueba que exista un documento de tenencia con su referencia y su
  archivo. No lee el documento ni verifica que sea auténtico o que esté a nombre del productor. Tampoco revisa lo
  laboral, lo ambiental, lo tributario, los derechos de terceros ni el consentimiento de pueblos y comunidades, y no cruza
  las fincas con áreas protegidas ni con territorios comunales.
- **No hace la evaluación ni la mitigación del riesgo** de los arts. 10 y 11. Ofrece señales (solapes, cupos excedidos,
  fincas pendientes, lotes retenidos), pero la evaluación formal, con su conclusión de riesgo nulo o insignificante, es
  del operador.
- **El periodo de producción sale de las fechas de compra.** El cacao llega a la báscula días o semanas después de
  cosechado, fermentado y secado. El sistema no registra la fecha de cosecha.
- **Los seis decimales se exigen en el texto, no en el terreno.** Una coordenada con seis decimales puede estar mal
  tomada. El sistema comprueba la forma, que el lindero no se cruce y que esté en Ecuador, no que corresponda a la finca
  real.
- **Una finca es un solo polígono o un solo punto.** No admite huecos ni parcelas separadas: cada parte se registra como
  otra finca.
- **Solo cacao en grano, solo de Ecuador.** La partida es la 1801.00 y el país, `EC`. Los derivados (pasta, manteca,
  polvo, chocolate) y otros países quedan fuera.
- **Conservar cinco años depende de la operación.** El expediente y el historial no se pueden modificar ni borrar desde
  el sistema, pero su permanencia depende de los respaldos. No hay una política automática de retención.

## Frente al negocio

- **No hay un rol de exportadora ni varias organizaciones conectadas.** Cada organización es independiente. Si una
  exportadora compra a varias asociaciones, recibe un expediente de cada una; no puede transferir un lote entre
  organizaciones conservando su composición ni ver solapes de fincas entre ellas.
- **Dos destinos.** La Unión Europea y el mercado nacional. Otros mercados tienen su lugar en el catálogo de destinos,
  pero no reglas.
- **No sigue el buque por satélite.** El mapa estima la posición por los días de viaje, y lo dice.
- **No emite facturas electrónicas** del SRI ni lleva contabilidad.
- **No funciona sin conexión.** Si la red falla al guardar una compra, reintentar no la duplica, pero hace falta red.
- **No envía mensajes.** Prepara el texto del recibo o de la guía y una persona decide enviarlo.

## Antes de usarlo en una exportación real

1. Revisar con un asesor legal los textos del expediente y de la página pública, y el reparto de responsabilidades con el
   importador.
2. Acordar con el importador el formato que espera, y probar el GeoJSON en el entorno de aceptación del sistema europeo.
3. Recoger el consentimiento de los productores para tratar sus datos, como pide la Ley Orgánica de Protección de Datos
   Personales.
4. Definir cada cuánto se repite la revisión de bosque y con qué fuente, y dejarlo escrito como procedimiento.
