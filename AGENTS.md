# Reglas para todo el repositorio

Estas reglas se aplican a todas las aplicaciones, scripts, pruebas, automatizaciones y despliegues. El repositorio se publicará en GitHub. Trata todo lo que se incluya en él como información pública.

## Privacidad y secretos

- Nunca incluyas claves, tokens, contraseñas, credenciales, cookies de sesión, datos personales ni información privada en el código, el historial de Git o los archivos que se publiquen. Revisa también configuraciones, ejemplos, pruebas, documentación, capturas, registros, archivos generados y paquetes comprimidos.
- Usa variables de entorno locales o el gestor de secretos del proveedor. Excluye del control de versiones y de los paquetes de distribución los archivos que contengan secretos. Usa valores ficticios en las plantillas y datos sintéticos o anonimizados en las pruebas.
- Mantén los secretos en el servidor. No los inyectes en el frontend durante la compilación ni los expongas en respuestas, URLs, mensajes de error o registros. No pidas al usuario que pegue credenciales en el chat.
- Antes de confirmar cambios, publicar o desplegar, revisa los cambios y el contenido de los artefactos. Si detectas información sensible, detén la publicación, avisa al usuario sin reproducir el dato y recomienda revocar o rotar cualquier credencial que haya quedado expuesta.

## Coste cero obligatorio

- Tanto el desarrollo como el uso de las aplicaciones deben ser gratuitos. Esta regla incluye Cloudflare y cualquier otro proveedor, API, herramienta, servicio de alojamiento, almacenamiento, transferencia de datos, compilación, CI/CD y monitorización.
- Antes de incorporar o activar un servicio, cambiar su configuración o desplegar, comprueba en la documentación oficial vigente y en la cuenta de destino el plan, las cuotas, los límites y qué ocurre al superarlos. Ten en cuenta el consumo conjunto de las aplicaciones que compartan cuenta.
- No contrates planes de pago, actives facturación por uso, añadas métodos de pago ni habilites complementos de pago, renovaciones automáticas con coste o pruebas que puedan generar cargos. No dependas de créditos temporales.
- Usa únicamente servicios que descarten los cargos automáticos al agotar la cuota gratuita o permitan imponer un límite efectivo de gasto de cero antes del uso. Las alertas de presupuesto, las estimaciones de tráfico, la caché y los límites de peticiones de la aplicación no garantizan por sí solos un coste cero.
- Al agotarse una cuota, suspende la función afectada o usa una alternativa gratuita verificada. Nunca cambies automáticamente a un servicio de pago. Diseña las funciones públicas y las tareas programadas para evitar consumos innecesarios, reintentos ilimitados y abusos.
- Si no puedes verificar que una operación está libre de cargos, no la ejecutes. Explica el riesgo y continúa con una alternativa local o gratuita verificable. Documenta en cada aplicación las cuotas relevantes y el comportamiento al alcanzarlas.
