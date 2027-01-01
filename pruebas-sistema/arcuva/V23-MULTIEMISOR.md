# NextWork — V23 Multiemisor (base de desarrollo)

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
- El código fuente de las funciones desplegadas no quedó localizado bajo `supabase/functions/<nombre>/index.ts` en esta rama. Debe inventariarse y versionarse de forma segura antes de refactorizar: esta rama conserva el frontend, no constituye un respaldo verificado de todo el backend.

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
- En un despliegue independiente, conservar el mismo contrato y separar proyecto/base/credenciales según corresponda. En un despliegue compartido, la separación de datos y permisos es obligatoria.

## Etapas

1. **Base V23**: preservar V22 y documentar el inventario (esta etapa).
2. **V23**: recuperar el código backend y esquemas, diseñar un perfil configurable, ejecutar pruebas de regresión del flujo V22 sin emitir, y validar con datos ficticios.
3. **V24**: administración de emisores y membresías, separación de datos, pruebas de aislamiento y homologación para un segundo emisor autorizado.
4. **V25**: evaluar e implementar nuevos comprobantes con reglas fiscales y homologación por tipo.

## Criterios para liberar

- V22 sin cambios y regresión de facturación actual aprobada.
- Dos perfiles ficticios separados; ningún usuario de uno puede leer ni modificar datos del otro sin autorización.
- El cliente no puede seleccionar arbitrariamente credenciales ni autorizar emisión; el backend bloquea emisión no habilitada.
- Historial, numeración, QR y CAE coherentes con el emisor correcto.
- PDF y catálogo se mantienen y el logo se elige por perfil.
- No registrar contraseñas, certificados privados ni datos reales en fixtures. No realizar una emisión de producción como prueba técnica.
