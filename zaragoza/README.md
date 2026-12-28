# ZaraGo

Aplicación móvil para consultar el transporte de Zaragoza y planificar rutas en bici. El Worker sirve `dist/` y las llegadas de bus urbano en `/api/bus/{poste}`. El navegador calcula distancias y consulta directamente los demás servicios. Tras una primera apertura con conexión, se puede usar el plano municipal y el directorio sin red.

## Arranque local

Desde `zaragoza/`, ejecuta `python3 server.py` y abre [localhost:8773](http://localhost:8773). El servidor local sirve `dist/` y reproduce la consulta de autobuses con la biblioteca estándar de Python. Para probar con Wrangler, ejecuta desde `zaragoza/worker/` los comandos `nvm use`, `npm ci` y `npm run dev` y abre [localhost:8787](http://localhost:8787).

## Procedencia de los datos

### Copias incluidas en la aplicación

| Información | Fuente original | Transformación |
| --- | --- | --- |
| Postes de autobús urbanos | Ayuntamiento de Zaragoza, [catálogo 335](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/335) y [JSON de postes](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus.json?rows=500&start=0) | Identificador, coordenadas, nombre y líneas extraídas de `title`. Se retira el prefijo urbano `tuzsa-`. |
| Paradas de tranvía | Ayuntamiento, [JSON de paradas](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/parada-tranvia.json?rows=500&start=0) | Nombre y posición por andén. El primer destino disponible sirve de orientación y puede faltar. |
| Estaciones Bizi | GBFS v2 de Bizi, [station_information](https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_information) | `station_id`, nombre sin número inicial, dirección para búsquedas y posición. |
| Aparcabicis | Ayuntamiento, [JSON de aparcamientos](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/equipamiento/aparcamiento-bicicleta.json?rows=500&start=0) | `plazas` indica capacidad total. Se conserva cada ubicación de un mismo identificador y la última ficha si se repite en el mismo sitio. |
| Red ciclista | Ayuntamiento, [catálogo 3997](https://www.zaragoza.es/web/espacio-de-datos/servicio/catalogo/3997) y [GeoJSON de IDEZar](https://idezar-sig.zaragoza.es/servicios/geoserver/movilidad/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=movilidad:MU2_carriles_bici&outputFormat=application%2Fjson&srsName=EPSG:4326) | La propiedad `tipo_carri` agrupa carriles en calzada, en acera, sendas y vías calmadas. Se excluyen «en construcción» y «no municipal». |
| Calles a 30 km/h | [Jerarquía viaria de IDEZar](https://idezar-sig.zaragoza.es/servicios/geoserver/movilidad/wfs?service=WFS&version=2.0.0&request=GetFeature&typeNames=movilidad:MU1_jerarquia_viaria&outputFormat=application%2Fjson&srsName=EPSG:4326) | Solo geometrías con `limite_vel = 30`. La copia inicial contiene 2.150 tramos de 3.644 registros. |

Las cuatro primeras fuentes generan `dist/data.js` con filas de tipo, identificador, nombre, latitud, longitud y dato adicional. Las capas WFS generan `dist/cycleways.js` y `dist/streets.js`. La jerarquía viaria también genera `dist/basemap.js` con los nombres y tramos del plano local. Los tramos a 30 km/h se referencian por índice para evitar duplicar geometrías. Las coordenadas WGS84 se redondean a seis decimales. Consulta las [condiciones de reutilización del Ayuntamiento](https://www.zaragoza.es/sede/portal/aviso-legal#condiciones).

**Colores de línea.** La paleta `busColors` en `dist/app.js` es manual. Si cambia una línea, contrasta sus colores con las capas del [mapa diurno de Avanza](https://zaragoza.avanzagrupo.com/mapa-de-lineas/) y la [leyenda nocturna](https://zaragoza.avanzagrupo.com/wp-content/uploads/2020/04/Plano_marquesina-nocturna_abril2019.pdf). Los códigos desconocidos aparecen en gris. El icono de parada siempre es azul. El color de L1 y los de las categorías del mapa se definen en la interfaz.

### Consultas desde el navegador

| Información | Fuente y comportamiento |
| --- | --- |
| Bus urbano | ZaraGo consulta [Avanza Web](https://zaragoza.avanzagrupo.com/lineas-y-horarios/), después [Pasobus](https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=864) y finalmente el [Ayuntamiento](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/poste-autobus/tuzsa-864.json). Se usa la primera fuente con previsiones válidas. Las dos primeras dependen de la estructura de páginas públicas y pueden bloquear solicitudes. |
| Tranvía | Consulta directa al [Ayuntamiento](https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/transporte-urbano/parada-tranvia/101.json) por andén. |
| Bicis y anclajes libres | GBFS v2, [station_status](https://zaragoza.publicbikesystem.net/customer/gbfs/v2/en/station_status), unido por `station_id`. Se comprueba si la estación permite retirar o devolver bicis y se descartan respuestas de más de diez minutos. |
| Cartografía | Teselas de [OpenStreetMap](https://www.openstreetmap.org/copyright) en `https://tile.openstreetmap.org/{z}/{x}/{y}.png`. El proveedor recibe las zonas visibles. Respeta su [política de uso](https://operations.osmfoundation.org/policies/tiles/). |
| Trazado, distancia y tiempo estimado | [BRouter](https://brouter.de/brouter) recibe las coordenadas del recorrido, incluidos posibles ajustes de acceso. El tiempo y el porcentaje por tipo de vía se calculan en el dispositivo. |

En el modo normal se solicitan llegadas al abrir una ficha. El botón junto a **Próximas llegadas** permite actualizar la estimación de bus urbano o tranvía. Con conexión y la página visible, la ficha abierta se actualiza cada 30 segundos desde la última consulta. Tras fallos consecutivos, espera 1, 2 y después 4 minutos entre intentos. El botón permite reintentar antes. Si falla una actualización, la ficha señala la hora del último resultado y lo retira a los 45 segundos de recibirlo. En ahorro de datos solo se consulta manualmente. Bizi conserva su intervalo de 45 segundos. Si faltan tiempos, se puede reintentar. En postes urbanos, «Ver en Avanza» abre la [página del poste](https://zaragoza-pasobus.avanzagrupo.com/frm_esquemaparadatime.php?poste=210) solo a petición del usuario. El enlace se oculta al recibir tiempos de cualquier fuente.

El endpoint `GET /api/bus/864` devuelve `source` y `destinos` con línea, destino y tiempo. Ante un fallo total devuelve 503 y una lista vacía. El servidor mantiene las credenciales temporales de la página pública solo durante la consulta. La caché en memoria por instancia conserva hasta 256 postes durante 20 segundos (5 segundos para fallos). Si el formulario de Avanza carece del campo necesario para consultar tiempos, la instancia omite esa fuente durante un minuto para todos los postes y sigue consultando Pasobus y el Ayuntamiento. Las respuestas llevan `no-store` y no se guardan en la copia sin conexión. Mantén sincronizados `worker/src/index.js` y `bus.py`.

### Filtrar llegadas por línea

En **Bus**, pulsa **Líneas** en la cabecera de **Bus cerca** o el botón de lista encima de la ubicación. Ambos funcionan sin conexión. Elige una para ver sus paradas en orden y cambiar de sentido por destino. Los nombres de las cabeceras se conservan en `dist/app.js` a partir de [Líneas y horarios de Avanza](https://zaragoza.avanzagrupo.com/lineas-y-horarios/). Al actualizar los recorridos revisa los postes de salida y las variantes de la 34. Se excluyen las líneas 24, ESP y TRA de los recorridos, las llegadas y el directorio. Se mantienen los postes compartidos con otros servicios. Las circulares muestran una vuelta completa con flechas. El mapa mantiene el encuadre hasta que pulses el botón de ampliar el recorrido. Al cerrar una parada vuelves a la misma posición de la lista. Las líneas sin trazado muestran los postes conocidos en orden alfabético.

Pulsa el distintivo de una línea en la ficha para ver solo sus llegadas y las paradas del sentido seleccionado. El tramo ya recorrido se muestra translúcido. Toca otra parada del recorrido para cambiar el punto de referencia o vuelve a pulsar la línea para quitar el filtro.

En Ci1 y Ci2 se unen los dos tramos de la misma línea para mostrar la vuelta completa. Las flechas indican el sentido de circulación. Solo se atenúa el recorrido entre la cabecera anterior y la parada elegida.

Los trazados de `transit.js` se generan localmente con las capas de IDEZar `MU3_lineas_bus`, `MU3_paradas_BUS` y [MU3_lineas_tranvia](https://zaragoza.es/web/espacio-de-datos/servicio/catalogo/4007) y las [fichas municipales de líneas](https://zaragoza.es/web/espacio-de-datos/servicio/catalogo/335). Antes de proyectar las paradas sobre el trazado, se excluyen los postes urbanos que carecen tanto de `gtfsId` en el directorio como de registro en `MU3_paradas_BUS`. Si desaparece el campo GTFS de todo el directorio urbano, se cancela la actualización. Si falta la asignación del poste, se usa el recorrido más cercano de la línea anunciada a un máximo de 20 m. No se incluyen desvíos en directo. Cuando no hay recorrido asociado, la ficha permite filtrar igualmente y avisa de la falta de trazado. El filtro no solicita datos adicionales.

## Actualización del directorio, los recorridos y la red ciclista

Desde `zaragoza/` basta Python 3 con su biblioteca estándar. La actualización es manual. Los datos en directo, la paleta y las teselas quedan fuera de la descarga.

```sh
bash refresh.sh --check            # Descarga, valida y compara sin escribir
bash refresh.sh                    # Regenera los archivos de datos
bash refresh.sh --only points      # Directorio y recorridos asociados
bash refresh.sh --only transit     # Recorridos a partir del directorio local
bash refresh.sh --only cycleways   # Solo las vías ciclables
bash refresh.sh --only streets     # Calles a 30 km/h y plano municipal
python3 prepare_cycleways.py /ruta/red.geojson --check
python3 prepare_transit.py --check # Equivale a --only transit --check
```

Al actualizar el directorio se regeneran los recorridos con los nuevos postes y andenes. Se comprueba que las dos mitades de Ci1 y Ci2 enlacen en ambos extremos antes de escribir los datos.

Combina `--check` con cualquier modalidad. Para aplicar el GeoJSON local de IDEZar en EPSG:4326, omite `--check`. Una comparación correcta devuelve éxito aunque detecte diferencias. Revisa los recuentos y vuelve a comprobar después de actualizar.

La copia verificada el 27 de diciembre de 2026 contiene 950 postes urbanos, 50 andenes, 276 estaciones Bizi y 2.156 aparcabicis. La red contiene 978 polilíneas en calzada, 884 en acera, 70 sendas y 123 tramos calmados. Son referencias para detectar anomalías, no límites del script.

Si cambia una fuente, revisa las URL y los campos en `prepare.py` y `prepare_transit.py` o la capa WFS y `TYPES` en `prepare_cycleways.py`. La paginación sigue `totalCount` y avanza según las filas recibidas. El servicio de aparcabicis puede repetir el desplazamiento cero. Se comprueba también el contenido de cada página. Si falla la descarga o validación, se conservan las copias anteriores. Cada archivo se sustituye por separado una vez preparado el conjunto.

## Comprobaciones antes de la beta privada

```sh
# Desde zaragoza/
python3 prepare_offline.py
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

Las [solicitudes estáticas](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) son gratuitas e ilimitadas. [Workers Free](https://developers.cloudflare.com/workers/platform/limits/) admite 20.000 archivos por versión, hasta 25 MiB por archivo. El límite de 100.000 solicitudes dinámicas diarias por cuenta se restablece a medianoche UTC. Los archivos estáticos se sirven antes del código del Worker. Cada petición de llegadas urbanas consume una solicitud dinámica, incluso si hay un resultado en memoria. Cada consulta realiza hasta cuatro peticiones externas. Con 30 segundos entre actualizaciones, una ficha visible genera unas 120 solicitudes automáticas por hora. La cuota se comparte con los demás Workers. Al agotarse Workers Free, las consultas pueden fallar y la ficha ofrece el enlace manual. No habilites facturación por uso. Si un proveedor externo limita peticiones, la función correspondiente puede quedar sin datos. No hay sustitución por servicios de pago.

## Configuración y gestos

En Configuración elige Sistema, Claro u Oscuro y qué servicios aparecen en los filtros, el mapa, los resultados y los favoritos. Se recuerda la elección en el dispositivo. El filtro se mantiene al cerrar fichas, buscar, consultar favoritos y planificar o finalizar rutas. Si desactivas el servicio seleccionado en Configuración, queda sin selección. Vuelve a pulsar cualquier filtro activo para deseleccionarlo y ocultar los puntos y la tarjeta inferior. Se mantienen la visibilidad de la red ciclista y el resumen de ruta si estaba abierto. Al volver a seleccionar un filtro reaparecen los puntos. Los desplazamientos automáticos se animan salvo si el dispositivo solicita reducir el movimiento.

Los marcadores tienen un tamaño uniforme por nivel de zoom. Hasta el nivel 15, «Todos» oculta los puntos pequeños y los filtros individuales los muestran en color. En los niveles 16, 17 y 18 o superior, los iconos miden 22, 28 y 34 píxeles respectivamente. Junto al GPS se separan sin reducir su tamaño. Los aparcabicis de la misma calle separados entre sí por un máximo de 15 metros comparten marcador. La ficha permite elegir cada registro municipal por separado sin sumar sus capacidades. En el filtro Bizi, desde el nivel 16 los óvalos de disponibilidad sustituyen a los iconos si caben para todas las estaciones visibles. Los óvalos muestran las bicis disponibles. El botón sobre el de ubicación permite alternar entre bicis y anclajes libres. La punta señala la ubicación real de la estación. Un guion indica un dato desconocido. Si no hay datos o falta espacio, solo se muestran los iconos en toda la vista.

Para ajustar el zoom con una mano, toca dos veces el mapa y mantén el segundo toque. Arrastra hacia abajo para acercar o hacia arriba para alejar.

Mantén pulsado el mapa o haz clic derecho para colocar un pin. Al colocar o retirar un pin se conserva el filtro activo. La lista se ordena desde el pin. Si no hay una ruta en curso, el botón superior «Ruta en bici» usa el pin como destino. Si ya hay una ruta, ese botón recupera su resumen. «Ruta aquí» permite elegir el pin como nuevo destino en ambos casos. La cruz retira el pin. En Android, el botón o gesto Atrás pliega la tarjeta abierta sin perder la selección ni la ruta. Con la tarjeta plegada, Atrás vuelve a navegar normalmente. Desliza desde el tirador o la cabecera de la tarjeta inferior para cambiar su altura. Arrastra hasta el borde inferior para ocultarla sin perder la selección. Desliza desde ese borde hacia arriba para recuperarla. La lista conserva su desplazamiento propio.

El resumen móvil tiene tres alturas. Plegado muestra tiempo, distancia, perfil y porcentaje de vías ciclistas. A media altura añade el selector de ruta, el desnivel disponible y los extremos editables. Al desplegarlo por completo aparecen los avisos, el desglose por tipo de vía y la acción de finalizar. **Detalles** abre directamente esta vista y **Menos** vuelve a la altura media. Si falta espacio se puede desplazar el contenido bajo la cabecera.

Una ruta calculada se conserva al consultar fichas y favoritos durante la sesión. En **Ver ruta**, toca **Origen** o **Destino** para cambiarlo o usa las flechas para intercambiarlos. Pulsa **Recalcular ruta** para aplicar los cambios o **Cancelar edición** para recuperar los puntos anteriores. Al elegir **Ruta aquí** en un pin o **Ruta en bici** en una ficha, el trazado anterior sigue visible hasta que se dibuja el nuevo. Si el cálculo falla, puedes reintentarlo o cerrar el planificador para recuperar la ruta anterior. Pulsa el botón general de rutas para recuperar el resumen y **Finalizar ruta** o su cruz para borrarla. Recargar la página descarta el recorrido.

## Ubicación

Al abrir el planificador y al intercambiar los extremos se actualiza «Mi ubicación» si hay permiso. Antes de calcular, se espera una posición nueva cuando se usa ese origen o destino. Si falla la lectura, se puede reintentar o elegir un punto manualmente. Las posiciones elegidas en el mapa y las rutas ya calculadas se mantienen fijas.

Con permiso concedido se solicita la ubicación al abrir, al volver a primer plano y cada 45 segundos con la página visible. Si iOS devuelve `prompt` tras una autorización previa, ZaraGo intenta obtener la posición una vez al abrir o volver a la app. El temporizador no repite esa solicitud de permiso. Si la primera lectura automática falla por tiempo de espera o por falta temporal de señal, se reintenta una vez tras 1,5 segundos. Con el permiso denegado no hay intentos automáticos. Plaza de España sirve de referencia inicial, sin marcador de ubicación. El punto aparece al recibir la posición y pasa de azul a gris tras dos minutos. No se guardan coordenadas.

## Información legal de la beta

Configuración incluye el aviso de uso, privacidad, almacenamiento local y enlaces a los proveedores. Antes de abrir la aplicación al público, revisa el alcance de la [LSSI, artículos 10 y 22](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758) y del [RGPD, artículo 13](https://eur-lex.europa.eu/legal-content/ES/TXT/?uri=CELEX%3A32016R0679). Según corresponda, completa la identificación y contacto del responsable, bases jurídicas, destinatarios, transferencias, conservación y ejercicio de derechos mediante información pública autorizada fuera del repositorio. El aviso actual describe la beta privada.

## Añadir a la pantalla de inicio

Abre el sitio por HTTPS y completa el acceso en el navegador. En iPhone o iPad, usa Compartir → Añadir a pantalla de inicio en Safari y activa «Abrir como app web» si aparece. En Chrome para Android, abre el menú y selecciona «Añadir a pantalla de inicio» o «Instalar aplicación». El sistema puede volver a solicitar identificación al abrir la app.

### Sin conexión y ahorro de datos

Abre ZaraGo con conexión **desde el icono instalado** y espera a que Configuración → Mapa y conexión indique «Disponible sin conexión en este dispositivo». El navegador y la app instalada pueden tener almacenamientos distintos. Prueba a cerrar la app y abrirla en modo avión. Si el sistema libera espacio o borras los datos del sitio, vuelve a abrirla con conexión.

- Sin red se puede explorar el plano municipal, buscar paradas, ver líneas y recorridos por sentido, consultar favoritos, estaciones Bizi, aparcabicis y la red ciclista. La ubicación depende del dispositivo. El plano solo cubre las vías incluidas en la capa municipal. Puede tener huecos, sobre todo fuera del casco urbano.
- En **Mapa** elige **Automático**, **Mapa local** u **OpenStreetMap (OSM)**. La elección se guarda en el dispositivo. Automático usa OSM salvo con ahorro de datos. El mapa local nunca solicita teselas externas. Si eliges OSM se usa con cobertura incluso en modo de ahorro. Sin red se muestra el plano municipal hasta recuperar la conexión.
- Activa **Ahorro de datos** para detener las consultas automáticas de llegadas y disponibilidad de Bizi. Si el navegador comunica que está ahorrando datos se activa inicialmente. Los botones de consulta permiten solicitar llegadas y disponibilidad de Bizi de forma manual. Se necesita conexión para esas consultas y para calcular nuevas rutas ciclistas. Una ruta ya calculada sigue en la sesión hasta cerrar o recargar.
- La aplicación no descarga teselas de OpenStreetMap para usarlas sin conexión. Si el mapa en línea falla, cambia al plano municipal. Este plano se dibuja en el dispositivo y no usa un proveedor adicional.

### Copia local y control de acceso

La navegación en línea pasa por Cloudflare Access. El service worker devuelve las redirecciones y los errores HTTP sin sustituirlos. Si la red falla al abrir `/` o `/index.html`, sirve la interfaz estática generada durante la preparación. La copia contiene únicamente archivos de la aplicación y datos públicos. No almacena respuestas de autenticación, cookies, coordenadas personales, consultas de transporte ni rutas calculadas. Las peticiones en directo usan `no-store`.

Quien tenga acceso al dispositivo puede abrir la copia sin red y ver los favoritos y preferencias locales. La retirada del acceso en el servidor no borra los datos locales. Para retirarlos borra el almacenamiento del sitio o de la app. El sistema puede desalojar la copia si falta espacio. No se contrata almacenamiento externo.

### Versiones de ZaraGo

El archivo `VERSION` define el número que aparece al final de Configuración, también sin conexión. Usa `X.Y.Z` y aumenta el último número para correcciones, el segundo para funciones nuevas y el primero para cambios incompatibles.

1. Edita `VERSION` y ejecuta `python3 prepare_offline.py` desde `zaragoza/`.
2. Revisa los cambios, ejecuta `python3 -m unittest` y haz el commit de la entrega.
3. Ejecuta `python3 prepare_offline.py --tag`. Crea una etiqueta anotada local como `zarago-v0.1.0` sobre el commit actual. Comprueba que no quedan cambios pendientes en ZaraGo y que la copia local está actualizada. No reemplaza etiquetas existentes ni las publica.

`python3 prepare_offline.py` actualiza las URL versionadas de `dist/index.html` y la primera línea generada de `dist/sw.js`. Ejecútalo tras editar la interfaz antes de probar con un service worker instalado. Los scripts de datos y `npm run deploy` lo ejecutan automáticamente. Al añadir recursos, actualiza la lista explícita de archivos. Si cambias fuentes, actualiza el parámetro `v` en CSS con los primeros diez caracteres del SHA-256. Los recursos sin cambios se reutilizan y la versión anterior se conserva hasta que se instala la nueva.

## Cálculo de rutas

Cada cálculo realiza como máximo tres consultas a BRouter. Se comprueba cada respuesta mediante las etiquetas de vía que entrega BRouter, en ambos perfiles. La ruta original y sus reintentos usan el [perfil Fastbike](https://brouter.de/brouter/profiles2/fastbike.brf) con `alternativeidx=0`. Si se detecta un conflicto se conserva la ruta, se avisa en Detalles y se resaltan en rojo con rayas blancas los tramos localizables. Se consideran el sentido de recorrido, las rotondas y las excepciones ciclistas. La capa de IDEZar distingue carriles unidireccionales sin especificar la orientación legal. Una etiqueta ausente o desactualizada puede impedir detectar la infracción.

Ante un fallo temporal se repite una vez con las mismas coordenadas. Si BRouter no encuentra un acceso, la app prueba puntos cercanos del directorio local (paradas de bus, estaciones Bizi o aparcabicis) a un máximo de 100 m de los puntos elegidos.

El punto blanco de origen y el pin rojo de destino conservan las posiciones originales. A partir de 10 m de diferencia, la línea discontinua indica la separación en línea recta hasta el trazado. No verifica que ese tramo se pueda recorrer. Si un extremo del trazado queda a más de 150 m, se pide elegir otro punto. La distancia procede de BRouter. Por defecto se muestra el tiempo de BRouter para cada perfil (campo `total-time` en segundos). En **Configuración → Ruta en bici → Velocidad media en bici** puedes elegir una velocidad fija para ambos recorridos. El cálculo local usa 5 km/h en tramos peatonales. Si falta el tiempo de BRouter y no has elegido velocidad, se estima a 15 km/h. Redondea al minuto más próximo, con un mínimo de un minuto. El cálculo local no modela por separado semáforos, pendientes ni esperas.

## Red ciclista y desglose de rutas

El mapa superpone la red en Bizi, Aparcabicis y Ruta en bici. En móvil pulsa **Detalles** tras calcular. El análisis local divide el recorrido en segmentos de hasta 3 m, compara su centro con la red municipal (hasta 8 m de separación y 30° de diferencia en ambos sentidos) y asigna una sola categoría por segmento. La red ciclista tiene prioridad sobre la jerarquía viaria. Las calles de 30 km/h se contabilizan como pacificadas en el recorrido sin superponerlas en el mapa ni reclasificar tramos ciclistas o peatonales identificados. Sin coincidencia municipal usa el tipo de vía de [OpenStreetMap](https://www.openstreetmap.org/copyright) cuando BRouter lo identifica. No se infiere que una calle sea pacificada solo por ser residencial. Si faltan datos se indica «Sin identificar».

El porcentaje de vías ciclistas suma carriles bici en calzada y acera, sendas y vías ciclistas identificadas por OSM. Las vías pacificadas se muestran aparte. Las distancias se ajustan al total de BRouter y excluyen las conexiones discontinuas. Son estimaciones, especialmente en cruces o vías paralelas.

### Ruta por defecto

En Configuración → Ruta en bici elige **Más corta** (`fastbike`) o **Segura** ([Safety](https://brouter.de/brouter/profiles2/safety.brf), `safety`). El navegador recuerda la preferencia. El modo Manual anterior equivale a Más corta y Automático a Segura. Si solo se recibe una opción, se muestra esa.

Ambos perfiles usan el trazado original de BRouter con `alternativeidx=0`. La red municipal solo interviene en la visualización y el desglose. Puedes alternar las rutas sin consultas adicionales.
