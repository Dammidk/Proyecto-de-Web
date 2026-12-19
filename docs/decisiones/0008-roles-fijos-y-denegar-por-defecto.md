# 0008. Seis roles fijos y todo cerrado por defecto

Aceptada el 18 de diciembre de 2026.

## Contexto

En un acopio el dinero sale en efectivo el mismo día. El fraude más sencillo lo comete quien puede hacer dos cosas
seguidas: pesar de más y cobrar la diferencia, o habilitar una finca para comprarle cacao ajeno.

## Decisión

- **Seis roles que existen en la organización real:** Gerencia, Técnico de campo, Acopio, Caja, Bodega y despacho, y
  Consulta y auditoría. Cada persona tiene uno.
- **Las tareas incompatibles están escritas en el código**, con el riesgo que evitan. Una prueba falla si un rol distinto
  de Gerencia llega a reunir dos de ellas.
- **Mirar también es un permiso.** Bodega no recibe cédulas ni pagos. No se ocultan en la pantalla: el servidor no los
  envía.
- **Lo que no se declara no se abre.** Una ruta de la API sin acceso definido impide que el servidor arranque. Otra
  prueba llama a cada ruta con cada rol y compara la respuesta con la tabla de permisos.

## Alternativas

- **Permisos configurables por persona.** Flexibles, y por eso mismo inseguros: al tercer mes nadie sabe quién puede qué.
- **Dos roles, administrador y usuario.** No separa a quien pesa de quien paga.

## Qué cuesta

Una organización de tres personas tendrá a alguien con rol de Gerencia haciendo varias tareas. Se permite y queda en el
historial. Aun así, quien registró una compra no la paga si hay otra persona que pueda hacerlo.

## Cuándo revisarla

Si varias organizaciones piden la misma combinación. Se añadiría un rol, no un constructor de permisos.
