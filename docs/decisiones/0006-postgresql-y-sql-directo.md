# 0006. PostgreSQL con SQL escrito a mano

Aceptada el 18 de diciembre de 2026.

## Contexto

Las preguntas difíciles de Tendal son recorridos y agregados: de qué fincas viene un lote mezclado varias veces, a qué
embarques llegó una finca, si el libro cuadra. También hacen falta garantías que resistan un error de programación.

## Decisión

- **PostgreSQL 17** como única base, también para documentos adjuntos y sesiones. Un solo respaldo lo contiene todo.
- **SQL directo** con parámetros, sin ORM. Cada consulta se lee donde se usa.
- **La base también defiende.** Disparadores que impiden alterar el libro, el historial, las revisiones de bosque y los
  hitos; restricciones que rechazan saldos negativos, y claves foráneas que incluyen la organización, así que enlazar
  datos de dos clientes es imposible.
- **La geometría se calcula en el núcleo**, sin PostGIS. Para fincas de pocas hectáreas es suficiente, y la base se
  instala en cualquier parte.

## Alternativas

- **Un ORM.** Cómodo para guardar formularios y un estorbo para las consultas que importan.
- **Una base de documentos.** Pierde las transacciones entre colecciones y las restricciones que aquí son la última
  defensa.

## Qué cuesta

Los tipos de cada consulta se escriben a mano, y nadie avisa si una columna cambia de nombre. Lo detectan las pruebas,
que corren contra un PostgreSQL real.

## Cuándo revisarla

Con decenas de miles de fincas convendría PostGIS. Con muchos gigabytes de documentos, un almacenamiento aparte.
