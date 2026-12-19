# Poses del avatar

Copias optimizadas incrustadas en `poses.js` como datos WebP (el snapshot de publicación solo admite texto UTF-8); los `.webp` de esta carpeta son la fuente de la biblioteca de vídeos (`~/workspace/videos-tiktok/poses/`,
versiones `-transparente.webp`). Se usan en el reproductor de circuito
HIIT/movilidad alternando inicio/final cada 1,2 s.

Para añadir un ejercicio a ambas bibliotecas:
1. Genera la pareja inicio/final en el estilo del avatar y guárdala en la
   biblioteca de vídeos como `<nombre>-transparente.webp` (verifica que brazos
   y piernas cambian de posición de verdad).
2. Copia aquí una versión optimizada (máx. 440 px) como `poses/<nombre>.webp` y regenera `poses.js` incrustándola en base64.
3. Añade la entrada en `POSE_MAP` en `app.js` con las palabras clave del
   nombre del ejercicio y la pareja de archivos.
4. Sube versión/caché y añade los archivos a la precarga de `service-worker.js`.
