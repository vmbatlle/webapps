# Calendario de Zaragoza

Genera un PDF de doce páginas A4 apaisadas, una por mes. Las semanas empiezan el lunes. Los domingos y festivos de Zaragoza capital aparecen en rojo. Cuando el mes ocupa seis semanas, las últimas fechas comparten casilla con las de la semana anterior mediante una diagonal.

## Uso local

Desde esta carpeta ejecuta `python3 -m http.server 8080 --bind 127.0.0.1` y abre [la aplicación](http://127.0.0.1:8080/). Requiere HTTP para los módulos.

Elige el año y, si quieres, activa la repetición del mes al pie de página. Las flechas cambian la vista previa. **Descargar PDF** guarda siempre el año completo. Para abrir directamente un año puedes usar [el ejemplo de 2027](http://127.0.0.1:8080/?year=2027).

## Cómo se obtienen los festivos

Al abrirse y al cambiar de año, la web busca por título en los [datos abiertos del BOA](https://www.boa.aragon.es/). Lee el texto del decreto autonómico y la entrada exacta de Zaragoza en la resolución de fiestas locales. El año se comprueba en el título porque la disposición suele publicarse el año anterior. La interfaz enlaza las fuentes utilizadas.

El selector abarca desde 2026, primer año comprobado con este formato, hasta el siguiente al actual. La aparición en el selector no implica que se hayan publicado las fechas. Si el BOA no permite extraer un calendario completo, se consulta el [catálogo de Aragón Open Data](https://opendata.aragon.es/aod/api/3/action/package_search?q=festivos&rows=100) y se buscan los dos CSV compatibles (municipio INE 50297).

Se exigen 12 fechas comunes y dos locales, válidas y distintas. No se guardan fechas en disco. Los años nuevos no requieren editar el código mientras se mantengan los formatos, los permisos CORS y la estructura de las publicaciones. El lector no interpreta correcciones en prosa libre.

### Consulta y lectura del BOA

La [consulta de ejemplo para 2027](https://www.boa.aragon.es/cgi-bin/EBOA/BRSCGI?CMD=VERLST&BASE=BOLE&DOCS=1-20&SEC=OPENDATABOAJSONELI&OUTPUTMODE=JSON&SORT=-PUBL&SEPARADOR=&TITU=fiestas+Y+2027) usa `TITU=fiestas+Y+2027`. El lector de [festivos.js](festivos.js) procesa el JSON en ISO-8859-1.

1. Filtra por tipo de disposición y año del calendario en `Titulo`. Rechaza una respuesta truncada.
2. Divide `Texto` por los saltos HTML. En el decreto toma la fecha al comienzo de cada línea, incluso cuando después se menciona otra fecha por traslado.
3. En el anexo municipal busca una línea que empiece por `Zaragoza.` o `Zaragoza:` y extrae sus dos fechas. Usa `DOCN` para enlazar cada publicación.

## Pruebas

Ejecuta `node --test calendario.test.mjs` desde esta carpeta con Node.js 24 o posterior. Las pruebas usan datos sintéticos sin conexión. Para comprobar la integración en el navegador, selecciona un año publicado y verifica que figuren los enlaces oficiales junto al recuento de festivos.

## Publicación y coste

Para GitHub Pages el contenido público se limita a index.html, style.css, app.js, calendario.js y festivos.js, juntos en la misma carpeta. No publicar los PDF originales ni servir la raíz completa del repositorio. Sin compilación, analítica, credenciales ni backend. Antes de activar Pages comprobar que la cuenta y el repositorio público admiten uso gratuito sin cargos y revisar el consumo conjunto.

[Límites de Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) de 1 GB publicado, 100 GB mensuales de transferencia y 10 compilaciones por hora como límites flexibles para publicación desde rama. Suspender publicación y usar la copia local si se agotan. Las consultas públicas no requieren cuenta ni facturación. No se presupone una cuota garantizada. Por selección se realiza una búsqueda en el BOA (hasta 20 resultados, ocho segundos) y, si falla, una consulta al catálogo (hasta 100 resultados) y como máximo dos descargas CSV. Ante datos insuficientes o agotado el plazo total de doce segundos se desactiva la descarga y se ofrece un reintento manual. Sin acceso a las fuentes oficiales no se generan calendarios. La vista previa y el PDF se generan en el navegador.
