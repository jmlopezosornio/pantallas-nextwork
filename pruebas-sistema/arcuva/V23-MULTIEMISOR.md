# NextWork — V23 Base de facturación portable (instalaciones independientes)

**Decisión de arquitectura (01/01/2027):** replicar el módulo en sistemas totalmente separados, cada uno con un único emisor propio (por ejemplo, Agenda AMUC). Compartir el código fuente reutilizable, no una instancia operativa, base de datos, proyecto Supabase, credenciales, usuarios, catálogos ni historial. La rama conserva su nombre histórico `facturacion-v23-multiemisor`, pero no se construirá una plataforma compartida de múltiples CUIT.

## Punto de partida

- Rama de origen: `facturacion-v22`.
- Commit de referencia: `43c05a66f96de7987f3318cf31763f71bf8fc9d7`.
- Archivo frontend: `pruebas-sistema/arcuva/facturacion.js`.
- Blob de referencia: `447580990408773a320dfdffe08f1c5e95a99ef2`.
- Estado: copia de desarrollo, **no desplegada y no habilitada para emitir**. No cambiar la rama V22 ni activar emisión en producción como parte de esta etapa.

## Reutilización

Conservar el diseño V22: selección, registro y edición de clientes; condición de venta Cuenta corriente, editable; conceptos reutilizables (001 libre y 101 en adelante); historial por fecha; recuperación de CAE; generación automática de PDF sin impresión del navegador; restricciones de edición sin contraseña de apertura. El generador existente usa RC4, no AES-256; su sustitución queda pendiente.

## Dependencias verificadas del frontend

- Identificador de empresa fijo, referencias al portal Arcuva y tabla de borradores `pruebas_arcuva_facturacion_borradores`.
- Clientes y grupos consultados en las tablas `clientes` y `grupos`.
- Punto de venta 00002 y tipo de comprobante 011 (Factura C) fijos en partes de la validación, preflight, recuperación e impresión.
- Perfil fiscal recuperado con condición Monotributista; plantilla y logotipo vinculados a NextWork.
- Claves locales de operación de homologación y producción: deben aislarse también por contexto autorizado de emisor y ambiente.
- Invocaciones desde el frontend: `facturacion-historial-homo-test`, `arca-homologacion-arcuva-test`, `facturacion-validacion-borrador-test`, `facturacion-catalogos-homo-test`, `facturacion-autorizacion-prod`, `facturacion-conexion-prod`, `facturacion-autorizacion-homo-test`.
- El código fuente de las ocho funciones desplegadas se recuperó directamente desde Supabase en una copia de referencia privada, con versiones y metadatos de 13 tablas (sin filas ni secretos de configuración). Se verificó la integridad del archivo. Las funciones no se publicaron en Git ni se desplegaron de nuevo. Esta rama conserva el frontend; la captura del backend es independiente y no es todavía un instalador reproducible.

## Contrato de perfil de emisor (propuesto, no implementado)

- Identificador interno inmutable, CUIT, razón social, nombre comercial, domicilio fiscal, condición IVA, ingresos brutos, inicio de actividades, logo.
- Puntos de venta habilitados, tipos de comprobantes admitidos, ambiente y estado de habilitación.
- Referencia interna a credenciales del servidor, nunca certificados, claves privadas ni tokens en navegador, repositorio o archivo exportado.
- El servidor decide qué emisores puede consultar y operar cada usuario. No confiar en CUIT, punto de venta, ambiente, perfil ni permisos enviados por el cliente.

## Separación y seguridad

- Identificar clientes, conceptos, borradores, facturas y operaciones por emisor. No replicar datos fiscales o comerciales existentes a otro emisor.
- Autorización server-side y RLS con pertenencia al emisor; pruebas explícitas contra acceso cruzado por ID.
- Numeración, control de concurrencia, idempotencia, tickets y recuperación de CAE separados por emisor, ambiente, punto de venta y tipo de comprobante. No asumir que un nuevo emisor empieza en 1.
- Mantener los datos fiscales del comprobante autorizado inmutables en el historial. Impresión y QR se reconstruyen desde ese registro, no desde el perfil actual.
- Validar cada tipo de comprobante de forma independiente; A/B y notas de crédito no quedan habilitadas por incorporar un nuevo CUIT.
- Nunca copiar claves privadas, certificados, secretos, tickets, ni habilitación de emisión de un emisor a otro. Configurar cada emisor mediante un procedimiento autorizado y validar primero en homologación.
- Cada instalación conserva el mismo contrato y un proyecto Supabase/base de datos, configuración, funciones, secretos y dominio o frontend propios. No habrá un selector de emisores ni acceso cruzado entre instalaciones. Para Agenda AMUC, integrar el módulo con sus clientes y reservas únicamente dentro de su propia instalación, sin migrar información de NextWork.

