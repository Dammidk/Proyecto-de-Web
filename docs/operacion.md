# Operación

Todo cabe en dos contenedores: `tendal` (API y web) y `base` (PostgreSQL 17). Las migraciones se aplican solas al
arrancar.

## En tu equipo

```bash
docker compose up --build
```

Abre http://localhost:8400 y crea una organización. El puerto solo se abre para tu equipo. Para cargar la demostración:

```bash
docker compose exec tendal node servidor/src/demo/cargar.ts
```

Los seis usuarios entran con `Tendal-Demo-2026`. En un servidor que otros pueden abrir, elige otra contraseña:
`docker compose exec -e CLAVE_DEMO=otra-frase-larga tendal node servidor/src/demo/cargar.ts`.

`docker compose down` lo detiene y conserva los datos. Con `-v` los borra.

## En un servidor con Dokploy

> La configuración está validada, pero todavía no se ha instalado en un servidor Dokploy real. Haz la primera
> instalación con un subdominio de prueba.

1. Crea un servicio **Compose** que apunte al repositorio y al archivo `docker-compose.dokploy.yml`.
2. Define `CLAVE_BASE_DE_DATOS` y `CLAVE_DE_CIFRADO`, distintas entre sí. Solo letras y números, porque la primera viaja
   dentro de una dirección. Genera cada una así:

   ```bash
   node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
   ```

   Guarda `CLAVE_DE_CIFRADO` también fuera del servidor y **aparte de los respaldos**. Juntos, quien los encuentre podría
   generar los códigos de todo el equipo.

3. Enruta el dominio al servicio `tendal`, puerto `4100`, con HTTPS. Sin HTTPS nadie podrá entrar: la cookie de sesión
   solo viaja cifrada.
4. Despliega y comprueba que `https://tu-dominio/api/salud` responde.
5. **Crea la primera organización.** Pon `REGISTRO_ABIERTO=true`, despliega, créala en `/entrar`, vuelve a ponerlo en
   `false` y despliega otra vez. Mientras esté abierto, cualquiera puede crear una.

### Si el servidor tiene la versión de transporte

Tendal es otro sistema y no migra aquellos datos. Usa un volumen con otro nombre (`tendal_base`), así que no toca el
anterior. Saca un respaldo, instala Tendal como servicio nuevo y cambia el dominio cuando lo hayas comprobado. El código
anterior está en la rama `archivo/transporte-de-carga`.

## Variables

| Variable | Por defecto | Para qué |
|---|---|---|
| `CLAVE_BASE_DE_DATOS` | obligatoria en producción | Contraseña de PostgreSQL. Cambiarla después exige cambiarla también dentro de la base. |
| `CLAVE_DE_CIFRADO` | obligatoria en producción | Cifra los secretos del código del teléfono. Si cambia, cada persona entra con un código de respaldo y lo activa de nuevo. |
| `REGISTRO_ABIERTO` | `false`; `true` en tu equipo | Crear organizaciones desde la pantalla de entrada |
| `PROXIES_DE_CONFIANZA` | `0`; `1` con Dokploy | Proxies propios delante. De ello depende contar bien los intentos por persona. |
| `COOKIE_SEGURA` | `true` | Solo se apaga en local, sin certificado |
| `NIVEL_DE_LOG` | `info` | `warn` para ver solo problemas |
| `PUERTO_WEB` | `8400` | Puerto en tu equipo |

Sin Docker se usan además `BASE_DE_DATOS`, `PUERTO` y `CARPETA_WEB`. Los detalles están en `.env.example`.

## Respaldos

Un solo archivo lo contiene todo, también los documentos adjuntos. Ejecútalo a diario y guárdalo **fuera** del servidor:

```bash
docker compose exec -T base pg_dump -U tendal -Fc tendal > tendal-$(date +%F).dump
```

Un respaldo que nunca se ha restaurado no es un respaldo. Pruébalo en una base aparte:

```bash
docker compose exec -T base psql -U tendal -d postgres -c "create database prueba_respaldo"
docker compose exec -T base pg_restore -U tendal -d prueba_respaldo --no-owner < tendal-2026-12-18.dump
docker compose exec -T base psql -U tendal -d prueba_respaldo -c "select count(*) from eventos"
docker compose exec -T base psql -U tendal -d postgres -c "drop database prueba_respaldo"
```

En Windows ejecútalos desde Git Bash: PowerShell 5.1 daña los archivos binarios al redirigirlos con `>`.

El archivo contiene cédulas y ubicaciones. Cífralo si sale de tu control.

## Actualizar

1. Saca un respaldo.
2. Despliega la versión nueva. Las migraciones corren solas, cada una en su transacción.
3. Comprueba `/api/salud` y entra.

Las migraciones solo avanzan. Para volver a una versión anterior, restaura el respaldo.

## Acceso perdido

Si nadie de Gerencia puede entrar:

```bash
docker compose exec tendal node servidor/src/contextos/acceso/rescatar.ts correo@ejemplo.ec
```

Entrega una contraseña temporal que vence a las 72 horas, quita el código del teléfono, cierra las sesiones de esa persona y lo
deja anotado en el historial.

## Problemas frecuentes

| Qué pasa | Por qué | Qué hacer |
|---|---|---|
| Entras y vuelve a pedir la contraseña | El sitio se abrió sin HTTPS | Usa `https://` o revisa el certificado |
| «Son demasiados intentos seguidos» a todo el equipo a la vez | `PROXIES_DE_CONFIANZA` no coincide con los proxies reales, y todos parecen la misma dirección | Ajústalo |
| «límite alcanzado» muchas veces en el registro del servidor, con la misma `ip` | Alguien está probando contraseñas o recorriendo direcciones | Los límites ya lo frenan. Si insiste, bloquea esa dirección en el proxy |
| Nadie puede entrar desde la oficina por errores repetidos | Treinta contraseñas equivocadas en una hora | Espera lo que dice el aviso, entra desde otra red o reinicia `tendal`, que olvida la cuenta |
| El contenedor se reinicia y habla de la contraseña | Cambió la variable, pero no la base | Restaura la anterior o cámbiala con `alter role` |
| «Configuración inválida: en producción define CLAVE_DE_CIFRADO» | Falta la variable | Genérala y despliega otra vez |
| «Tu teléfono dejó de estar vinculado» | Cambió `CLAVE_DE_CIFRADO` | Restaura la anterior, o entra con un código de respaldo y activa el teléfono de nuevo |
| El historial aparece roto | Alguien modificó la base por fuera | No cierres embarques. Compara con un respaldo desde el registro señalado. |
