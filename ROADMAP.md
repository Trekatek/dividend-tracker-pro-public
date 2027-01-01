# Hoja de ruta · Dividend Tracker Pro

> **Visión:** una aplicación personal de cartera de dividendos privada, instalable y fiable, con control del usuario sobre sus datos y cálculos financieros transparentes.

**Última revisión:** 1 de enero de 2027  
**Versión declarada:** 0.10.5 · Dividend Insights & Calendar  
**Validación:** consultar las ejecuciones de CI de este repositorio.

[Volver al README](README.md) · [Historial de cambios](#hitos-entregados) · [Próximas prioridades](#próximas-prioridades)

## Estado del producto

| Área | Estado | Alcance actual |
| --- | --- | --- |
| Experiencia móvil | Entregado | PWA instalable, Liquid Glass con tres temas, preferencia local de desenfoque |
| Cartera y dividendos | Entregado | Posiciones, operaciones, cobros, calendario y estadísticas |
| Importación | Entregado | CSV Trade Republic, revisión PDF/OCR local, duplicados y rechazo de devoluciones |
| Mercado | Parcial | Cierres Sparcero para instrumentos compatibles, control de magnitud y cuarentena; no tiempo real |
| Offline y actualizaciones | Entregado | Cartera local, cierres guardados y caché determinista |
| Informes | Parcial | Rebalanceo simulado, mapa de cobros y CSV fiscal; sin FIFO fiscal |
| Recuperación | Entregado | Copias locales y archivos cifrados portátiles; Drive manual |
| Sincronización remota | Opcional / no habilitada | Backend cifrado preparado; requiere configuración y validación |
| Producción | Verificación externa pendiente | CI en verde; comprobar despliegue y acceso real en Cloudflare |

**Entregado** significa integrado en `main` y cubierto por las validaciones disponibles; no implica que todos los dispositivos hayan recibido la versión. **Parcial** identifica funciones útiles con límites conocidos.

## Hitos entregados

| Hito | Resultado | Referencia |
| --- | --- | --- |
| 0.8.0–0.8.4 | Mercado, contabilidad, importación robusta, exportación ICS | Historial del README |
| 0.9.0 | Respaldo cifrado y backend opcional de sincronización | Historial de versiones |
| 0.9.1 | Concentración, exposición y solapamiento de fondos con composiciones manuales (interfaz retirada en 0.9.2) | Historial de versiones |
| PWA unificada | Offline integrado en la aplicación principal | Historial de versiones |
| Emerald | Renovación visual, cuenta y recuperación local | Historial de versiones |
| Informes y personalización | Temas, buscador local, avisos, estadísticas y aportaciones | Historial de versiones |
| Copias portátiles | Cifrado, recuperación y alternativa de descarga para Drive | Historial de versiones |
| Fiabilidad de compilación | Huella de caché reproducible y rechazo de comisiones/impuestos positivos | Historial de versiones |
| Calendario prioritario | Recordatorios secundarios y plegados | Historial de versiones |
| 0.9.2 · Cartera simplificada | Resumen, inversiones y tres análisis; retirada de los paneles de composición y concentración | Historial de versiones |
| Seguridad y fiabilidad (0.9.6) | Limitadores registrados, CSP Report-Only, control de magnitud y recuperación local; limpieza CI | Historial de versiones |

La versión 0.9.5 moderniza las tarjetas principales, la presentación del resultado y las posiciones, sin cambiar cálculos ni registros. La versión 0.9.4 refina la cabecera, mantiene el correo dentro de la cuenta y añade distintivos locales sin recursos externos. La versión 0.9.3 añade navegación animada, superficies con efecto cristal y transiciones breves compatibles con movimiento reducido. La versión 0.9.2 consolida las entregas incrementales anteriores y simplifica las vistas de cartera y dividendos. Consultar la validación y el commit de cada entrega; la publicación de etiquetas requiere acceso compatible.

## Próximas prioridades

| ID | Prioridad | Iniciativa | Criterio de aceptación |
| --- | --- | --- | --- |
| R01 | P0 | Verificación de producción | Confirmar compilación, huella de caché, Access, cotizaciones y reapertura offline en Android |
| R02 | P0 | Recuperación de extremo a extremo | Exportar a Drive y recuperar en un perfil distinto con datos sintéticos; comprobar contraseña errónea y conservación previa |
| R03 | P1 | Consolidación de estabilidad 1.0 | Pruebas de regresión, accesibilidad móvil, migración y documentación de recuperación |
| R04 | P1 | Fiscalidad FIFO | Lotes y ventas parciales reconciliados; gastos y retenciones separados; casos incompletos identificados sin inventar costes |
| R05 | P1 | Calidad de datos de dividendos | Fuentes y fechas trazables; separar confirmados, estimados y cobrados; evitar duplicados |
| R06 | P2 | Cobertura de activos | Ampliar instrumentos cuando haya fuentes fiables; mantener la interfaz sencilla |
| R07 | P2 | Rendimiento y experiencia | Liquid Glass Polish: limitar desenfoque a tres superficies de 12–18 px, orbes estáticos, opción opaca local y pruebas de contraste/movimiento; medir fluidez y arranque en Android físico y mejorar accesibilidad sin comprometer persistencia |
| R10 | P1 | Calidad de cotizaciones | Control de magnitud, cuarentena local y revisión de eventos corporativos; validación real pendiente |
| R09 | P1 | CSP en bloqueo | Cumplir las condiciones de salida R09 detalladas abajo y aprobar un PR independiente |
| R08 | P3 | Sincronización opcional | Evaluar alternativas solo si aportan valor frente a copias portátiles; exigir aislamiento, cifrado, recuperación y conflictos seguros |

**P0:** fiabilidad y protección de datos · **P1:** preparación de la versión estable · **P2:** mejoras funcionales · **P3:** exploración opcional.

No se fijan fechas de publicación sin validación ni capacidad confirmada. La versión 1.0 es un objetivo, no una versión publicada.

### R09 — Pasar CSP de observación a bloqueo

Estado: política de mínimo privilegio integrada en Report-Only. No activar bloqueo automáticamente por fecha ni por CI verde.

#### Seguimiento P1.5

- [x] Restringir `worker-src` a `'self'`.
- [x] Restringir `frame-src` a `'none'`.
- [x] Actualizar las aserciones exactas de CSP.
- [x] Eliminar la dependencia del iframe PDF.
- [x] Verificar infracción sintética en Report-Only.
- [x] Verificar bloqueo sintético en Chromium aislado.
- [x] Validación inicial de Report-Only superada.
- [x] Aprobar el mecanismo de consulta del PDF (enlaces abrir/descargar aprobados).
- [x] Integrar política de mínimo privilegio.
- [x] Retirar estilos propios estáticos y dinámicos serializados como HTML; mantener CSSOM individual para valores visuales.
- [x] Confirmar CI estricta (`style-src 'self'`): sondas, gráficas, SVG, PDF, OCR y offline/PWA; validación histórica sin infracciones legítimas ni pasos omitidos.
- [x] Preparar y aprobar la retirada de `unsafe-inline` de Report-Only (`style-src 'self'`) en 0.10.3; `wasm-unsafe-eval` sigue siendo la única excepción adicional en `script-src` para OCR.
- [x] Integrar la política Report-Only 0.10.3. Validación técnica de producción pendiente; R09 en pausa.
- [ ] Completar evidencias técnicas del despliegue 1 antes de desplegar una nueva versión. 0.10.4 (accesibilidad y usabilidad) podrá servir como segundo punto independiente solo después de completar la técnica del primero y repetir la matriz completa; no activar bloqueo.
- [ ] Validar producción en Chromium y Android.
- [ ] Completar dos despliegues consecutivos sin infracciones legítimas sin resolver.
- [ ] Justificar las excepciones CSP restantes.
- [ ] Aprobar PR independiente para activar bloqueo.
- [ ] Ejecutar smoke test y verificar reversión.

Condición de salida: verificar el encabezado de producción en HTML principal y offline, y ejecutar en un perfil limpio de Chromium y Android el arranque en frío, navegación, gráficas, importación CSV/PDF y OCR de imagen sintética, adjuntos, descarga/restauración cifrada y reapertura offline. Registrar las infracciones de la consola sin datos personales. Repetir la matriz en dos despliegues consecutivos sin infracciones legítimas sin resolver; justificar cada excepción restante, en particular `data:` y `blob:` de imágenes y `wasm-unsafe-eval` de WebAssembly; `unsafe-inline` ya no forma parte de la política 0.10.3. Probar también en CI que una infracción sintética se bloquea con la política candidata en un entorno de prueba, sin cambiar producción. Solo entonces aprobar un PR independiente para sustituir Report-Only por bloqueo, repetir el smoke test y disponer de reversión al encabezado anterior.

### R10 — Control de magnitud de cotizaciones

- [x] Comprobación de magnitud en Worker y diagnóstico separado de errores de contrato.
- [x] Comparación con históricos locales y compatibilidad de caché anterior.
- [x] Persistencia de cuarentena y exclusión de valoración automática y gráficos.
- [x] Confirmación local explícita de evento corporativo por ISIN, sin ajuste automático de cartera.
- [x] Pruebas sintéticas de límites y regresión; documentación de falsos positivos y reescalado completo.
- [x] Validación y limpieza de CI completadas.
- [ ] Verificación real posterior al despliegue (incluida reapertura offline en Android y contraste con el bróker).

## Puertas de calidad

- [x] Validación de importación y contabilidad.
- [x] Pruebas de Workers, aislamiento simulado, criptografía y diversificación.
- [x] Compilación y simulación de despliegue.
- [x] Pruebas de navegador y reapertura offline.
- [ ] Verificación real de despliegue, acceso y recuperación en dispositivos.
- [ ] Revisión de fiscalidad FIFO y reconciliación antes de declarar cobertura fiscal completa.

## Principios de producto

- Privacidad por defecto; no guardar credenciales ni datos de cartera en GitHub.
- La cartera principal permanece en almacenamiento local sin cifrar; los respaldos opcionales están cifrados.
- No ejecutar compras o ventas ni presentar simulaciones como asesoramiento.
- No presentar cierres diarios como precios en tiempo real ni estimaciones como cobros confirmados.
- Copias en Drive mediante compartir o descargar, sin sincronización automática ni permisos adicionales.
- Cambios mediante pull request, CI verde y aprobación expresa del propietario antes de fusionar.

## Mantenimiento

Actualizar esta hoja de ruta cuando se cierre un hito, cambie una limitación o se confirme una prueba de producción. Vincular PR y ejecución de CI; mantener las tareas futuras como pendientes hasta disponer de evidencia.

**0.10.5 — Dividend Insights & Calendar:** TTM, forward bruto/neto, cobertura, yield on cost, frecuencia inferida, ventanas mensuales, referencias publicadas, vencimientos y filtros del calendario.

Para versiones posteriores: simulación de reinversión de dividendos (DRIP), CAGR y racha de crecimiento de dividendos, y editor fiscal. No forman parte de 0.10.5.