## Etapas

1. **Base V23**: preservar V22 y documentar el inventario (esta etapa).
2. **V23**: análisis de la captura de backend y metadatos (recuperados), completar dependencias SQL, diseñar un perfil configurable, ejecutar pruebas de regresión del flujo V22 sin emitir, y validar con datos ficticios.
3. **V24**: empaquetado reproducible, instalación independiente en un sistema piloto (Agenda AMUC si se confirma), configuración fiscal y homologación del emisor autorizado. No desplegar las funciones ni ejecutar migraciones en el sistema piloto hasta identificar su proyecto, arquitectura y requisitos fiscales.
4. **V25**: evaluar e implementar nuevos comprobantes con reglas fiscales y homologación por tipo.

## Criterios para liberar

- V22 sin cambios y regresión de facturación actual aprobada.
- Dos instalaciones de prueba con datos ficticios, proyectos y secretos independientes; comprobar que ninguna consulta, caché de autenticación, emisión ni recuperación cruza el límite entre ellas.
- El cliente no puede seleccionar arbitrariamente credenciales ni autorizar emisión; el backend bloquea emisión no habilitada.
- Historial, numeración, QR y CAE coherentes con el emisor correcto.
- PDF y catálogo se mantienen y el logo se elige por perfil.
- No registrar contraseñas, certificados privados ni datos reales en fixtures. No realizar una emisión de producción como prueba técnica.

## Captura de referencia (01/01/2027)

- Funciones desplegadas recuperadas: conexión prod v7, autorización prod v3, autorización homo v17, historial homo v15, homologación Arcuva v29, validación borrador v15, catálogos homo v15, diagnóstico v16.
- Inventario estructural: 13 tablas, 118 columnas, 69 restricciones, 26 índices, 15 políticas y 2 triggers. No incluye filas ni cuerpos de funciones SQL dependientes.
- El proyecto de Agenda AMUC no figura en la conexión Supabase actual. Identificar su proyecto y repositorio antes de instalar o modificar nada allí.


## Perfil fiscal de responsable inscripto — caso Arcuva (02/01/2027)

Ampliar el motor portable para dos perfiles fiscales iniciales: monotributista (C, ya operativo en NextWork) y responsable inscripto (A/B, pendiente). No compartir instalaciones, datos o credenciales, ni modificar la producción V22.

- Determinar clase por condición fiscal del emisor y receptor, y por autorizaciones efectivas de ARCA: en operaciones internas ordinarias, responsable inscripto a responsable inscripto o monotributista: A (con variantes autorizadas si corresponden); a consumidor final o exento: B. Incorporar leyenda obligatoria cuando corresponda a receptor monotributista. Bloquear combinaciones no implementadas y validar otros regímenes (FCE MiPyME, exportación, etc.) antes de habilitarlos.
- Catálogo de conceptos con tratamiento fiscal y alícuota predeterminada configurable. Permitir ajuste autorizado por línea cuando corresponda, distinguir gravado, exento y no gravado; no asumir que 0% significa exento. Consultar catálogo ARCA y validar las alícuotas aplicables a las actividades de Arcuva con su contador.
- Entrada por precio neto más IVA o precio final con IVA incluido, explícitamente identificada. Usar aritmética decimal/centavos, criterios de redondeo documentados y agrupación por alícuota con conciliación de total. No calcular impuestos con etiquetas visuales ni números de punto flotante sin control.
- Modelar subtotal neto gravado, conceptos no gravados, exentos, IVA por alícuota, otros tributos y percepciones cuando procedan, descuentos, total y moneda. No duplicar impuestos ya incluidos. El servidor recalcula y valida los datos antes de solicitar CAE; preservar importes autorizados sin recalcularlos desde valores actuales.
- Adaptar payload WSFEv1: ImpNeto, ImpTotConc, ImpOpEx, ImpIVA, ImpTrib, ImpTotal, detalle Iva/AlicIva y Tributos cuando correspondan; consultar tipos de comprobante, IVA y demás catálogos vigentes. Diferenciar numeración, idempotencia y recuperación por tipo y punto de venta.
- PDF A con IVA discriminado; PDF B con precio final y bloque de transparencia fiscal, cuando corresponda, incluyendo IVA contenido y otros impuestos nacionales indirectos conforme RG 5614/2024. El IVA contenido no se suma nuevamente al total.
- Historial con filtros por clase, fecha y cliente, resumen de ventas e IVA por alícuota y exportación para contabilidad. Notas de crédito y débito vinculadas al comprobante de origen: implementar y homologar antes de habilitar.
- Tratamiento de percepciones provinciales/nacionales, condición del emisor, regímenes especiales y actividad económica: confirmar con el profesional contable de Arcuva antes de homologar el caso real. No confundir inscripción IIBB con obligación automática de cobrar percepciones.

