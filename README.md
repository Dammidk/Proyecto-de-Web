# Tendal

**Trazabilidad de cacao, de la finca al embarque.**

Un *tendal* es el patio donde se seca el cacao al sol. Aquí es el sistema con el que una asociación o un centro de
acopio compra el grano, lo sigue gramo a gramo por la bodega y cierra cada embarque con un expediente que demuestra
de qué fincas salió.

Nace de un problema con fecha. El Reglamento (UE) 2023/1115 exige que el cacao que entra a la Unión Europea tenga
la ubicación de cada parcela de origen y no venga de tierras deforestadas después del 31 de diciembre de 2020. Se aplica
desde el 30 de diciembre de 2026 a las empresas grandes y medianas, y desde el 30 de junio de 2027 a las micro y
pequeñas. Las fuentes están en [docs/negocio.md](docs/negocio.md).

## Qué resuelve

| Estación | Qué hace |
|---|---|
| **Origen** | Registra productores y fincas, dibuja o importa el lindero, revisa bosque, tenencia y solapes, y dice si la finca puede vender a Europa y qué le falta. |
| **Acopio** | Pesa, clasifica el grano según la NTE INEN 176 y liquida a la vista del productor, que recibe un comprobante con QR. Frena las entregas que superan lo que la finca puede producir. |
| **Bodega** | Seca, divide y mezcla lotes sin perder el origen de un solo gramo. Impide mezclar lo que arruinaría el cacao exportable. |
| **Embarques** | Revisa la carga punto por punto, la sella con una huella SHA-256 y entrega el expediente, las fincas en GeoJSON y una página pública para el comprador. |

Además, rastrea cualquier código hacia atrás y hacia adelante, y guarda un historial que delata cualquier alteración.

## Probarlo en tu equipo

Necesitas [Node.js](https://nodejs.org) 22.18 o posterior. La base de datos se descarga con las dependencias.

```bash
npm install
npm run bd      # PostgreSQL local. Déjalo abierto y sigue en otra terminal
npm run demo    # Una asociación ficticia con 35 fincas y 222 compras. Muestra la contraseña al terminar
npm run dev     # Abre http://localhost:5173
```

Cada rol ve lo suyo: entra con `gerencia@`, `campo@`, `acopio@`, `caja@`, `bodega@` o `consulta@demo.tendal.ec`.

Con Docker basta `docker compose up --build` y abrir http://localhost:8400.
Para un servidor con dominio, sigue [docs/operacion.md](docs/operacion.md).

## Cómo está hecho

Un monolito modular en TypeScript: React en la pantalla, Fastify en la API y PostgreSQL 17 debajo. Las reglas del
negocio viven en un paquete sin dependencias de infraestructura que usan por igual la pantalla y el servidor.

```
nucleo/      Reglas del negocio: masa, calidad, precio, cupo, habilitación, lotes, embarque
servidor/    API por contextos (origen, acopio, bodega, embarques…), migraciones y datos de demostración
web/         Aplicación React y páginas públicas
scripts/     Base de datos local y arranque conjunto
docs/        Negocio, arquitectura, reglas y pruebas, manual y operación
```

| Orden | Para qué |
|---|---|
| `npm run pruebas` | Reglas y API, contra un PostgreSQL real (necesita `npm run bd`) |
| `npm run tipos` | Comprobación de tipos de los tres paquetes |
| `npm run construir` | Compila la web en `web/dist` |
| `npm run demo -- --reiniciar` | Borra la demostración y la vuelve a cargar |
| `npm run rescatar -- correo@ejemplo.ec` | Contraseña nueva cuando nadie de Gerencia puede entrar |

## Documentación

- [Negocio](docs/negocio.md): problema, clientes, marco legal, modelo de ingresos y límites del producto
- [Arquitectura](docs/arquitectura.md): estructura, modelo de datos, seguridad y decisiones con sus costos
- [Reglas y pruebas](docs/reglas-y-pruebas.md): objetivos, requisitos, reglas y la prueba que respalda cada una
- [Manual de uso](docs/manual.md): el trabajo de cada rol, paso a paso
- [Operación](docs/operacion.md): despliegue, respaldos y mantenimiento
- [Cómo contribuir](CONTRIBUTING.md) y [registro de cambios](CHANGELOG.md)

## Autor

Damian Saavedra ([@Dammidk](https://github.com/Dammidk))
