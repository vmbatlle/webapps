# ZaraGo

## Cloudflare Workers

**Beta privada.** El comando de despliegue de este repositorio conecta el dominio. Antes de ejecutarlo, comprueba que Cloudflare Access protege todo `zarago.vmbatlle.com`, incluida la API, con una única regla Allow para tu correo y sin excepciones. Verifica después que una sesión anónima no puede abrir la web, los archivos ni la API.

Comprueba antes de cada despliegue que la cuenta sigue en Workers Free. El límite de 100.000 solicitudes dinámicas diarias se comparte con los demás Workers de la cuenta y se restablece a medianoche UTC. Si se agota, las consultas al Worker pueden fallar y la ficha ofrece el enlace a Avanza. Los recursos estáticos servidos directamente no consumen esa cuota. No actives planes de pago para aumentar los límites.

El Worker `zarago` sirve los archivos de `dist/` y la ruta `GET /api/avanza/{poste}` en el mismo dominio, `zarago.vmbatlle.com`. Los archivos estáticos tienen prioridad. El Worker procesa la tabla de Avanza con HTMLRewriter y guarda únicamente respuestas válidas en caché durante 15 segundos.

Desde la carpeta `zaragoza`, usa Node.js 24 para iniciar el entorno local en http://localhost:8787.

```bash
cd worker
nvm use
npm ci
npm test
npm run dev
```

Para publicar, desde `zaragoza/worker`, inicia sesión con una cuenta que pueda administrar Workers y la zona `vmbatlle.com`. Comprueba la cuenta seleccionada y el dominio de `wrangler.toml` antes de publicar.

```bash
nvm use
npx wrangler login
npx wrangler whoami
npm run deploy -- --dry-run
npm run deploy
```

Comprueba la página principal y `https://zarago.vmbatlle.com/api/avanza/688`. Un 502 indica que no se ha podido obtener una tabla válida de Avanza. Las pruebas automáticas usan respuestas simuladas. El acceso en directo depende del operador.

## Servidor Python opcional

Ejecuta `python3 server.py` y abre http://localhost:8773. Para usar la geolocalización desde otro dispositivo, publica el servidor tras un proxy HTTPS. La aplicación requiere Internet. Los favoritos se guardan en el navegador.

El directorio inicial procede del Ayuntamiento de Zaragoza (postes de bus, paradas de tranvía y aparcabicis) y del feed GBFS de Bizi. Para renovarlo ejecuta `bash refresh.sh` con curl y Python 3. La disponibilidad de Bizi y las llegadas se consultan en el navegador. Si la consulta de bus falla, tarda más de cuatro segundos o no devuelve llegadas, el servidor consulta la tabla pública de Avanza. Si también falla, se ofrece un enlace al operador. La consulta de respaldo requiere el Worker o el servidor Python.

El mapa usa OpenStreetMap. El cálculo envía los dos puntos a BRouter con el perfil trekking. Toca el campo de origen o destino y después el mapa o un resultado del buscador. El tiempo es una estimación.
