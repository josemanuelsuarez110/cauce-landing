# CAUCE — procedimiento operativo de privacidad

Estado: borrador operativo. Requiere revisión legal local antes de declararse procedimiento definitivo.

## 1. Recepción y registro
- Las solicitudes se presentan desde el centro autenticado de privacidad.
- La identidad de la cuenta se valida mediante Supabase Auth; no se aceptan solicitudes administrativas anónimas desde el formulario.
- El sistema conserva tipo, correo asociado, detalles voluntarios, estado y marcas de tiempo.
- No solicitar contraseñas, números completos de tarjetas ni información financiera sensible en los detalles.

## 2. Revisión y respuesta
- El administrador autorizado revisa la bandeja en `/dashboard/privacidad`.
- Estados permitidos: recibida, en revisión, respondida y cerrada. Tipos: acceso, rectificación, oposición, eliminación y baja de comunicaciones.
- El panel registra quién actualizó el estado y cuándo.
- Las solicitudes de acceso se tramitan dentro del plazo máximo de cinco (5) días hábiles indicado en el artículo 12 de la Ley 172-13 para entidades que manejan bancos de datos. Las demás solicitudes se atienden dentro de los plazos legales aplicables. El objetivo operativo interno de 15 días laborables nunca amplía un plazo legal más breve; requiere validación legal local.
- La respuesta sustantiva se comunica por el canal de contacto verificado y debe quedar documentada en el expediente operativo apropiado; el panel actual no almacena el contenido de la respuesta.

## 3. Acceso, rectificación y eliminación
- Confirmar identidad y alcance antes de revelar o modificar datos.
- Identificar los sistemas y proveedores que contienen los datos pertinentes.
- Antes de borrar, comprobar obligaciones legales, contables, fiscales, prevención de fraude, litigios, bloqueos y derechos de otros usuarios del espacio de trabajo.
- Aplicar minimización: eliminar o anonimizar lo que proceda sin alterar registros que deban conservarse ni datos pertenecientes a terceros.
- Registrar la decisión, fundamento, fecha y alcance de la ejecución en un registro administrativo controlado.
- La solicitud no dispara eliminación automática.

## 4. Cuentas inactivas
- El umbral de 24 meses es un criterio propuesto para iniciar una revisión, no una autorización automática para borrar.
- Antes de automatizar cualquier purga, aprobar una matriz de retención por categoría de datos y validar su fundamento legal en República Dominicana.
- No ejecutar purgas masivas ni eliminar datos contables por el solo transcurso de 24 meses.

## 5. Baja de comunicaciones
- CAUCE no realiza actualmente campañas promocionales.
- Si se habilitan comunicaciones promocionales en el futuro, deberá existir un registro separado de preferencias y una baja efectiva antes de enviar campañas.
- El tipo de solicitud de baja que aparece en el centro es, por ahora, un registro para revisión; no existe una lista de suscripción ni un sistema de campañas que pueda darse de baja automáticamente.

## 6. Revisión y seguridad
- Revisar periódicamente las solicitudes abiertas y las cuentas inactivas.
- Limitar el acceso al panel a los administradores registrados en `privacy_admins`.
- No compartir claves de servicio en el navegador, repositorio, tickets ni conversaciones.
- Revisar permisos RLS y conservar evidencia de cambios administrativos.
- Completar el inventario de cookies desde un navegador real y revisar los proveedores/transferencias con asesoría legal antes de aprobar las políticas públicas.

## Pendientes para aprobación
- Validación legal de plazos y bases de conservación bajo el marco dominicano aplicable.
- Confirmar el tratamiento de transferencias internacionales y encargados (Supabase, Vercel y otros que se incorporen).
- Definir canal de respuesta, evidencia de cierre y calendario de revisión.
- Confirmar el inventario de cookies y tecnologías de almacenamiento en producción.
