<div align="center">

<img src="public/icon.svg" width="72" alt="Dividend Tracker Pro">

# Dividend Tracker Pro

**Controla tus inversiones. Entiende tus dividendos. Conserva tus datos.**

Aplicación personal de seguimiento de cartera · PWA · España / EUR

[![Validación](https://github.com/Trekatek/dividend-tracker-pro-public/actions/workflows/validate.yml/badge.svg?branch=main)](https://github.com/Trekatek/dividend-tracker-pro-public/actions/workflows/validate.yml)
![Versión declarada](https://img.shields.io/badge/versi%C3%B3n-0.10.5-42bfa0)
![PWA](https://img.shields.io/badge/PWA-offline-729bff)
![Privacidad](https://img.shields.io/badge/datos-locales-334155)

[Hoja de ruta](ROADMAP.md) · [Pruebas](#pruebas) · [Operación y seguridad](#operación-y-seguridad) · [Privacidad](#privacidad-y-recuperación)

</div>

> Edición Dividend Insights & Calendar · **0.10.5**. Aplicación personal centrada en dividendos. Consulta la [hoja de ruta](ROADMAP.md) y el historial de cambios. El despliegue efectivo se verifica en Cloudflare.

## Uso y despliegue

```sh
npm ci --no-audit --no-fund
npm test
npm run build
npx wrangler deploy --dry-run --outdir /tmp/dividend-worker-dry-run
```

Cloudflare: rama `main`, directorio raíz `/`, compilación `npm run build` y despliegue `npx wrangler deploy`. El comando personalizado de Wrangler también invoca la compilación. Comprobar la línea `Service worker cache version:` en los registros. No ejecutar el despliegue en el campo de compilación.

- Código activo: `public/index.html`, `public/styles.css` y módulos ES nativos de `public/js/`, sin bundler ni framework.
- Backend: `src/runtime-worker.mjs`, Cloudflare Workers, con recursos estáticos de `public/`.
- Rama de producción: `main`; endpoint de Workers habilitado y previews deshabilitadas.
- Vista local: `python -m http.server 8000 --directory public`. Las funciones de backend no están disponibles en ese servidor estático.

Mantener Cloudflare Access para todo el tráfico. El endpoint de mercado también verifica el JWT de Access. Configurar `ACCESS_ISSUER`, `ACCESS_AUD` y `SPARCERO_API_KEY` en los secretos de producción del Worker, nunca en el repositorio. La instancia de producción del autor permanece privada. Despliega tu propia instancia.

## Funciones actuales

- Cartera con resumen, inversiones y análisis plegado (evolución, rendimiento y distribución). Se retiran composición de ETF y concentración/diversificación de la interfaz, sin borrar datos de copias anteriores.
- Calendario de dividendos como vista principal; recordatorios al final, plegados por defecto.

| Cartera | Dividendos | Protección y recuperación |
| --- | --- | --- |
| Valoración y distribución | Calendario y mapa anual | PWA offline automática |
| Operaciones e importación | Historial y estadísticas | Copias cifradas portátiles |
| Rebalanceo simulado | Avisos dentro de la app | Guardado local automático |

- Diseño Liquid Emerald: superficies con profundidad, navegación flotante con indicador deslizante, transiciones de pestañas y meses, gráficas animadas y respeto a movimiento reducido. Sin recursos externos.
- Temas Midnight Blue y Amethyst, buscador local de instrumentos conocidos y panel de informes.
- Copias cifradas AES-256-GCM compartibles mediante el menú nativo o descargables; guardado manual en Google Drive y recuperación desde archivos.
- Últimos cierres validados disponibles offline, con fecha de referencia y retorno a precios manuales cuando no hay cierres compatibles recientes.
- Informe anual de registros fiscales en EUR y exportación CSV; no calcula FIFO ni la cuota tributaria.
- Versionado determinista de ambos Service Workers al finalizar la compilación.
- Posiciones, operaciones, cobros, distribución por activos, calendario de dividendos y proyección a diez años.
- Exportación local ICS de fechas concretas de los próximos 12 meses, con estimaciones y recordatorios opcionales. No incluye importes ni participaciones; no sincroniza calendarios externos.
- Detección de operaciones duplicadas por referencia, activo normalizado e importe; coincidencias ambiguas requieren confirmación explícita. Los CSV genéricos admiten columnas opcionales de referencia y hora.
- Importación CSV de Trade Republic; lectura local asistida de PDF e imágenes, con revisión de datos.
- Cierres diarios de mercado mediante Sparcero para los instrumentos compatibles, valoración automática y gráfico interactivo. Precios manuales como respaldo; no son cotizaciones en tiempo real.
- Resultado económico acumulado: ganancias realizadas según coste medio, ganancias latentes, dividendos netos y gastos. Si el historial no concilia, no se muestra un resultado total no verificable.
- Copias JSON con `schemaVersion: 1`, migración de copias antiguas y aviso de cambios sin exportar.
- Respaldo local cifrado opcional mediante Web Crypto e IndexedDB.
- Modelo de operaciones preparado para metadatos de divisa y gastos, y cobros con desglose de retenciones cuando se dispone de los datos.

El coste medio es contable, no FIFO fiscal. El resultado sobre compras acumuladas no es una rentabilidad anualizada ni ponderada por tiempo. Las fechas orientativas de dividendos no equivalen a anuncios confirmados.

### Dividend Insights & Calendar (0.10.5)

- **TTM neto:** suma de importes reales registrados en `d` con fecha posterior al aniversario de hace 12 meses y menor o igual a hoy (el 29 de febrero se ajusta al último día del mes de destino). Incluye posiciones vendidas y excluye fechas futuras, previsiones y marcas manuales.
- **Forward bruto anual:** participaciones abiertas × `div`, que representa el dividendo anual bruto unitario configurado en EUR, no el último pago. Requiere dividendo positivo y meses de pago configurados. **Forward neto anual:** bruto × (1 − `tax` / 100), únicamente cuando existe una retención estimada válida por activo; sin ella, no disponible. Cero explícito es válido; no se presume una retención.
- **Cobertura:** activos abiertos con todos los datos necesarios / activos abiertos; equivalencias de ticker e ISIN se agrupan en la aplicación principal. Los importes de cartera son sumas de valores calculables y pueden ser parciales; si ninguno es calculable, se muestra no disponible.
- **Yield on cost:** forward bruto o neto dividido por el coste contable de la posición abierta × 100. Equivale al dividendo unitario anual dividido por el coste medio unitario × 100. Para cartera se usan las sumas correspondientes, únicamente con cobertura completa y coste positivo conocido en todas las posiciones abiertas. Coste cero o ausente: no disponible. No es rentabilidad sobre precio de mercado ni un cálculo fiscal.
- **Previsiones:** se reparte el importe anual configurado entre los meses distintos de cobro. Se infiere la periodicidad por la separación circular de dichos meses; patrones no uniformes se indican como irregulares. No se inventa una fecha concreta ni se extrapola una fecha histórica como confirmada. Una fecha oficial conocida prevalece sobre la ventana configurada correspondiente; la referencia es local y no se actualiza automáticamente. Las previsiones pueden diferir de los pagos reales.
- **Estados:** vencido significa fecha pasada sin cobro real coincidente por activo y día ni marca manual. Marcar cobrado no genera un ingreso real. Los filtros afectan a los totales y registros visibles; los eventos sin fecha exacta no se exportan como eventos ICS.
- La PWA principal utiliza los cálculos y calendario locales, incluso sin conexión. La edición offline independiente conserva sus propios registros y ofrece indicadores locales sin cambiar su cifrado.

## Privacidad y recuperación

Los registros de cartera y ajustes permanecen en el navegador; el almacenamiento principal no está cifrado ni se borra al cerrar sesión. El respaldo local opcional sí se cifra. La sincronización remota de cartera no está habilitada en producción. No subir exportaciones JSON, credenciales ni documentos del bróker al repositorio.

Exportar una copia antes de cambiar de dispositivo, borrar datos del navegador o cambiar de dominio. El indicador registra una solicitud de descarga, no garantiza que el archivo se haya conservado. La PWA conserva los recursos estáticos mediante Service Workers y los cierres públicos validados en almacenamiento local; las respuestas privadas de API no se almacenan en la caché del Service Worker. La copia cifrada en Drive es manual, no una sincronización automática.

### Modelo de amenaza

Aplicación personal, con un perfil de navegador de confianza y un dispositivo bajo control del propietario. Proteger los datos de cartera, justificantes, credenciales del proveedor y disponibilidad de las copias. Cloudflare Access autentica el acceso en línea; no constituye un bloqueo local ni un cifrado del navegador.

| Superficie / amenaza | Protección actual y riesgo residual | Medida operativa |
| --- | --- | --- |
| Dispositivo compartido, acceso físico o cambio de cuenta | La cartera principal, operaciones, cobros, ajustes y justificantes adjuntos se guardan en `localStorage` sin cifrar. Cerrar sesión en Access no borra los datos ni los separa por identidad. Un perfil con acceso local puede leerlos, incluso sin conexión. | Usar perfil exclusivo, bloqueo de pantalla y cifrado del dispositivo; no compartir el perfil. Antes de ceder el dispositivo, verificar una copia cifrada externa y eliminar los datos del sitio manualmente. |
| Extensiones, malware o código de la misma procedencia (XSS) | Un script con acceso al origen o una extensión con permisos suficientes puede leer/modificar almacenamiento, interfaz y datos descifrados; también interceptar contraseñas durante su uso. El cifrado de las copias no protege una sesión comprometida. | Mantener navegador/SO actualizados, minimizar extensiones y permisos, usar únicamente el dominio autorizado y revisar cambios/dependencias antes de desplegar. |
| Service Worker y acceso offline | La caché principal contiene una lista cerrada de HTML, CSS, JS, manifest e iconos estáticos. La versión offline antigua tiene su propia lista estática. No se cachean respuestas de `/api/*`, tokens ni carteras mediante esos Service Workers. La caché puede revelar instalación/uso de la app, versión, rutas, código e instrumentos preconfigurados; no demuestra tenencia ni cantidades. | No confundir caché con almacenamiento de cartera. Una reapertura sin red puede mostrar datos locales sin nueva autenticación; una denegación HTTP o redirección de login en la navegación principal no se sustituye deliberadamente por la caché. |
| Cotizaciones y metadatos locales | `dividend-pro-market-v1` conserva cierres públicos validados de instrumentos permitidos, marcas temporales por serie, diagnósticos de magnitud (ISIN, mercado, fechas, precios rechazados y referencia), tramos retenidos y confirmaciones locales de eventos corporativos. Los cierres guardados se aceptan durante un máximo de 30 días para lectura de caché, con reglas adicionales de frescura para valoración; los diagnósticos y confirmaciones pueden persistir hasta revisión. No contiene posiciones, participaciones, operaciones, credenciales ni claves; puede revelar instrumentos consultados, anomalías y fechas de consulta o confirmación, no necesariamente operaciones realizadas. Los metadatos de exportación también pueden revelar actividad. | Proteger el perfil completo; borrar datos del sitio solo después de comprobar una copia. El límite de antigüedad de lectura no garantiza borrado físico de registros antiguos. |
| Pérdida de contraseña o dispositivo | Copias portátiles y respaldo local opcional usan AES-256-GCM y PBKDF2-SHA-256 con sal e IV aleatorios. No existe recuperación de contraseña en el servidor. Una copia cifrada sin contraseña no se puede recuperar mediante la aplicación; una contraseña débil permite intentos de descifrado fuera de línea. El respaldo local y el original pueden perderse juntos. | Contraseña larga, única y guardada en gestor seguro; conservar copia cifrada externa y probar recuperación con datos sintéticos. Si se pierde la contraseña pero aún existe la cartera legible, generar una nueva copia; no eliminar la anterior sin comprobar la nueva. |
| Copias JSON, descargas y almacenamiento externo | La exportación JSON normal es texto claro. Drive manual no implica sincronización automática; el archivo cifrado conserva metadatos visibles (nombre, tamaño, fechas) aunque protege su contenido. | Preferir copia cifrada portátil para almacenamiento externo; no subir JSON sin cifrar, justificantes ni secretos a GitHub. Revisar permisos de compartición. |
| Previews de Cloudflare, secretos y bindings | `preview_urls: false` en Wrangler; la configuración de builds de ramas en el dashboard es independiente. Una preview mal configurada puede ejecutar código no revisado con secretos o bindings heredados/compartidos de producción, o quedar fuera de las políticas de Access. No se presupone que el aislamiento sea automático. | Mantener previews y builds de ramas desactivados, revisar dominios/políticas Access y variables de build/runtime en Cloudflare. Si se habilitan en el futuro, usar entorno, credenciales, bindings y namespaces independientes, sin datos reales; no reutilizar secretos de producción. Rotar y revocar credenciales ante exposición. |

**Límites:** la API valida JWT de Access y aplica cuotas, pero no protege contra acceso al perfil del navegador ya desbloqueado. Las respuestas API llevan `Cache-Control: private, no-store`; el Worker mantiene temporalmente cierres públicos normalizados en memoria, no una copia de cartera. El almacenamiento remoto opcional permanece deshabilitado por defecto; la variante offline antigua almacena su cartera separada cifrada, no convierte en cifrada la cartera principal. No se garantiza protección frente a un dispositivo comprometido, borrado del almacenamiento o pérdida simultánea de copias y contraseña.

**Comprobaciones:** CI verifica JWT, rechazo de sincronización desactivada, rechazo de contraseñas incorrectas y copias alteradas, persistencia offline y exclusión de APIs de la caché principal. Revisar manualmente las políticas reales de Access, previews, secretos y recuperación externa después de desplegar; CI no tiene acceso al dashboard de Cloudflare. No utilizar credenciales reales ni datos personales en pruebas.

### Agilidad criptográfica y compatibilidad de copias (P1.6)

El formato criptográfico tiene su propia versión, independiente de `schemaVersion: 1` de la cartera, de la versión de la aplicación y del identificador de concurrencia (ETag) de la API. No cambiar parámetros bajo un número de versión ya publicado.

| Parámetro | Envelope portátil, offline y remoto v1 | Respaldo IndexedDB v1 |
| --- | --- | --- |
| Campos | `version: 1, salt, iv, ciphertext` | `version: 1, savedAt, salt, iv, ciphertext` |
| Cifrado | AES-256-GCM, etiqueta de autenticación de 128 bits (valor por defecto Web Crypto) | Igual |
| KDF | PBKDF2-HMAC-SHA-256, 600 000 iteraciones | Igual |
| Sal | 16 bytes aleatorios nuevos por cifrado | Igual |
| IV | 12 bytes aleatorios nuevos por cifrado | Igual |
| Codificación | Base64 de sal, IV y ciphertext con etiqueta; contraseña y JSON en UTF-8 | Sal e IV Uint8Array, ciphertext ArrayBuffer; contraseña y JSON en UTF-8 |
| AAD | Texto UTF-8 exacto `Dividend Tracker Pro encrypted snapshot v1` | Sin AAD; `savedAt` no autenticado |
| Lectura | Validador estricto de envelope v1 y migración de snapshot tras descifrar | Descifrado v1 y validación/migración por el flujo de recuperación |

La versión v1 continúa siendo el formato de escritura y lectura. No se modifica la criptografía ni la sincronización. Una versión desconocida debe rechazarse, nunca interpretarse con los parámetros de v1. El límite de 15 000 000 caracteres Base64 del ciphertext portátil sigue vigente. La contraseña no se envía al Worker ni se guarda de forma persistente por la aplicación para estas copias; las copias automáticas mantienen la contraseña en memoria durante la sesión.

**Plan de rotación:** si cambian las recomendaciones criptográficas o se sospecha compromiso, introducir un nuevo formato versionado mediante PR independiente. Registrar sus parámetros completos, validar límites antes de derivar claves (no aceptar costes KDF arbitrarios del archivo), autenticar los metadatos de versión y conservar lectores explícitos de v1 y fixtures históricas. Desplegar y comprobar primero los lectores compatibles en aplicación principal, variante offline, vault y, si procede, validador del Worker/protocolo remoto; después autorizar la escritura del formato nuevo. No cambiar unilateralmente el protocolo remoto ni activar la sincronización. Revisar también los slots latest/previous, rutas de restauración y clientes offline antiguos.

Para rotar una copia portátil, descifrar la original con su contraseña en un entorno de confianza, comprobar el snapshot, generar una nueva copia con contraseña y parámetros aprobados, y verificar su recuperación antes de retirar la anterior. Para el vault o la variante offline, la rotación requiere un flujo explícito todavía no implementado; no sobrescribir registros ni borrar el respaldo anterior para forzarla. Si una contraseña se ha filtrado, recifrar no revoca copias antiguas ya distribuidas: retirar las accesibles y asumir que las demás pueden haber quedado expuestas.

**Garantía de compatibilidad:** conservar lectura v1 como requisito de regresión de cada futura versión, con contraseña correcta, archivo íntegro y plataforma compatible. No se promete que una aplicación antigua lea un futuro v2. Mantener una copia original hasta verificar la nueva y conservar un lector de recuperación de v1 revisado si algún día se retira de la interfaz. No hay recuperación sin contraseña. La CI comprueba fixtures cifradas fijas de ambos formatos v1, escritura compatible mediante un lector independiente, rechazo de versión desconocida, contraseña incorrecta y alteración autenticada. Las pruebas no contienen datos ni contraseñas reales.

### Compatibilidad de datos 0.9.1 → 0.9.2 y futura 1.0 (P2.8)

La versión 0.9.1 incorporó composiciones manuales de ETF; 0.9.2 retiró sus paneles de concentración, exposición y solapamiento de la interfaz, no sus datos. Ambas versiones y la versión actual utilizan `schemaVersion: 1`.

| Campo JSON | Tratamiento |
| --- | --- |
| `fundProfiles` | Objeto opcional indexado por ISIN admitido: IE00B8GKDB10, NL0011683594, IE00BZ56RN96. Se conserva al validar, migrar y exportar el snapshot. |
| `fundProfiles[ISIN].date` y `.source` | Fecha ISO y fuente declarada de la composición. Se conservan incluso si la composición ya no está vigente. |
| `fundProfiles[ISIN].sector`, `.country`, `.holdings` | Listas de objetos `{label, weight}`, peso porcentual; las participaciones subyacentes se identifican por ISIN. Se mantienen los límites y validaciones originales. |
| Concentración, exposición, intervalo financiero y solapamiento | Resultados derivados en memoria, no campos de snapshot independientes. No se requiere migración de resultados calculados. |

Las copias de 0.9.1 y 0.9.2 con perfiles válidos pueden importarse mediante Datos y privacidad o la recuperación cifrada correspondiente; una copia anterior sin `fundProfiles` también es válida. El importador reemplaza la cartera tras confirmación, no mezcla automáticamente sus datos. Exportar antes una copia independiente y conservar el archivo original. Los perfiles inválidos se rechazan con el snapshot completo; no se borran silenciosamente ni se corrigen pesos. Si una copia falla, conservarla y revisar una copia de trabajo, sin sustituir el almacenamiento actual.

El objetivo de 1.0 es mantener `fundProfiles` como metadato histórico opcional y conservar su lectura y reexportación aunque siga sin interfaz de edición. No eliminar ni transformar estos campos automáticamente. Una futura decisión de retirada o cambio de formato requerirá PR independiente, aprobación, migración documentada, copia previa y pruebas de ida y vuelta; no cambiar `schemaVersion` bajo esta entrega. Las composiciones antiguas no constituyen datos de exposición actuales ni se verifican automáticamente con el proveedor.

La CI comprueba una fixture sintética con el formato 0.9.1, migración de snapshots sin versión o v0, copias JSON y cifradas v1, preservación de perfiles caducados y rechazo de composiciones inválidas. No se usan copias personales.

## Pruebas

La validación de GitHub Actions ejecuta auditoría de dependencias, `npm test` (incluida la prueba de huella de caché), pruebas de Workers, sincronización y diversificación, `npm run build`, simulación de despliegue Wrangler y pruebas Chromium de navegador y offline. Se comprueban importación, contabilidad, navegación móvil, valoración automática simulada, respaldos, migraciones y persistencia.


Las pruebas utilizan datos sintéticos, no credenciales ni carteras personales. Después de cada despliegue, comprobar manualmente Cloudflare Access en incógnito, versión visible, carga de cartera y cotizaciones. Las pruebas automatizadas no sustituyen esa comprobación en producción.

### Smoke test después del despliegue (P1.4)

Desde un terminal de confianza con Node.js 22, ejecutar después de que Cloudflare indique que el despliegue terminó. Usar un JWT de Access de corta duración de una sesión autorizada (cookie `CF_Authorization`), no la clave de Sparcero. No pegarlo en el repositorio, argumentos de comandos, chats ni registros. Ejemplo Bash:

```bash
# Sustituye el ejemplo por el origen HTTPS de tu propio Worker.
export SMOKE_BASE_URL='https://your-worker.example.com'
export SMOKE_EXPECTED_VERSION='0.10.5'
read -rs -p 'JWT de Access: ' SMOKE_ACCESS_JWT; echo
export SMOKE_ACCESS_JWT
npm run smoke
unset SMOKE_ACCESS_JWT
```

Por defecto, la versión esperada se lee de `package.json`; comprobar que corresponde al despliegue. El script solo realiza GET, exige HTTPS, no sigue redirecciones, no imprime credenciales ni cuerpos de respuesta y finaliza con código distinto de cero ante fallo.

| Comprobación | Criterio |
| --- | --- |
| `/api/account` y `/api/market-history` sin sesión | HTTP 401/403; un 302 hacia login no cumple el criterio estricto (revisar la política Access, sin debilitarla). |
| HTML autenticado | HTTP 200, tipo HTML, marcador de aplicación y versión visible en la cabecera. |
| Mercado autenticado | HTTP 200 JSON, contrato normalizado de Sparcero, todas las series EUR configuradas con cierres válidos, sin errores parciales ni diagnósticos `suspect` sin revisar. |

La prueba consume una petición autenticada de mercado; puede recibir cierres de la caché del Worker y no garantiza que se haya contactado al proveedor en ese instante. No modifica cartera ni sincronización. No crea tokens ni cambia políticas de Access. Si no se dispone de JWT autorizado, la prueba no puede certificar producción. CI ejecuta pruebas sintéticas del script mediante `npm test`, sin credenciales ni tráfico de producción. La comprobación de despliegue real es manual y posterior a la publicación; no confundirla con el dry-run.

## Historial de versiones

| Versión | Cambios principales |
| --- | --- |
| 0.10.5 | Dividend Insights & Calendar: TTM, forward bruto/neto, cobertura y yield on cost, frecuencia inferida, ventanas mensuales, referencias publicadas, vencimientos y filtros coherentes con los totales. |
| 0.10.4 | Accesibilidad y usabilidad: foco y teclado, diálogos nativos, avisos persistentes, etiquetas, ayudas ES/EN, calendario con señales no cromáticas, controles táctiles y alternativa mensual en lista. Conserva Liquid Glass y CSP Report-Only; sin cambios de lógica financiera. |
| 0.10.3 | Retirada de `unsafe-inline` de `style-src` en Report-Only; pruebas de bloqueo aisladas con la misma política exacta. Sin activar bloqueo en producción. R09 pendiente de validación real en Chromium/Android y dos despliegues consecutivos. |
| 0.10.2 | Reducción de estilos inline: CSS estático externo, valores visuales dinámicos validados mediante CSSOM y clases, pruebas de CSP estricta aislada en Chromium, PDF/OCR y offline/PWA. Cabecera Report-Only de producción sin cambios; retirada de `unsafe-inline` y bloqueo sujetos a validación posterior. |
| 0.10.1 | Liquid Glass Polish: iluminación ambiental estática en una capa fija, tintes más translúcidos y reflejos especulares, blur de 12–18 px limitado a tres superficies (nav y modal 18 px, valoración 16 px, cabecera 12 px), tarjeta de dividendos con cristal simulado, alternativa opaca y soporte de transparencia reducida cuando esté disponible. Pruebas de contraste compuesto al pico del orbe y de estructura visual. Sin cambios de lógica o seguridad. |
| 0.10.0 | Rediseño visual Liquid Glass: tokens y tres temas renovados, superficies de cristal con desenfoque limitado y opción local para desactivarlo, animaciones breves, gráficas refinadas y pruebas de contraste, accesibilidad y PWA offline. Sin cambios en cálculos financieros ni seguridad. |
| 0.9.6 | Modelo de amenaza y límites; agilidad criptográfica y compatibilidad de copias; compatibilidad de perfiles 0.9.1→0.9.2; smoke test post-despliegue; CSP Report-Only de mínimo privilegio (`frame-src 'none'`, `worker-src 'self'`) y PDF sin iframe; registro externo de namespaces, MARKET_LIMITER 1001 a 10/min y SYNC_LIMITER 1002 a 5/min; validación del contrato EOD de Sparcero y control de magnitud con cuarentena y confirmación local de eventos corporativos; consolidación de documentación operativa y pruebas de regresión. |
| 0.9.5 | Modern Cards: valoración compartida, jerarquía de cifras, tarjetas de dividendos y posiciones rediseñadas |
| 0.9.4 | Cabecera privada y compacta, cristal refinado, fondo oscuro, distintivos tipográficos locales |
| 0.9.3 | Liquid Emerald: navegación persistente, profundidad visual, animaciones breves y accesibilidad |
| 0.9.2 | Cartera simplificada, calendario prioritario, recordatorios secundarios, copias portátiles cifradas, caché automática y validación de devoluciones de Trade Republic |
| 0.9.1 | Concentración, exposición sectorial y geográfica, importación manual de composiciones y solapamiento (interfaz retirada en 0.9.2; datos históricos compatibles) |
| 0.9.0 | Copias locales automáticas cifradas y sincronización manual cifrada opcional (desactivada por defecto) |
| 0.8.4 | Exportación ICS local, fechas exdividendo y recordatorios opcionales |
| 0.8.3 | Importaciones más robustas: referencias distintas, conflictos, coincidencias ambiguas y normalización de activos |
| 0.8.2 | Rendimiento económico acumulado y reconciliación contable |
| 0.8.1 | Versionado JSON, protección de datos, recuperación y metadatos fiscales |
| 0.8.0 | Cierres de mercado mediante Sparcero y valoración automática |

## Hoja de ruta

Consulta el [plan de producto actualizado](ROADMAP.md) para ver hitos entregados, prioridades P0–P3, criterios de aceptación y limitaciones. El foco inmediato es verificar producción y recuperación en dispositivos; la versión 1.0 es un objetivo, no una publicación confirmada.


## Operación y seguridad

### Autenticación, rutas y cuotas

- JWT de Access verificado con RS256, emisor, audiencia, expiración e identidad no vacía.
- Rutas `/api` y `/api/*` ejecutan el Worker antes de los activos. Access debe seguir protegiendo todo el dominio.
- `MARKET_LIMITER`: 10 peticiones por 60 segundos por identidad verificada. El limitador de Cloudflare es local a la ubicación, no una cuota global exacta.
- **Namespace configurable:** `config/rate-limiters.json` es la fuente de verdad (`MARKET_LIMITER`: 1001; `SYNC_LIMITER`: 1002, independiente y preparado sin activar la sincronización). El valor de `wrangler.jsonc` es su copia materializada, necesaria para Wrangler; no es una variable de ejecución ni un secreto. Se usa un registro JSON porque los bindings de rate limiting requieren un identificador concreto en la configuración de despliegue de Wrangler; no se depende de interpolación de variables de entorno de ejecución en `ratelimits.namespace_id`. Mantener el archivo Wrangler en sintaxis JSON estricta.
- **Cuotas de rate limiting:** `MARKET_LIMITER` (1001) mantiene 10 solicitudes por minuto; `SYNC_LIMITER` (1002) tiene 5 solicitudes por minuto. Los namespaces se registran en `config/rate-limiters.json`; las cuotas se definen en `wrangler.jsonc` y se conservan al regenerar la configuración. La cuota de sincronización es más restrictiva por el acceso a R2, la validación de envelopes cifrados y las solicitudes GET/PUT para consultar y guardar copias. Ambos métodos consumen la misma cuota; cinco solicitudes no equivalen necesariamente a cinco guardados. Antes de activar la sincronización, probar el comportamiento ante HTTP 429 y confirmar que el guardado automático no choca con el límite. Cinco solicitudes por minuto es un punto de partida, no una cifra definitiva.
- El validador solo comprueba conflictos internos del repositorio; antes de desplegar en una cuenta nueva, verificar manualmente que 1001 y 1002 no estén en uso por otros Workers de esa cuenta. La exclusividad de 1002 en la cuenta actual también debe comprobarse antes de desplegar este cambio.
- Para cambiar un namespace, comprobar primero que el nuevo identificador no esté utilizado por otro Worker de la misma cuenta; editar el registro, ejecutar `npm run configure:rate-limits` y revisar ambos archivos en el diff. No reutilizar un namespace para `SYNC_LIMITER`. El cambio de identificador crea un espacio de contadores distinto.
- `npm run check:rate-limits` falla si falta un namespace, no es un entero positivo representado como cadena canónica, se repite un identificador o nombre de binding, falta un binding, existe uno sin registrar o la copia de Wrangler no coincide. Se ejecuta en CI y antes del build personalizado de Wrangler, también durante el dry-run normal. La CI incluye un dry-run negativo sin namespace y otro válido.
- Alcance: la comprobación detecta conflictos dentro del registro y del Wrangler de este repositorio; no puede inventariar otros Workers de la cuenta sin acceso autorizado a Cloudflare. Los entornos Wrangler con nombre no se admiten hasta definir su registro independiente. No habilita previews ni sincronización.
### Mercado y sincronización

- El proveedor tiene límite de respuesta de 2 MB por instrumento y timeout de 10 segundos; caché de una hora completa o cinco minutos parcial. Verificar compatibilidad con respuestas reales del proveedor.
- El Worker de cuentas está conectado al runtime; la sincronización requiere ENCRYPTED_SYNC_ENABLED=true, PORTFOLIO (bucket R2 privado) y SYNC_LIMITER. Sin los tres requisitos permanece desactivada. No activar hasta completar las pruebas reales con datos sintéticos.
### Cabeceras de seguridad y CSP

- `public/_headers` añade protecciones a recursos estáticos y CSP exclusivamente en modo `Content-Security-Policy-Report-Only` (P1.5). No bloquea recursos ni sustituye Cloudflare Access.
- No hay colector remoto de informes. Revisar la consola o eventos `securitypolicyviolation` sin enviar URLs ni datos de cartera a terceros.
- Política candidata de mínimo privilegio:
  - `worker-src 'self'`.
  - `frame-src 'none'`.
  - `object-src 'none'`.
  - `script-src 'self' 'wasm-unsafe-eval'`.
  - `wasm-unsafe-eval` es la única excepción adicional a `'self'` en `script-src`, necesaria para el núcleo WebAssembly de OCR. Sin `unsafe-eval` general ni `unsafe-inline`.
  - Origen propio para conexiones y fuentes.
  - Imágenes `data:` y `blob:` para justificantes.
  - `style-src 'self'` en Report-Only: se retira `unsafe-inline`. Los estilos propios estáticos y los atributos de estilo generados como HTML se han retirado; las gráficas y el indicador utilizan propiedades CSSOM individuales. Estas pueden serializarse como atributos `style` en el DOM, sin equivaler a insertar texto CSS inline mediante HTML.
- PDF.js y OCR utilizan workers locales. Al seleccionar un PDF se ofrecen enlaces para abrirlo en pestaña nueva o descargarlo; no se incrusta en iframe.
- CI verifica la política exacta y ejecuta Chromium para comprobar que una infracción sintética:
  1. Se registra sin bloquear en Report-Only.
  2. Se bloquea con la política candidata en un entorno aislado de pruebas.
- No se presupone que los encabezados estáticos se apliquen a respuestas generadas por el Worker.
- CI incluye una política aislada en bloqueo con `style-src 'self'` y el resto de directivas intactas: comprueba estilos computados, sondas negativas de HTML/`setAttribute`/`style`, CSSOM, gráficas, SVG, extracción real de PDF sintético, OCR sintético mediante Tesseract y reapertura offline. La excepción `wasm-unsafe-eval` se conserva para el núcleo WebAssembly de OCR; no se añade ninguna excepción. Los resultados efectivos se consultan en CI. Las pruebas históricas de CI (0.10.2) confirmaron cero infracciones legítimas en los recorridos estrictos de PDF/OCR, gráficas y offline/PWA. En 0.10.3 el entorno aislado usa exactamente la política Report-Only como política de bloqueo de prueba. Tras integrar y desplegar 0.10.3, comprobar el encabezado real y los recorridos en Chromium/Android durante dos despliegues consecutivos; el bloqueo de producción sigue pendiente de aprobación. No confundir la prueba aislada con la política de producción.
- No activar CSP en bloqueo hasta cumplir todos los criterios del hito R09 de ROADMAP.md y obtener aprobación expresa.

### Accesibilidad y usabilidad

- Navegación nativa, foco visible, teclado y restauración del foco; diálogos con cierre Escape y retorno al control de origen. Estados importantes anunciados mediante regiones persistentes, sin modificar la cuarentena R10.
- Objetivo táctil 44 × 44 píxeles CSS para acciones normales. Excepciones de ancho: calendario de siete columnas (mínimo 24 px y separación), gráfica mensual de doce barras (separación y alternativa en lista con los mismos importes) y controles compactos de tablas (encabezados semánticos, etiqueta y desplazamiento horizontal). No se fuerza un ancho que rompa la cuadrícula.
- Mantener contraste, movimiento reducido, contraste aumentado y presupuesto de blur; CI añade regresiones de teclado y semántica bajo CSP estricta. Las comprobaciones automatizadas no certifican conformidad WCAG completa ni sustituyen TalkBack y lector de pantalla reales.
- 0.10.4 podrá servir como segundo despliegue independiente de R09 únicamente tras completar las evidencias técnicas del primero (0.10.3); repetir toda la matriz en Android y Chromium reales. No supone aprobar R09 ni activar bloqueo.

### Contrato del proveedor Sparcero (EOD)

- Petición HTTPS a `/api/1.0/cgi/eod/` en `mifid.sparcero.com`, autenticación Bearer en el Worker, parámetros `isin`, `operatingVenue`, `from` y `to`; se solicitan cierres hasta ayer en UTC. No seguir redirecciones; límite de respuesta 2 MB.

| Campo | Contrato aceptado |
| --- | --- |
| `EUR` | Objeto de sesiones indexadas por fecha ISO real `YYYY-MM-DD`; puede estar vacío. |
| `EUR[fecha].c` | Número finito positivo o cadena decimal positiva con punto, obligatorio en sesiones completas. Se interpreta como EUR por participación/acción, sin reescalado ni redondeo en el adaptador. |
| `EUR[fecha].incomplete` | Booleano opcional; `true` excluye la sesión y permite ausencia de cierre. |
| Otros campos/divisas | Ignorados; no se convierten divisas. |
| Salida normalizada | `{mic,currency:"EUR",points:[{date,close}]}`, cierres numéricos ordenados y dentro del intervalo solicitado. |

Un HTTP 200 con esquema incompatible invalida toda la serie de ese ISIN (no se omiten filas incorrectas silenciosamente). Se devuelve un error genérico `Unexpected provider response format`, sin cuerpo del proveedor ni credenciales. Si quedan otras series válidas, la respuesta es parcial (200); si ninguna es válida, 502. Una serie vacía o sin sesiones completas se distingue de una incompatibilidad. El frontend conserva sus reglas de cobertura y respaldo a precios manuales.

`npm run test:sparcero` ejecuta las fixtures sintéticas de `scripts/fixtures/sparcero/`; también se ejecuta en `npm test` y CI. Comprueba esquema, tipos, fechas, decimales sin reescalado, sesiones incompletas, errores con HTTP 200 y aislamiento de fallos parciales. Las fixtures representan el contrato que acepta el adaptador; no son capturas verificadas del servicio real. La CI no consulta Sparcero ni puede detectar por sí sola un cambio remoto de formato que aún no se haya recibido. El Worker rechaza esos cambios cuando recibe una respuesta incompatible. Un cambio de unidad que mantenga los mismos campos y tipos no es detectable estructuralmente: confirmar las unidades y una respuesta real anonimizada con la documentación del proveedor antes de modificar el contrato.

#### Control de magnitud de cotizaciones (P1)

- Después de normalizar las sesiones completas, el Worker compara cada cierre con el anterior. Un factor mayor o igual a 10, o menor o igual a 0,1, pone el ISIN en cuarentena; se conserva el tramo anterior y no se incorpora automáticamente el resto. No se divide ni multiplica el precio para corregir su escala.
- La respuesta mantiene `series` para datos aceptados y `errors` para errores de contrato/conexión. `suspect` identifica anomalías por ISIN con mercado, moneda, motivo, fechas, referencia, cierre observado, factor y tramos separados. El ISIN sospechoso no aparece en `series` ni en `errors`. HTTP 200 permite comunicar diagnósticos incluso si todas las series son sospechosas; HTTP 502 se conserva para ausencia de resultados y diagnósticos. La caché del Worker conserva históricos aceptados previos en memoria y utiliza el TTL parcial para anomalías.
- El navegador compara también fechas coincidentes con el histórico local aceptado o, sin solape, el primer cierre posterior con el último cierre local. Conserva los datos anteriores sin renovar su antigüedad y bloquea la valoración automática de la cartera si un activo abierto está afectado; muestra precios manuales y excluye la serie del gráfico. Una anomalía ajena a la cartera no bloquea la valoración.
- Los splits, contrasplits y movimientos reales extremos pueden activar el aviso. En Informes, solo tras verificar evento, unidades y participaciones con el bróker, el usuario puede confirmar la nueva escala para ese ISIN. Se registra localmente la fecha, mercado y referencia concreta; se admite únicamente el tramo posterior sin nuevos saltos. No se ajustan participaciones, operaciones, costes ni dividendos. El Worker sigue devolviendo el tramo posterior en `candidatePoints`, separado de `series`, aunque exista una confirmación local; esta no se envía al servidor. Si hay otro salto dentro de ese tramo, la serie vuelve a quedar bloqueada y no se reutiliza la confirmación anterior. Se mantiene el respaldo manual hasta disponer de una serie revisable sin saltos adicionales. El gráfico no reconstruye automáticamente el historial anterior al cambio de escala.
- Limitación: un reescalado simultáneo de todo el histórico conserva las razones entre cierres consecutivos y el Worker no puede detectarlo con esta regla. Una referencia local previa vigente puede detectarlo; sin ella (incluida una caché anterior caducada hace más de 30 días, sin un diagnóstico o confirmación aplicable), o si el cambio no alcanza el umbral, no hay garantía. Un histórico íntegramente reescalado puede pasar ambos controles cuando no hay referencia local vigente; se prueba expresamente este límite. Los datos se deben contrastar con el proveedor y el bróker. Las pruebas usan datos sintéticos, no certifican la exactitud de precios reales.


### Validación y despliegue seguro

La integración original de seguridad, limpieza y modularización mantuvo la versión y las dependencias. Los cambios posteriores siguen el mismo flujo: PR independiente, CI en verde y aprobación del propietario. Consultar [Uso y despliegue](#uso-y-despliegue) y [Pruebas](#pruebas).

| Momento | Comprobación |
| --- | --- |
| Antes de fusionar y desplegar | Revisar Access, aislamiento de previews, secretos y exclusividad del namespace en la cuenta de Cloudflare. Ejecutar `npm ci --no-audit --no-fund`, `npm test`, `node --test scripts/test-workers.mjs scripts/test-sync.mjs scripts/test-diversification.mjs`, `npm run build` y `npx wrangler deploy --dry-run --outdir /tmp/dividend-worker-dry-run`, además de las pruebas Chromium de CI. |
| Después del despliegue | Ejecutar el [smoke test](#smoke-test-después-del-despliegue-p14), comprobar Access autenticado y no autenticado desde incógnito, versión publicada, cierres reales y reapertura offline. |
| Límites de CI | Datos y claves sintéticos, servicios externos simulados; no verifica políticas del dashboard, exclusividad de namespaces en toda la cuenta, conectividad real de Sparcero ni exactitud de precios reales o eventos corporativos. |

### Sincronización cifrada opcional (0.9.0)

**Desactivada por defecto.** No activar ni crear recursos sin aprobación expresa. El guardado habitual sigue siendo local; Drive es una copia manual, no sincronización automática. Para una futura activación autorizada:

1. Crear un bucket R2 privado sin acceso público y vincularlo como `PORTFOLIO`.
2. Verificar el limitador independiente `SYNC_LIMITER` ya registrado y materializado en Wrangler (5 solicitudes por minuto, namespace 1002), comprobar su exclusividad en la cuenta y verificar Cloudflare Access. El binding por sí solo no activa la sincronización.
3. Validar la configuración y, solo en un entorno de prueba aislado y autorizado, establecer `ENCRYPTED_SYNC_ENABLED=true`. Probar primero con datos sintéticos en dos perfiles separados. No usar datos de cartera reales hasta confirmar aislamiento y recuperación.
4. Mantener producción desactivada hasta aprobación independiente y verificación de los tres requisitos. El servidor recibe únicamente envelopes cifrados con AES-GCM; la contraseña no se envía. La sincronización no combina operaciones automáticamente.

Las copias automáticas locales se ejecutan durante la sesión abierta y conservan la última y la anterior. La cartera principal sigue en localStorage sin cifrar. La pérdida de contraseña impide descifrar las copias cifradas. Mantener una copia independiente, preferentemente cifrada; consultar [Privacidad y recuperación](#privacidad-y-recuperación) y [Agilidad criptográfica](#agilidad-criptográfica-y-compatibilidad-de-copias-p16).

## Arquitectura modular

`public/js/app.js` inicializa la interfaz y registra eventos. `shared.js`, `localization.js`, `assets.js` y `ui-helpers.js` contienen utilidades y metadatos; `schema.js` conserva validación y migraciones; `state.js` gestiona persistencia y ajustes; `finance.js`, `calendar.js` y `projection.js` conservan cálculos y calendario; `imports.js` e `import-ui.js` separan el procesamiento de documentos/CSV de su interfaz; `market.js` gestiona cotizaciones; `backup.js` y `vault.js` gestionan copias y almacenamiento cifrado. `public/vendor/ocr.mjs` sigue siendo el lector OCR local. Los identificadores de almacenamiento y el esquema JSON no cambian. Ejecutar mediante servidor HTTP, no abriendo el HTML como archivo local; los módulos requieren HTTP y tipos MIME correctos.

Las pruebas de importación consumen los módulos directamente y Chromium sirve el árbol `public/` completo. No se exponen variables globales de pruebas en producción.

## Licencia

Código distribuido bajo la [licencia MIT](LICENSE). Las dependencias y los recursos de terceros conservan sus respectivas licencias. No se incluyen credenciales, carteras personales ni acceso al entorno de producción del autor.
