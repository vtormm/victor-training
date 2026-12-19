# Poses del avatar

Copias optimizadas incrustadas en `poses.js` como datos WebP (el snapshot de publicación solo admite texto UTF-8); los `.webp` de esta carpeta son la fuente de la biblioteca de vídeos (`~/workspace/videos-tiktok/poses/`,
versiones `-transparente.webp`). Se usan en el reproductor de circuito
HIIT/movilidad alternando inicio/final cada 1,2 s.

Parejas de movilidad (v65, ojos corregidos y aprobadas por Víctor el
19-12-2026), mapeadas por nombre exacto en `POSE_MAP`:
Apertura torácica → `movilidad-rotacion-toracica-*`,
Gato-camello → `movilidad-gato-vaca-*`,
Movilidad de tobillo → `movilidad-tobillo-pared-*`,
Movilidad de cadera 90/90 → `movilidad-cadera-9090-*`,
Sentadilla profunda con banda → `movilidad-sentadilla-profunda-banda-*`,
Rotaciones de hombro con banda → `movilidad-rotaciones-hombro-banda-*`.
Extras: `movilidad-zancada-rotacion-*` y `movilidad-hombro-puerta-*`.
Las entradas específicas van antes que las genéricas (sentadilla/zancada)
para que no las pisen.

Para añadir un ejercicio a ambas bibliotecas:
1. Genera la pareja inicio/final en el estilo del avatar y guárdala en la
   biblioteca de vídeos como `<nombre>-transparente.webp` (verifica que brazos
   y piernas cambian de posición de verdad).
2. Copia aquí una versión optimizada (máx. 440 px) como `poses/<nombre>.webp` y regenera `poses.js` incrustándola en base64.
3. Añade la entrada en `POSE_MAP` en `app.js` con las palabras clave del
   nombre del ejercicio y la pareja de archivos.
4. Sube versión/caché y añade los archivos a la precarga de `service-worker.js`.
