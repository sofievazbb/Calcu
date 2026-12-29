# Estado del proyecto Numa

Versión 1.0.0. La app está completa y probada; **falta publicarla**, porque depende de decisiones de la cuenta de GitHub.

## Etapas

| Etapa | Estado |
|---|---|
| 1. Arquitectura | Terminada |
| 2. Motor matemático | Terminada |
| 3. Biblioteca de técnicas y lecciones | Terminada: 61 técnicas |
| 4. Soroban | Terminada: 11 habilidades en tres etapas (con ábaco, transición, mental) |
| 5. Diagnóstico y plan personalizado | Terminada |
| 6. Niveles, unidades y XP | Terminada: 6 categorías, 29 unidades, 31 medallas |
| 7. Duelos y ligas | Terminada: 5 bots, 8 tipos de duelo, 6 divisiones |
| 8. Retos | Terminada: diarios, semanales y mensuales |
| 9. Exámenes | Terminada: general, 8 por categoría, velocidad, precisión, ascenso y progreso |
| 10. Entrenador y estadísticas | Terminada |
| 11. Finanzas y memoria | Terminada: 12 temas financieros, 8 juegos de memoria |
| 12. Diseño y móvil | Terminada: claro y oscuro, iPhone y escritorio |
| 13. PWA sin conexión | Terminada |
| 14. Pruebas y publicación | Pruebas terminadas; publicación pendiente |

## Última verificación

- Pruebas unitarias: 228 aprobadas.
- Pruebas de navegador: 7 de 7 en Chromium y 7 de 7 en WebKit, en GitHub Actions.
- Actualización de 1.0.0 a 1.0.1, comprobada a mano en Chromium: la app avisa, espera a que aceptes y conserva las respuestas.

## Pendiente

1. **Publicar.** El flujo está listo. Requiere llevar el código a `main`, hacer público el repositorio (o usar la alternativa del README) y activar Pages.
2. **Probar en un iPhone físico.** Las pruebas usan tamaños de iPhone en Chromium y el motor WebKit en GitHub Actions; no sustituyen instalarla, compartir un respaldo y entrenar en un iPhone real.

## Límites conocidos

- No hay sincronización automática entre dispositivos: requeriría un servidor. Se usa exportar e importar.
- No hay notificaciones: en iPhone también requieren un servidor.
- Los tiempos objetivo y la fuerza de los bots son estimaciones de diseño; no se calibraron con personas. Tu nivel se ajusta con tus resultados.

## Decisiones que conviene conocer

- Un día cuenta para la racha con 10 respuestas correctas, según la fecha local del dispositivo.
- Una técnica se domina con 9 de 10 aciertos y un ritmo de hasta 1.5 veces el tiempo objetivo. La XP no desbloquea nada.
- La categoría Maestro nunca se asigna por diagnóstico: se demuestra en su examen.
- El plan del día se fija una vez por jornada y no cambia mientras lo completas.
- Los errores vuelven a los 1, 3, 7, 16 y 35 días.

## Cómo continuar

`npm install`, `npm test`, `npm run build` y `npm run e2e`. Cada carpeta está descrita en el README.
