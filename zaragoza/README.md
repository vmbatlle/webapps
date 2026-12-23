# ZaraGo

Aplicación móvil para consultar el transporte de Zaragoza y planificar rutas en bici. El Worker sirve únicamente `dist/`. El navegador busca en el directorio local, calcula distancias y consulta directamente los servicios externos. La beta requiere conexión a Internet.

## Arranque local

Desde `zaragoza/`, ejecuta `python3 server.py` y abre [localhost:8773](http://localhost:8773). Solo se sirve `dist/` en la interfaz local. Para probar con Wrangler, ejecuta desde `zaragoza/worker/` los comandos `nvm use`, `npm ci` y `npm run dev` y abre [localhost:8787](http://localhost:8787).

## Procedencia de los datos

### Copias incluidas en la aplicación

| Información | Fuente original | Transformación |
| --- | --- | --- |
| Postes de autobús urbanos y rurales | Ayuntamiento de Zaragoza, [catálogo 335](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/335) y [JSON de postes](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus.json?rows=500&start=0) | Identificador, coordenadas, nombre y líneas extraídas de `title`. Se retira el prefijo urbano `tuzsa-`. |
| Paradas de tranvía | Ayuntamiento, [JSON de paradas](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/parada-tranvia.json?rows=500&start=0) | Nombre y posición por andén. El primer destino disponible sirve de orientación y puede faltar. |
| Estaciones Bizi | GBFS v2 de Bizi, [station_information](https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_information) | `station_id`, nombre sin número inicial, dirección para búsquedas y posición. |
| Aparcabicis | Ayuntamiento, [JSON de aparcamientos](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/equipamiento/aparcamiento-bicicleta.json?rows=500&start=0) | `plazas` indica capacidad total. Se conserva cada ubicación de un mismo identificador y la última ficha si se repite en el mismo sitio. |
| Red ciclista | Ayuntamiento, [catálogo 3997](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3997) y [GeoJSON de IDEZar](https://idezar-sig.zaragoza.es/servicios/geoserver/movilidad/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=movilidad:MU2_carriles_bici&outputFormat=application%2Fjson&srsName=EPSG:4326) | La propiedad `tipo_carri` agrupa carriles en calzada, en acera, sendas y vías calmadas. Se excluyen «en construcción» y «no municipal». |

Las cuatro primeras fuentes generan `dist/data.js` con filas de tipo, identificador, nombre, latitud, longitud y dato adicional. La última genera `dist/cycleways.js`. Las coordenadas WGS84 se redondean a seis decimales. Consulta las [condiciones de reutilización del Ayuntamiento](https://www.zaragoza.es/sede/portal/aviso-legal#condiciones).

**Colores de línea.** La paleta `busColors` en `dist/app.js` es manual. Si cambia una línea, contrasta sus colores con las capas del [mapa diurno de Avanza](https://zaragoza.avanzagrupo.com/mapa-de-lineas/) y la [leyenda nocturna](https://zaragoza.avanzagrupo.com/wp-content/uploads/2020/04/Plano_marquesina-nocturna_abril2019.pdf). Los códigos desconocidos aparecen en gris. El icono de parada siempre es azul. El color de L1 y los de las categorías del mapa se definen en la interfaz.

### Consultas desde el navegador

| Información | Fuente y comportamiento |
| --- | --- |
| Próximas llegadas | Ayuntamiento, campo `destinos` del [poste urbano de ejemplo](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus/tuzsa-210.json) o del [andén de ejemplo](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/parada-tranvia/101.json). Se sustituye el número por el de la ficha abierta. Los postes rurales carecen de previsión. |
| Bicis y anclajes libres | GBFS v2, [station_status](https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_status), unido por `station_id`. Se comprueba si la estación permite retirar o devolver bicis y se descartan respuestas de más de diez minutos. |
| Cartografía | Teselas de [OpenStreetMap](https://www.openstreetmap.org/copyright) en `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. El proveedor recibe las zonas visibles. Respeta su [política de uso](https://operations.osmfoundation.org/policies/tiles/). |
| Trazado, distancia y tiempo estimado | [BRouter](https://brouter.de/brouter) recibe las coordenadas del recorrido, incluidos posibles ajustes o un punto intermedio. El porcentaje por tipo de vía se calcula en el dispositivo. |

Las llegadas se solicitan al abrir la ficha. Cada 45 segundos, con la página visible, se renuevan el estado de Bizi y las llegadas de la ficha abierta. Si faltan tiempos, se puede reintentar. En postes urbanos, «Ver en Avanza» abre la [página del poste](https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=210) solo a petición del usuario. El enlace se oculta al recibir tiempos municipales.

## Actualización del directorio y de la red ciclista

Desde `zaragoza/` basta Python 3 con su biblioteca estándar. La actualización es manual. Los datos en directo, la paleta y las teselas quedan fuera de la descarga.

```sh
bash refresh.sh --check            # Descarga, valida y compara sin escribir
bash refresh.sh                    # Regenera ambos archivos
bash refresh.sh --only points      # Solo el directorio
bash refresh.sh --only cycleways   # Solo las vías ciclables
python3 prepare_cycleways.py /ruta/red.geojson --check
```

Combina `--check` con cualquier modalidad. Para aplicar el GeoJSON local de IDEZar en EPSG:4326, omite `--check`. Una comparación correcta devuelve éxito aunque detecte diferencias. Revisa los recuentos y vuelve a comprobar después de actualizar.

La copia verificada el 23 de diciembre de 2026 contiene 1.271 postes, 50 andenes, 276 estaciones Bizi y 2.156 aparcabicis. La red contiene 978 polilíneas en calzada, 884 en acera, 70 sendas y 123 tramos calmados. Son referencias para detectar anomalías, no límites del script.

Si cambia una fuente, revisa las URL y los campos en `prepare.py` o la capa WFS y `TYPES` en `prepare_cycleways.py`. La paginación sigue `totalCount` y avanza según las filas recibidas. El servicio de aparcabicis puede repetir el desplazamiento cero. Se comprueba también el contenido de cada página. Si falla la descarga o validación, se conservan las copias anteriores. Cada archivo se sustituye por separado una vez preparado el conjunto.

## Comprobaciones antes de la beta privada

```sh
# Desde zaragoza/
python3 -m unittest
git diff --check
cd worker
nvm use
npm ci
npm test
npm run deploy -- --dry-run
```

El último comando comprueba el empaquetado local sin subir archivos. Revisa también los archivos nuevos con `git status --short`, el contenido de `dist/` y las [reglas de privacidad y coste](../AGENTS.md). Las capturas HAR, credenciales y archivos privados deben quedar fuera de Git y de `dist/`.

Antes de publicar, verifica en la cuenta el plan gratuito, el consumo compartido y que Cloudflare Access proteja **todo** `zarago.vmbatlle.com`, incluidos los recursos estáticos, para una única cuenta autorizada. El comodín `*.zarago.vmbatlle.com` por sí solo no cubre el dominio base. Comprueba también cualquier URL de previsualización habilitada. Tras publicar, prueba el acceso anónimo a la página y a los archivos en una sesión nueva.

Las [solicitudes estáticas](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) son gratuitas e ilimitadas. [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) admite 20.000 archivos por versión, hasta 25 MiB por archivo. El límite de 100.000 solicitudes dinámicas diarias por cuenta se restablece a medianoche UTC. ZaraGo sirve archivos estáticos. Si se agotan los límites gratuitos, detén la operación afectada. Si un proveedor externo limita peticiones, la función correspondiente puede quedar sin datos. No hay sustitución por servicios de pago.

## Tema

El selector junto a Favoritos permite elegir Sistema, Claro u Oscuro. Sistema sigue los cambios del dispositivo en tiempo real. La elección se guarda en el navegador de cada dispositivo.

## Ubicación al iniciar

ZaraGo solicita una posición actual al abrirse solo si el navegador confirma que ya tiene permiso. Si el permiso está pendiente, denegado o no se puede comprobar, el mapa comienza en Plaza de España. El botón de ubicación permite solicitarla manualmente. La app no guarda las coordenadas ni mantiene un seguimiento continuo.

## Añadir a la pantalla de inicio

Abre el sitio por HTTPS y completa el acceso en el navegador. En iPhone o iPad, usa Compartir → Añadir a pantalla de inicio en Safari y activa «Abrir como app web» si aparece. En Chrome para Android, abre el menú y selecciona «Añadir a pantalla de inicio» o «Instalar aplicación». El sistema puede volver a solicitar identificación al abrir la app.

El manifiesto se solicita con las credenciales de la sesión. No excluyas el manifiesto, los iconos ni otras rutas de Cloudflare Access. El navegador revalida la página y el código propio en cada carga. Los iconos de instalación se guardan un día. Las librerías y fuentes tienen un año de caché privada. Al sustituir una de ellas, actualiza el parámetro `v` de su URL en HTML o CSS con los primeros diez caracteres del SHA-256 del archivo.

El service worker solo proporciona un aviso sin conexión. No almacena la sesión, la página privada, las consultas de transporte ni mapas. Las consultas de la app usan `no-store`.

## Cálculo de rutas

Cada cálculo realiza como máximo dos consultas a BRouter. Ante un fallo temporal se repite una vez con las mismas coordenadas. Si BRouter no encuentra un acceso, la app prueba puntos cercanos del directorio local (paradas de bus, estaciones Bizi o aparcabicis) a un máximo de 100 m de los puntos elegidos.

Los marcadores A y B conservan las posiciones originales. A partir de 10 m de diferencia, la línea discontinua indica la separación en línea recta hasta el trazado. No verifica que ese tramo se pueda recorrer. Si un extremo del trazado queda a más de 150 m, se pide elegir otro punto. La duración y la distancia corresponden al recorrido calculado por BRouter.

## Red ciclista y desglose de rutas

El mapa superpone la red en Bizi, Aparcabicis y Ruta en bici. En móvil pulsa **Detalles** tras calcular. El análisis local divide el recorrido en segmentos de hasta 3 m, compara su centro con la red municipal (hasta 8 m de separación y 30° de diferencia en ambos sentidos) y asigna una sola categoría por segmento. Sin coincidencia municipal usa el tipo de vía de [OpenStreetMap](https://www.openstreetmap.org/copyright) cuando BRouter lo identifica. No se infiere que una calle sea pacificada solo por ser residencial. Si faltan datos se indica «Sin identificar».

El porcentaje de vías ciclistas suma carriles bici en calzada y acera, sendas y vías ciclistas identificadas por OSM. Las vías pacificadas se muestran aparte. Las distancias se ajustan al total de BRouter y excluyen las conexiones discontinuas. Son estimaciones, especialmente en cruces o vías paralelas.

### Preferencia por vías ciclistas

Si la primera ruta incluye al menos 100 m de otras calzadas y menos del 95 % de vías ciclistas, se prueba el perfil `safety` de BRouter. La comparación se omite si ya se usó un reintento. El máximo sigue siendo dos consultas por cálculo y la segunda opción tiene un plazo de cinco segundos.

Se exige ganar al menos tres puntos porcentuales de vías ciclistas y reducir otras calzadas en al menos 50 m. El desvío máximo es del 10 % de la distancia y tres minutos adicionales. Se descartan alternativas que añadan más de 60 m peatonales, 30 m sin identificar o 20 m de separación adicional en cualquier acceso. Se compara el itinerario completo, sin interpolar atajos.

Para la segunda consulta se busca el tramo de calzada más largo de más de 80 m entre dos tramos ciclistas que tenga una vía ciclista municipal aproximadamente paralela a entre 8 y 50 m en su zona central. Si existe, se añade un punto intermedio sobre esa vía al perfil `safety`. BRouter calcula el recorrido y las conexiones. El punto intermedio no cambia por sí mismo el color de la ruta ni los umbrales de selección. Si la alternativa falla se conserva la ruta inicial.
