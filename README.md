# Aplicaciones web

| Proyecto | Función | Desarrollo local |
| --- | --- | --- |
| [Calendario de Zaragoza](pdf-calendar-crafter/README.md) | Generar un PDF anual con festivos del BOA y Aragón Open Data | Desde su carpeta ejecuta `python3 -m http.server 8080 --bind 127.0.0.1`. |
| [Calendario académico](ics-calendar-filter/README.md) | Buscar horarios de la EINA, filtrar asignaturas y exportar archivos ICS | Abre `ics-calendar-filter/index.html` para cargar un calendario local. La búsqueda requiere el Worker. |
| [ZaraGo](zaragoza/README.md) | Consultar la movilidad de Zaragoza y planificar rutas en bici | Ejecuta `cd zaragoza && python3 server.py` y abre [localhost:8773](http://localhost:8773). |

El calendario de Zaragoza es estático y genera el PDF en el navegador. Los proyectos de calendario académico y ZaraGo tienen su propio Worker y configuración de despliegue. Los archivos de `zaragoza/dist/` incluyen el frontend, el directorio de movilidad, la red ciclista y las licencias de las dependencias distribuidas con la aplicación.

Consulta las [fuentes de datos de ZaraGo](zaragoza/README.md#procedencia-de-los-datos) y cómo regenerarlas. Desde `zaragoza/`, `bash refresh.sh --check` compara las copias con los servicios públicos sin escribir archivos.

## Publicación y privacidad

Antes de publicar, revisa [las reglas del repositorio](AGENTS.md). Comprueba los dominios en cada `wrangler.toml`, las políticas de acceso y el plan de la cuenta de destino. Guarda las credenciales fuera de Git. Los archivos ignorados siguen siendo accesibles si se sirve el directorio completo.

Cloudflare Access controla el acceso al despliegue de ZaraGo. Si publicas el repositorio, cualquiera podrá leer el código y ejecutar su propia copia.

## Pruebas

Desde `zaragoza/`, ejecuta `python3 -m unittest` para comprobar los scripts de actualización con datos sintéticos. Con Node.js 24 y npm, instala las dependencias y ejecuta las pruebas de ZaraGo desde `zaragoza/worker/`.

```sh
npm ci
npm test
```
