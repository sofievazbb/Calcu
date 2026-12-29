# Numa

Entrenador personal de cálculo mental. Es una aplicación web instalable (PWA): se abre en el navegador de Windows y se instala en el iPhone desde Safari. Funciona sin conexión, no pide cuenta y guarda todo en tu dispositivo.

- [Publicarla gratis en GitHub Pages](#publicarla-gratis-en-github-pages)
- [Instalarla en el iPhone](#instalarla-en-el-iphone)
- [Ejecutarla en Windows](#ejecutarla-en-windows)
- [Uso sin conexión](#uso-sin-conexión)
- [Respaldar y mover tus datos](#respaldar-y-mover-tus-datos)
- [Pruebas](#pruebas)
- [Cómo está hecha](#cómo-está-hecha)

El avance por etapas y lo que falta está en [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Publicarla gratis en GitHub Pages

El flujo `.github/workflows/numa.yml` prueba y publica la app cada vez que cambia la rama `main`. Sólo hay que activarlo una vez:

1. Lleva el código a `main`: en GitHub abre **Pull requests → New pull request**, elige la rama de trabajo y pulsa **Merge**.
2. **Haz público el repositorio**: Settings → General → Danger Zone → Change visibility. GitHub Pages es gratuito en repositorios públicos; en uno privado requiere un plan de pago (o GitHub Pro, incluido sin costo en el paquete para estudiantes de GitHub). El repositorio contiene sólo código: tus resultados nunca salen de tu dispositivo.
3. Settings → Pages → **Source: GitHub Actions**.
4. Actions → **Probar y publicar Numa** → Run workflow, sobre `main`.

La dirección será `https://TU-USUARIO.github.io/Calcu/` (respeta la mayúscula). No hace falta dominio propio.

**Si prefieres que el repositorio siga privado y sin pagar**, publica la carpeta compilada: ejecuta `npm run build` y sube el contenido de `dist` a un segundo repositorio público con Pages activado (Source: Deploy from a branch). La app usa rutas relativas, así que funciona en cualquier carpeta.

## Instalarla en el iPhone

1. Abre la dirección publicada en **Safari**.
2. Toca **Compartir** y elige **Agregar a pantalla de inicio**.
3. Abre Numa desde su icono, con internet la primera vez.

Instálala **antes** de empezar a entrenar: la app instalada guarda sus datos aparte de los de Safari. Si ya avanzaste en Safari, exporta un respaldo ahí e impórtalo en la app.

## Ejecutarla en Windows

Para usarla basta con abrir la dirección publicada en Edge o Chrome; en Ajustes aparece la opción de instalarla.

Para ejecutarla desde el código:

1. Instala [Node.js](https://nodejs.org) 22 o posterior (versión LTS).
2. Descarga el proyecto (**Code → Download ZIP**) y descomprímelo.
3. Abre una terminal en esa carpeta y ejecuta:

```
npm install
npm run build
npm run preview
```

4. Abre `http://localhost:4173`.

`npm run dev` inicia el modo de desarrollo, que se actualiza al guardar cambios pero no funciona sin conexión.

## Uso sin conexión

Ábrela una vez con internet. Después todo funciona sin red: lecciones, ejercicios, bots, retos y exámenes se generan en el dispositivo. Cuando hay una versión nueva, la app avisa y la instala cuando aceptas.

## Respaldar y mover tus datos

Tu progreso vive en la base de datos local del navegador (IndexedDB). **No se sincroniza**: la computadora y el iPhone llevan historiales separados.

En **Progreso → engrane → Respaldo**:

- **Exportar** crea un archivo `numa-respaldo-AAAA-MM-DD.json`. En el iPhone se abre el menú Compartir para guardarlo en Archivos o enviártelo.
- **Importar** permite fusionar el archivo con lo que ya tienes, sin duplicar, o reemplazarlo todo.

Exporta de vez en cuando. Se pierde el progreso si borras los datos del sitio o eliminas la app del iPhone, y Safari puede borrar los datos de sitios sin instalar que llevan varios días sin abrirse.

## Pruebas

```
npm test                 # motor, contenido, datos y reglas
npm run build
npm install --no-save playwright && npx playwright install chromium   # sólo la primera vez
npm run e2e              # la app compilada, en un navegador real
```

| Archivo | Qué comprueba |
|---|---|
| `tests/motor.test.ts` | Miles de ejercicios de cada técnica, categoría y nivel, recalculados con un evaluador exacto independiente. |
| `tests/contenido.test.ts` | Las 61 técnicas están completas y sus ejemplos y pasos son correctos. |
| `tests/soroban-bots.test.ts` | Movimientos del ábaco, bots que calculan de verdad, puntuación y ligas. |
| `tests/nucleo.test.ts` | Fechas y racha, XP, repasos, modalidades, diagnóstico, exámenes, retos, entrenador y desbloqueos. |
| `tests/datos.test.ts` | Guardado, respaldo, fusión sin duplicados y archivos inválidos. |
| `tests/integracion.test.ts` | Evaluaciones de las 29 unidades, soroban como ejercicio y plan del día. |
| `tests/e2e/s-diagnostico` | iPhone: diagnóstico completo, perfil, plan, lección y dominio; tamaño de botones y desbordes en 20 pantallas. |
| `tests/e2e/s-soroban` | iPhone: tres etapas moviendo cuentas, dictado mental y ocho juegos de memoria. |
| `tests/e2e/s-duelos` | iPhone: duelo ganado y perdido, contrarreloj, supervivencia, precisión y retos. |
| `tests/e2e/s-examenes` | Examen general, saltar y corregir, reporte, repetición, comparación y velocidad. |
| `tests/e2e/s-mapa` | Evaluaciones de unidad, examen de ascenso, reto de Maestro y modo financiero. |
| `tests/e2e/s-calendario` | Medianoche, racha, retos del día, repasos y examen de progreso. |
| `tests/e2e/s-offline` | Instalación, uso sin red, persistencia, respaldo entre dos dispositivos y borrado. |

GitHub Actions repite todo en Chromium y en WebKit, el motor de Safari.

## Cómo está hecha

React, TypeScript y Vite. Sin servidor ni servicios externos: la versión publicada bloquea por política de seguridad cualquier conexión a otros sitios.

| Carpeta | Contenido |
|---|---|
| `src/core` | Lógica sin interfaz: fracciones exactas, generadores, soroban, bots, diagnóstico, exámenes, repasos y entrenador. |
| `src/content` | Técnicas, categorías, unidades y lecciones. |
| `src/db`, `src/store` | IndexedDB, respaldo y estado de la app. |
| `src/ui`, `src/screens` | Componentes y pantallas. |
| `tests` | Pruebas unitarias y de navegador. |

Los resultados se calculan con fracciones exactas de enteros, no con decimales de JavaScript. Sólo se guardan hechos (respuestas y eventos); niveles, medallas y estadísticas se reconstruyen a partir de ellos.
