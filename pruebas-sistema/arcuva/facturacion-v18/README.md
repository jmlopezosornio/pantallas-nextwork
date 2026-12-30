# NextWork Facturación V18 — revisión de homologación, 30/12/2026

**Backend V18 publicado en modo de consulta (30/12/2026). No emite en producción. La primera Factura C autorizada y la V15 quedan intactas.** Esta rama conserva el frontend de pruebas pendiente de publicación; la nueva función alojada tiene emisión y recuperación bloqueadas. El proyecto Pantallas también administra pantallas en servicio: no aplicar cambios ajenos a los archivos listados.

## Archivos y explicación en lenguaje simple

| Ruta (desde pruebas-sistema/arcuva/) | Qué hace |
|---|---|
| facturacion.js (existente, modificado solo en pruebas) | Agrega consultar estado, emisión con confirmación y recuperación. Conserva los botones V15, el historial y el PDF previo. Corrige el redondeo mostrado para que coincida con el servidor. Guarda solo un identificador opaco por usuario en el navegador. |
| facturacion-v18/supabase/functions/facturacion-autorizacion-homo-test/index.ts (nuevo) | Comprueba una sesión y el permiso de superadministrador activo, consulta ARCA y reserva, emite una sola vez y guarda el resultado. Nunca acepta un número del navegador. |
| facturacion-v18/supabase/functions/facturacion-autorizacion-homo-test/core.mjs (nuevo) | Recalcula importe en centavos, valida documento y fechas, arma una solicitud C y verifica las respuestas. Es comprobable sin red. |
| facturacion-v18/supabase/functions/facturacion-autorizacion-homo-test/wsaa.ts (nuevo) | Reutiliza el mecanismo WSAA de V15 y el cache cifrado existente; el CUIT se toma de la configuración de servidor y no se copia ningún valor de credencial. Solo usa endpoints de homologación, sin seguir redirecciones. En la V18 se actualizó node-forge a 1.6.0 y se corrigió el tipo del buffer AES-GCM. |
| facturacion-v18/supabase/config.toml (nuevo) | Mantiene la verificación JWT habilitada. El servidor verifica adicionalmente la identidad y el permiso. |
| facturacion-v18/sql/arca_homo_v18.sql (nuevo, aplicado 30/12/2026) | Crea una tabla independiente con unicidad de número, sin acceso del navegador, estados protegidos e identificador idempotente. |
| facturacion-v18/tests/core.test.mjs (nuevo) | Ensayos de reglas y SOAP ficticio, sin emitir CAE, más inspecciones estáticas de seguridad y SQL. |
| facturacion-v18/tests/db-smoke.sql (nuevo) | Comprobación de restricciones en una base local desechable. Ejecutado satisfactoriamente en PostgreSQL local; no en Pantallas. |
| facturacion-v18/tests/runtime-harness.mjs (nuevo) | Prueba Deno con el cliente Supabase real, respuestas HTTP ficticias, cache cifrado y firma WSAA efímera. Sin permiso de acceso a la red. |
| facturacion-v18/tests/local/ (nuevo) | Herramienta reproducible de pruebas de PostgreSQL y Deno, con dependencias exactas y package-lock; solo Linux x64. |
| facturacion-v18/README.md (nuevo) | Guía y criterios de aceptación. |

No se modifica: V15 de arca-homologacion-arcuva-test ni su experimental-status, facturacion-validacion-borrador-test, facturacion-catalogos-homo-test, facturacion-historial-homo-test, cache WSAA, tabla de primera prueba, reproductores ni archivo facturacion.js de la raíz. El nuevo registro y el PDF variable se integrarán al historial general en la segunda etapa. El registro V18 conserva solo los datos fiscales y renglones necesarios para la conciliación; nombres/domicilios definitivos para PDF quedan fuera de esta etapa. No se consulta padrón fiscal.

## Reglas y decisiones