Referencias oficiales consultadas el 02/01/2027:
- ARCA, régimen general y clases: https://arca.gob.ar/facturacion/regimen-general/comprobantes.asp
- RG 5614/2024, transparencia fiscal: https://biblioteca.arca.gob.ar/search/query/norma.aspx?p=t%3ARAG%7Cn%3A5614%7Co%3A9%7Ca%3A2024%7Cf%3A12%2F12%2F2024
- ARCA, especificaciones WSFEv1: https://arca.gob.ar/ws/WSFEV1/documentos/manual-desarrollador-COMPG-v3-4-2.pdf

Estado: requisitos de diseño; no implementado ni probado en homologación.


## Selección automática del formulario según perfil fiscal — V23

El usuario confirmó que cada sistema tendrá un solo emisor propio y que al cargar su perfil el módulo debe elegir el formulario correspondiente automáticamente. No inferir condición fiscal únicamente a partir del CUIT: el dato fiscal validado proviene del servidor de esa instalación.

Implementación inicial: `facturacion-portable/perfil-fiscal.mjs`. Funciones puras reutilizables para determinar modo de UI (C sin IVA separado; A/B con IVA), sugerir clase según receptor en operaciones internas ordinarias, identificar leyendas y modo de resumen impositivo, y bloquear combinaciones desconocidas. El perfil exento se reconoce como modalidad C; su emisión todavía no está implementada. El resultado es una sugerencia de presentación, jamás una autorización de emisión. Una lista genérica de tipos WSFE no demuestra habilitación fiscal del emisor. Si el perfil cambia, invalidar el borrador y la confirmación anterior antes de recalcular; jamás modificar comprobantes ya autorizados.

Pruebas ejecutadas: `node --test facturacion-portable/perfil-fiscal.test.mjs`, 15 casos aprobados. Incluyen condiciones fiscales, emisor o receptor desconocido, regímenes especiales, leyenda de monotributo y rechazo de tipos no confirmados. Pendiente integración con formulario, motor fiscal de importes, configuración autorizada en backend, PDF A/B y homologación. No se publicaron cambios en V22 ni se emitieron comprobantes.

Referencia oficial: https://arca.gob.ar/facturacion/regimen-general/


## Motor de cálculo fiscal portable — V23

Implementación de referencia: `facturacion-portable/calculo-fiscal.mjs`, con tests en el mismo directorio. Es una función pura de borrador para facturas internas ordinarias A/B/C. No emite ni determina aplicabilidad fiscal, no se conecta a ARCA y no implica autorización de ningún tipo.

- Aritmética con enteros BigInt: importes en centavos, cantidad en milésimas y alícuotas/descuentos en puntos básicos (21% = 2100). Modo de precio explícito por comprobante: neto o IVA incluido.
- Redondeo half-up definido para el subtotal de cada línea y su descuento. Agrupación por alícuota, distribución de centavos por mayores restos, desempate por orden de línea; conciliación de totales y verificación de límites.
- Los tipos de IVA se reciben del catálogo fiscal previamente validado para la instalación. Distinguir gravado a 0%, exento, no gravado y factura C sin IVA discriminado. En C el subtotal se asigna a ImpNeto.
- Resumen: neto, no gravado, exento, IVA por alícuota y total IVA, otros tributos externos y total. Si se ingresa un precio con IVA incluido, conservar exactamente el total introducido descontado y no duplicar IVA. Si una diferencia de redondeo o IVA cero con alícuota positiva requiere revisión, se devuelve advertencia; el servidor debe tratarla explícitamente antes de autorizar.
- Otros tributos: solo se reciben importes externos como borrador provisional; no se determina ni calcula automáticamente una percepción. Pendiente validar su aplicabilidad, base, códigos y estructura WSFE. Comprobantes C con otros tributos quedan fuera del alcance inicial.
- Pruebas Node: 14 casos aprobados, incluido un caso de pruebas de conciliación de 600 combinaciones de importes. No constituye prueba de aceptación de ARCA ni homologación.
- Siguiente: integrar motor y selector con UI de prueba, perfil del servidor y validación del payload antes de pedir CAE. No conectar producción ni alterar V22.

Referencia técnica: https://www.arca.gob.ar/fe/ayuda/documentos/wsfev1-RG-4291.pdf
