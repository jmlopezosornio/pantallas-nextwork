# Salidas estimadas NovaStar Taurus
Funcionalidad separada de los registros efectivos. No modifica la tabla reproducciones ni la publicación de contenidos.
## Instalación por etapas
1. Revisar y aplicar la migración SQL en Pantallas. Es aditiva: tabla independiente, RLS por pantalla/empresa, escritura del servicio únicamente y RPC SECURITY INVOKER.
2. Publicar los cambios web y verificar los Dashboard e informes de NextWork y Arcuva. En modo General no hay conteos; en Entre fechas, los Taurus tienen una columna adicional también al exportar/imprimir.
3. Actualizar el worker SMA Automático V1 mediante el paquete separado. No reinstalar la tarea. Se inicia el historial con la próxima publicación aceptada por VNNOX. No forzar la reproducción ni modificar licencias.
4. Confirmar registros de una publicación real, revisar fecha, duración y composición; comparar con el MP4 de ese parador y probar un informe, PDF y vista de ambos perfiles.
## Criterio
Por publicación aceptada, se conserva duración, composición de campañas con IDs y apariciones reales, hash, vigencia y pantalla/empresa. Un video vacío cierra el anterior. Las vueltas completas se asignan por su finalización: floor(hasta/duración)-floor(desde/duración), respecto al inicio de cada publicación, sin sumar el tiempo futuro ni el posterior a otra versión/vencimiento. El 150% genera seis apariciones por ciclo frente a cuatro del 100% cuando así lo renderiza SMA. No usar el porcentaje actual para estimar una tanda anterior.
No se conocen cortes de energía, demoras de descarga ni reemplazos manuales; no es reproducción certificada. No hay datos retroactivos anteriores al worker instrumentado. Los informes conservan el modelo de permisos y filtros actuales, incluidas las asignaciones vigentes de pantallas; un historial de campañas desvinculadas puede no aparecer en un informe actual. El Dashboard usa el día argentino; los informes, las fechas ingresadas. Sin historial no es cero.
## Verificación
- node tests/taurus-estimaciones.test.cjs
- tests/taurus-estimaciones-fixture.sql: consulta de solo lectura con casos sintéticos; esperado 40 y 60 respectivamente, diez ciclos antes de tanda vacía.
- El worker incluye pruebas de composición y reintento. Validar además RLS entre empresas, PDF y dispositivo piloto antes de liberar a producción.