- R-02: último autorizado por ARCA (FECompUltimoAutorizado) + 1; CbteDesde/CbteHasta iguales. No se promete número 2 sin consultar ARCA.
- R-06: INSERT atómico y dos índices únicos: identidad de número vigente y una única operación sin resolver por emisor/punto/tipo. El rechazo explícito queda auditado pero no consume el número; la próxima operación vuelve a consultar ARCA. El ID de operación no admite otro contenido.
- R-07: ante timeout/respuesta inválida se llama FECompConsultar. Solo se recupera si los campos coinciden con el registro. Un 602 aislado NO libera el número ni provoca reenvío. En caso incierto que no pueda conciliarse se necesita revisión humana; no se ofrece un botón de reenvío ni una edición directa de estados.
- R-03/R-04/R-05: CUIT y punto de venta de ambiente de servidor; cantidades en milésimas, precio en centavos, multiplicación entera y redondeo por renglón. El total del navegador se usa solo para detectar discrepancias. Neto = total, IVA/tributos/exento/no gravado = 0; no se manda array IVA. Se mantiene el tope de prueba V17 de ARS 1.000.000 (no es un umbral legal).
- R-08: PENDIENTE → APROBADO / RECHAZADO / ERROR; ERROR → APROBADO solamente por conciliación. Una autorización no se modifica. Un fallo de base de datos no genera otro envío.
- R-13: ambiente exacto homologacion, endpoints de homologación constantes, flag positivo explícito; se impide redirección. La recuperación puede consultar ARCA aunque el flag de emisión quede apagado, únicamente en una futura versión autorizada. La publicación inicial tiene además `PUBLICACION_CONTROLADA: boolean = true`: solo permite consultar estado, sin contacto con ARCA, incluso si el flag de ambiente fuera true.
- R-14: usuario autenticado por Auth y superadministrador activo consultado en la tabla usuarios; no basta una clave de API ni datos editables del usuario. RLS, grants y sin DELETE para el rol de servicio.
- R-01: autorización única mediante FECAESolicitar, comprobante C tipo 11; número, identidad, fecha, resultado, CAE y vencimiento comprobados antes de persistir. La aprobación simulada NO equivale a integración real.
- La API nueva es independiente para preservar V15; esta decisión no autoriza a eludir controles de plataforma.

## Documentación ARCA consultada

