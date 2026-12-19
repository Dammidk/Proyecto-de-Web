# 0013. Una imagen, y TypeScript sin compilar en el servidor

Aceptada el 18 de diciembre de 2026.

## Contexto

Quien opere Tendal será probablemente una sola persona, con un servidor modesto. Cada pieza que haya que compilar,
desplegar o coordinar es una ocasión de equivocarse.

## Decisión

- **Una sola imagen de Docker.** La API sirve también la web compilada. Mismo dominio, así que no hace falta CORS y la
  cookie puede ser estricta.
- **Node ejecuta el TypeScript del servidor tal cual**, quitando los tipos al cargarlo. Los errores señalan la línea real.
- **Las migraciones corren al arrancar**, numeradas y cada una en su transacción.
- **El contenedor no puede hacer casi nada:** usuario sin privilegios, disco de solo lectura y ninguna capacidad extra.

## Alternativas

- **Web en un servicio estático y API aparte.** Dos despliegues que pueden quedar en versiones distintas.
- **Compilar el servidor.** Un paso más, mapas de fuentes y una carpeta que puede quedar vieja.

## Qué cuesta

- No se puede usar sintaxis que genere código, como `enum`, y las importaciones llevan la extensión `.ts`.
- La API reparte también los archivos de la web. Con mucho tráfico convendría una CDN delante.

## Cuándo revisarla

Si hiciera falta más de un servidor. Las sesiones ya están en la base, pero el límite de peticiones se cuenta en la
memoria de cada proceso y habría que compartirlo.
