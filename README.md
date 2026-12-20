# Víctor Martínez — Entrenamiento

App estática (HTML + JS, sin build) + Supabase (Auth, PostgreSQL, RLS). Hosting gratuito en GitHub Pages (https://vtormm.github.io/victor-training/). El cliente de Supabase va vendorizado en `supabase.js` para que la app arranque sin cobertura.

## Puesta en marcha

1. **Supabase**: crea un proyecto en supabase.com (plan gratuito).
2. **SQL**: en un proyecto nuevo, SQL Editor → pega todo `supabase.sql` → Run. En el proyecto existente es idempotente (completa tablas/columnas/funciones sin borrar datos), pero haz copia antes, verifica lo marcado `[INFERIDO]` contra tu base y repite la prueba de seguridad después. La función `save_session` hace el guardado atómico; sin ella la app guarda por el camino antiguo.
3. **Auth**: Authentication → Providers → Email activado. Contraseña mínima 8 (Auth → Policies).
4. **Claves**: Project Settings → API. Copia la *Project URL* y la clave *anon/publishable* en `config.js`. **Nunca** la `service_role`.
5. **Local**: en la carpeta ejecuta `npx serve .` (o `python3 -m http.server 8000`) y abre la URL.
6. **GitHub Pages**: publica la rama `main` del repo (Settings → Pages). No hacen falta variables de entorno (la clave pública va en `config.js`). Al publicar cambios, sube a la vez la versión de caché de `service-worker.js` y los `?v=` de `index.html` (app.js, style.css, supabase.js).
7. **URLs de Auth**: Supabase → Authentication → URL Configuration: *Site URL* = tu URL de GitHub Pages y añade la misma en *Redirect URLs* (necesario para recuperar contraseña y confirmar email).
8. **Primer entrenador**: regístrate en la app con tu email y, en SQL Editor, ejecuta:
   ```sql
   update public.profiles set role='TRAINER' where email='TU_EMAIL';
   ```
   Recarga la app. Pestaña **Ejercicios** → "Cargar ejercicios básicos".
9. **Primer cliente**: en **Clientes** pulsa "+ Invitar", copia el enlace y envíaselo. Al abrirlo, crea su cuenta (o entra) y queda asignado automáticamente. El enlace es de un solo uso y caduca en 7 días.

## Prueba de seguridad (hazla antes de usarla con clientes)

Crea dos clientes (A y B) invitados por ti, con una semana programada cada uno. Con la sesión de A abierta, en la consola del navegador:

```js
(await sb.from('workout_weeks').select('*')).data            // solo debe salir la semana de A
(await sb.from('profiles').select('*')).data                 // solo el perfil de A
(await sb.from('workout_weeks').update({week_number:99}).neq('id','0')).data // no debe modificar nada
(await sb.from('profiles').update({role:'TRAINER'}).eq('id',me.id)).error   // debe dar error de permisos
```
Si algún resultado contiene datos de B o el cambio de rol funciona, no la uses y revisa el SQL.

## Notas
- Cambios respecto a tu spec: `target_rir` se divide en `rir_min`/`rir_max`; hay una sesión por día programado (evita duplicados); la asignación es por invitación (opción B) vía función `accept_invitation`.
- Fechas en `Europe/Madrid`. Privacidad en lenguaje llano en la app (Perfil) y en `PRIVACIDAD.md`, pendiente de revisión legal antes de captar clientes fuera del círculo actual.
- Para poner la app en otra URL, revisa el paso 7.
- Sin cobertura: la app arranca desde caché y finalizar una sesión la deja en cola en el móvil; se sincroniza sola al volver la red.

## Circuito guiado HIIT / movilidad (v64)
Al crear o editar un día, el entrenador elige Gimnasio o Circuito guiado
(HIIT o movilidad/estiramientos), rondas y descanso entre rondas. En cada
ejercicio se pone trabajo por tiempo o repeticiones y descanso después.
El cliente ve un reproductor paso a paso con el avatar de Víctor alternando
pose de inicio/final (ver `poses/README.md`). Sin ejecutar el SQL nuevo, la
configuración viaja en marcadores compatibles; las columnas documentadas al
final de `supabase.sql` quedan pendientes de migración con copia previa.


## v73 · seguridad, RGPD y entrenar con menos fricción
- Sin teléfono personal en el repo: el contacto lo guarda el entrenador en su
  Perfil (columna `contact_phone`, SQL v73 pendiente) y el cliente lo recibe
  por la RPC `get_trainer_contact`. `config.js` admite un contacto configurable
  vacío por defecto; no pongas ahí un número personal si el repo es público.
- Registro solo por invitación. Sin invitación, «Quiero entrenar» es una
  solicitud (RPC `request_access`, SQL v73 pendiente); hasta ejecutarlo, la app
  lo dice claramente y no finge que se ha enviado.
- RGPD en Perfil: privacidad en claro, consentimiento, descargar mis datos
  (JSON) y borrar mi cuenta escribiendo BORRAR (RPC `delete_my_account`, SQL
  v73 pendiente; sin ejecutar, avisa y no borra nada).
- Entrenar: calculadora de discos por lado (barra 20/15/10), tipo de serie
  calentamiento/normal/al fallo (el calentamiento no suma volumen ni PR),
  récord personal discreto al finalizar y PR en Ejercicios, sustitución por
  material ocupado con alternativas definidas por el entrenador (campo en
  Ejercicios) o por patrón, y circuito con duración total, material y versión
  fácil/exigente antes de empezar.
- Persistencia compatible sin migración: tipo de serie y sustitución viajan
  codificados en `set_logs.variant` y como campos para el SQL v73
  (`set_type`, `exercise_id`), que queda **pendiente de ejecutar** con copia
  previa y prueba RLS de dos clientes.
- Pruebas con mocks (sin red ni datos reales): `node --test tests/v73.test.mjs`.

## v74 · bucle entrenador↔cliente y progreso
- **Copiar semana a otro cliente y mesociclo** (en la ficha del cliente):
  repetir una semana o copiar las siguientes, 1–8 semanas, con progresión
  editable por semana (+kg, +reps, +series), revisión antes de guardar y
  confirmación expresa si la fecha destino ya tiene programación (nunca se
  pisa sin confirmar). La carga objetivo se ve en la sesión («Objetivo X kg»)
  y viaja en el marcador `[[VM-LOAD:kg]]`; con el SQL v74 también en
  `target_weight`. Funciona sin migración.
- **Panel entrenador**: en Clientes, «Esta semana» por cliente (hechas,
  perdidas, RPE medio, al día o no); en Seguimiento, resumen semanal con
  cumplimiento, volumen, PR, molestias y check-ins.
- **Check-in semanal** del cliente (30 s: sueño, energía, molestias, peso
  opcional), editable durante la semana; el entrenador lo ve en la ficha y
  en el resumen. Sin migración viaja en `rest_checks` (`vmcheck:...`); tabla
  definitiva `weekly_checkins` en el SQL v74 pendiente.
- **Comentarios anclados** a sesión o ejercicio desde la sesión completada,
  con respuesta del entrenador ahí mismo o por WhatsApp enlazado (sin
  teléfono en el código: contacto configurable/RPC o selector de WhatsApp).
  Sin migración, marcadores `[[VM-CMT|...]]` / `[[VM-REPLY|...]]`; tabla
  definitiva `session_comments` en el SQL v74 pendiente.
- **Recordatorio amable** si pasan X días sin entrenar (2/3/4/5/7 o
  desactivado, en Perfil). Es **solo dentro de la app al abrirla**: no hay
  notificaciones push (en PWA/iOS son frágiles); el canal real de aviso
  sigue siendo WhatsApp. La preferencia vive en el móvil y, con el SQL v74,
  también en `profiles.reminder_days`.
- **Progreso en Ejercicios**: último, mejor (PR), tendencia 4/12 semanas,
  series por músculo de la semana y gráfica de peso corporal si se apunta
  en el check-in.
- **Exportar historial** en CSV y PDF (imprimir/guardar desde el navegador):
  cliente en Historial/Perfil y entrenador por cliente en su ficha.
- **Onboarding guiado** de 3 pasos para cliente nuevo sin sesiones
  (descartable; no vuelve a salir en ese móvil).
- Pruebas con mocks (sin red ni datos reales):
  `node --test tests/v73.test.mjs tests/v74.test.mjs`.

## v75 · correcciones visuales tras verificación real v74
- Carrusel de la semana: primera y última tarjeta centradas de verdad
  (espaciadores flex en lugar de padding lateral con bases % distintas).
- Volumen semanal como tarjeta redondeada integrada, también en oscuro.
- Tipo de serie seleccionado legible en claro y oscuro.
- Figura frontal/posterior contenida con clipPath: no asoma la otra figura.
- Sin cambios de SQL ni Supabase. Pruebas:
  `node --test tests/v73.test.mjs tests/v74.test.mjs tests/v75.test.mjs`.

## v76 · Ejercicios minimalista

Tarjetas de ejercicio separadas con nombre completo y último/PR en segunda línea, chips compactos, gráfica solo con etiquetas de inicio/PR/último, resumen en bloques e historial alineado. Texto de la interfaz no seleccionable (salvo campos y textos copiables) y pulsación de botones más marcada.