- [Manual WSFEv1 RG 4291](https://www.arca.gob.ar/fe/ayuda/documentos/wsfev1-RG-4291.pdf): FECAESolicitar, FECompUltimoAutorizado, FECompConsultar, ventana de fecha (concepto 1 ±5 días y no exceder mes de presentación; 2/3 ±10 días), fechas del servicio obligatorias para 2/3, recuperación ante timeout, numeración correlativa y campos de Factura C.
- [Manual COMPG, tabla condición IVA](https://www.arca.gob.ar/ws/documentacion/manuales/manual-desarrollador-ARCA-COMPG.pdf#page=196): 5 = Consumidor Final, clase C permitida. La V18 vuelve a verificar el catálogo de clase C mediante FEParamGetCondicionIvaReceptor antes de cualquier reserva.
- [ARCA, datos de comprobantes](https://www.arca.gob.ar/fe/emision-autorizacion/datos-comprobantes.asp): el umbral de identificación obligatoria del consumidor final publicado al 30/12/2026 es ARS 10.000.000. La prueba conserva un límite propio más bajo. Si se solicita identificación para deducción, el CUIT debe informarse según RG 5866. El alcance inicial no comprende documentación de extranjeros ni condiciones IVA especiales. No se debe usar esta configuración para producción.
- [Supabase funciones, autenticación](https://supabase.com/docs/guides/functions/auth-headers) y [publicación](https://supabase.com/docs/guides/functions/deploy).

El manual presenta una inconsistencia editorial en el ejemplo de la etiqueta de solicitud del catálogo IVA; se mantiene el método FEParamGetCondicionIvaReceptor que figura como operación y respuesta oficial y que ya usa la función de catálogos V1. Verificar su respuesta real. FECompConsultar debe devolver los campos necesarios, incluida la condición IVA; si alguno falta, V18 queda incierta en vez de asumir una autorización. Validar WSDL real y forma de respuesta con el desarrollador antes de habilitar.

## Instrucciones de prueba (sin publicar)

Desde pruebas-sistema/arcuva:

```sh
node --check facturacion.js
node --test facturacion-v18/tests/core.test.mjs
deno check facturacion-v18/supabase/functions/facturacion-autorizacion-homo-test/index.ts
```

### Resultados de validación aislada (30/12/2026)

- Node 24: 14/14 ensayos de reglas y SOAP ficticio.
- Deno 2.9.10: análisis de tipos del index.ts y los helpers aprobado; se sustituyó la importación CDN por el paquete npm de la misma versión de Supabase, se corrigió la inferencia del buffer de Web Crypto y se actualizó node-forge de 1.3.1 a 1.6.0.
- PostgreSQL 17.12 local y desechable: 13/13 comprobaciones, aplicando el SQL revisado y probando dos conexiones reales. La segunda reserva concurrente esperó y falló con SQLSTATE 23505. ERROR retiene la exclusividad; el rol de servicio no borra y los roles anon/authenticated no acceden directamente.
- Deno y SDK Supabase: 11/11 comprobaciones del handler con respuestas simuladas y sin permiso de red. Incluye firma CMS con certificado/clave de ensayo generados temporalmente en memoria, almacenamiento cifrado y reutilización, además de autorización, rechazo, estados y permisos.
- npm audit del conjunto fijado: 0 vulnerabilidades reportadas al concluir la prueba. La dependencia antigua de V15 no fue modificada; su eventual actualización es una tarea independiente.
- No se probaron aún el runtime alojado, la autenticación real WSAA, la respuesta real de ARCA ni la emisión de un nuevo CAE. La prueba local recrea los roles/esquemas mínimos de Supabase, no es un clon del proyecto Pantallas.

Para repetir el conjunto en un equipo Linux x64 con Node 24 y npm:

```sh
cd facturacion-v18/tests/local
npm ci --ignore-scripts
npm audit --omit=dev
npm run validate
```

La publicación controlada se prueba con el flag de ambiente activado para comprobar que no emite ni recupera ni llama a ARCA. La suite completa de emisión simulada se ejecuta con el bloqueo desactivado exclusivamente en una copia temporal sin permiso de red; el código publicado sigue bloqueado.

El runner crea y destruye una base PostgreSQL local con datos ficticios en un directorio temporal, comprueba su identidad antes de cualquier SQL y utiliza el puerto de loopback 55438. Si el puerto está ocupado falla; nunca apunta a Pantallas. Conserva dependencias exactas mediante package-lock.json. La prueba Deno utiliza exclusivamente artefactos locales y no dispone de permiso de red. Los resultados se solapan parcialmente: no equivalen a 38 escenarios de homologación fiscal independientes.

## Lista de aceptación para homologación

Los IDs T-01 a T-12 se usan aquí como correspondencia de trabajo con las prioridades aportadas; el documento recuperado "Revisión técnica de autorización variable" no enumera literalmente los doce casos originales. Verificar correspondencia con la matriz original antes de cierre.

| Caso | Cómo confirmar en homologación, antes de declarar listo |
|---|---|
| T-01 | Con flag ausente o false, status informa desactivado y emit rechaza antes de contactar ARCA. Ambiente distinto de homologacion también rechaza. |
| T-02 | Consultar último autorizado por punto/tipo: si devuelve 1, ambas puntas del siguiente deben ser 2. Comparar el registro, no fijar el valor. |
| T-03 | En entorno aislado, dos solicitudes concurrentes no pueden reservar el mismo número; un ERROR/PENDIENTE impide también otra reserva en la serie. Confirmar índices y prueba con dos conexiones. |
| T-04 | Renglones decimales (1,005 unidades × $1 = $1,01), total de servidor igual a neto, IVA 0. Manipular el total en una prueba local y verificar rechazo. |
| T-05 | Con autorización expresa y datos de ensayo, solicitar un único CAE. Verificar APROBADO, número, CAE, vencimiento y consultar el mismo comprobante en ARCA. |
| T-06 | Probar primero un rechazo simulado; si se acuerda una prueba de rechazo real, confirmar RECHAZADO, observaciones y sin CAE. No asignar siguiente número manualmente. |
| T-07 | Simular timeout después del envío y respuesta de consulta coincidente: debe recuperar APROBADO con el CAE original sin segunda llamada de emisión. |
| T-08 | Simular timeout y respuesta 602/no disponible: debe quedar ERROR o PENDIENTE, bloquear nuevas reservas y permitir solo consulta. No probar provocando timeout en producción. |
| T-09 | Probar fecha imposible, fuera de ventana, período invertido, vencimiento anterior, CUIT inválido y documento no compatible. Todos deben fallar antes de emisión. |
| T-10 | Consultar catálogo C real y verificar condición 5 y los tipos admitidos. Una condición que ARCA no retorna debe causar rechazo previo. |
| T-11 | Simular consulta con importe, receptor o fecha distintos: no puede marcar APROBADO. Verificar que un estado terminal no se puede sobrescribir. |
| T-12 | Usuario no autenticado, usuario común o inactivo: denegados. Usuario superadmin activo con flag off: no emite. Verificar que V15 experimental-status conserva su forma y que el registro Nº 1 sigue autorizado; no pulsar la emisión V15. |

## Orden de despliegue (requiere aprobación separada)

1. Revisión de rama contra main: `git diff main...HEAD --stat`, `git diff --check main...HEAD` y `git diff main...HEAD`. Solo los archivos listados. Escaneo de secretos con gitleaks instalado y su comando vigente (ver `gitleaks --help` y usar modo git sobre esta rama o directorio). Revisar manualmente PEM/JWT/claves de servicio/API/códigos de acceso almacenados; no subir valores. Verificar que solo aparezcan endpoints de homologación en la función nueva. No copiar secretos al repositorio, al chat, a un archivo .env versionado ni al comando.
2. Confirmar permisos del proyecto Pantallas, ambiente de ARCA y punto de venta de homologación. Revisar RLS, restricciones de la tabla usuarios y respaldos. Usar CLI instalado y comprobar `supabase --version`, `supabase migration new --help`, `supabase functions deploy --help`. Desde un checkout de despliegue con historial de migraciones consistente, crear una migración con `supabase migration new arca_homo_v18_comprobantes` y copiar solamente el SQL revisado al archivo generado. Si no hay historial reconciliado, el desarrollador debe aplicar exclusivamente el SQL revisado mediante el mecanismo de migración autorizado, sin un db push masivo.
3. En el panel de Supabase configurar estos **nombres** (valores exclusivamente en el panel, no compartir aquí): `ARCA_AMBIENTE` (homologacion), `ARCA_HOMO_CUIT` (el mismo emisor autorizado de V15), `ARCA_HOMO_PTO_VTA` (el punto autorizado de prueba), `ARCA_HOMO_EMISION_VARIABLE_ENABLED` (false). Verificar presencia de `ARCA_HOMO_CERT_PEM` y `ARCA_HOMO_PRIVATE_KEY_PEM` existentes; no reemplazarlos sin motivo. `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` son variables internas del runtime; jamás exportar sus valores. Verificar que el identificador dinámico del cache coincide con el ya usado por V15.
4. Desde el checkout de despliegue, incorporar la carpeta de la función nueva en `supabase/functions/facturacion-autorizacion-homo-test/` y la sección de config JWT en el config existente sin sobrescribir otras configuraciones. Ejecutar `deno check`, pruebas locales y un escaneo de secretos. Con la sesión local autorizada, `supabase login`, `supabase projects list`, `supabase link --project-ref <REF_PANTALLAS_VERIFICADA>`. Verificar que no hay migraciones inesperadas. Si se usa CLI, solo tras `supabase db push --dry-run` que muestre la migración revisada y nada más, aplicar con `supabase db push`; no usar si existe divergencia. Revisar la tabla resultante y sus grants; ejecutar asesores de base de datos. No ejecutar tests/db-smoke.sql en Pantallas.
5. Con emisión variable apagada: `supabase functions deploy facturacion-autorizacion-homo-test`. No usar `--no-verify-jwt`, no desplegar todas las funciones ni tocar V15. En el panel, confirmar slug, versión, JWT y ausencia de secretos en el código. Si un control rechaza una operación, detenerse, guardar el error exacto redactado para soporte y no tratar de eludirlo.
6. Publicar únicamente el nuevo frontend de la ruta de pruebas autorizada tras revisar diferencias. Validar status desde el formulario, confirmar que el botón de emisión permanece deshabilitado y probar permisos. Mantener el resto de la interfaz y V15 intactos.
7. Solo tras aprobar T-01 a T-04 y T-09 a T-12 y con autorización expresa del titular, publicar una versión revisada que retire el bloqueo `PUBLICACION_CONTROLADA` y habilitar temporalmente el flag en homologación y ejecutar T-05 con datos ficticios. Si algún resultado es incierto, apagar el flag y consultar, sin reenviar. Apagar nuevamente el flag al finalizar. No usar datos reales; esta prueba no tiene validez fiscal.

## Reversión y limitaciones

Desactivar el flag inmediatamente; mantener registros, no borrar ni renumerar comprobantes. Revertir únicamente el frontend de pruebas al commit base si es necesario. No borrar la función hasta conciliar las operaciones pendientes. El historial y PDF existentes muestran la primera prueba V15, no la nueva factura; completar en etapa 2 desde los datos persistidos. La revisión inicial no alteró Pantallas. La publicación controlada posterior creó solo la tabla y la función V18; no contactó a WSFE para obtener un CAE. La validación del runtime alojado en Supabase (el runtime Deno local ya pasó), el manejo WSAA bajo concurrencia entre funciones existentes, el catálogo y la respuesta exacta de ARCA permanecen pendientes. Se conserva el mecanismo de cache existente; V18 no sobrescribe un ticket válido con un marcador de rechazo.


## Acta de publicación controlada — 30/12/2026

- Proyecto Pantallas verificado: ACTIVE_HEALTHY. Migración `arca_homo_v18_comprobantes` aplicada con éxito. Tabla vacía (0 registros), RLS habilitada, dos índices únicos parciales, trigger de control de transiciones activo; anon y authenticated sin permisos; backend puede leer, insertar y actualizar, no borrar.
- Edge Function nueva `facturacion-autorizacion-homo-test`, versión 1, ACTIVE, JWT obligatorio. Los tres archivos descargados tras la publicación coinciden exactamente con los archivos revisados. Bloqueo de publicación controlada activo: solo consulta de estado, emisión y recuperación desactivadas independientemente del flag de ambiente.
- Las 14 funciones existentes conservaron sus versiones y hashes; V15 continúa activa. Factura C de homologación número 1 continúa autorizada. Ninguna nueva factura V18.
- El asesor de seguridad notifica RLS sin políticas (INFO): intencional, porque los clientes web no pueden acceder directamente. El acceso de backend fue verificado por permisos.
- Pruebas locales: 14 de reglas, 11 del flujo simulado, 13 de PostgreSQL local y 4 de publicación controlada; sin vulnerabilidades reportadas en la auditoría de dependencias. No constituyen 42 pruebas fiscales independientes.
- La llamada de publicación fue aceptada: no hubo bloqueo de OpenAI en esa operación. No se hizo prueba de invocación autenticada en el runtime alojado, ni se publicó el frontend, ni se modificó ninguna configuración secreta. Próxima etapa: probar la consulta de estado desde un usuario autorizado, sin habilitar emisión.

## Interfaz V18 — verificación controlada

- Solo el archivo existente `pruebas-sistema/arcuva/facturacion.js` se incorpora al portal de pruebas; el portal operativo, los reproductores, el resto de scripts y la V15 no cambian.
- El acceso V18 está en Facturación → Facturación personal → Consultar estado V18. Distingue conexión confirmada, configuración completa o pendiente, registro existente y emisión bloqueada. No envía datos del borrador al consultar estado.
- Doble bloqueo: `PUBLICACION_CONTROLADA_V18=true` en la interfaz y `PUBLICACION_CONTROLADA=true` en la función. La interfaz solo admite status incluso si el servidor informara habilitación inesperada. No solicita CAE, ni crea identificador nuevo ni permite recuperar en esta publicación.
- Pruebas nuevas: `node --test pruebas-sistema/arcuva/facturacion-v18/tests/ui-controlled.test.cjs` (10/10, DOM y respuestas simuladas; sin red). Se repitieron asimismo las 42 verificaciones del servicio local y PostgreSQL. La validación en una sesión real requiere un superadministrador activo.

## Diagnóstico de configuración (V18, publicación controlada)

- Se modifica exclusivamente la función existente `facturacion-autorizacion-homo-test` (archivos `core.mjs`, `index.ts`; `wsaa.ts` permanece intacto), y el archivo de interfaz de pruebas `pruebas-sistema/arcuva/facturacion.js`. No se cambia V15, SQL, secretos ni otras funciones.
- La acción autenticada `status`, solo para superadministradores activos, agrega `diagnostico` con seis nombres fijos y estados de vocabulario cerrado: correcto, ausente, inválido, presente sin validar, activado, desactivado o ausente y desactivado por defecto. No devuelve valores de entorno, extensiones ni material confidencial. La presencia no verifica validez del certificado ni comunicación WSAA/WSFE.
- La interfaz solo imprime etiquetas y estados predefinidos. Una versión previa sin este campo sigue siendo compatible. Continúan ambos bloqueos de publicación controlada.
- Validación local: 15 reglas, 11 llamadas simuladas de runtime, 5 controles de publicación, 13 de PostgreSQL y 12 de interfaz; auditoría de dependencias sin vulnerabilidades reportadas. Los contadores se solapan parcialmente, no son pruebas fiscales independientes.
