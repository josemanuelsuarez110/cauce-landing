# Operación de privacidad de CAUCE

## Variables de entorno requeridas

- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`: clave pública de Cloudflare Turnstile.
- `TURNSTILE_SECRET_KEY`: clave secreta correspondiente, solo en el servidor.
- `SITE_URL`: URL HTTPS canónica del sitio; se utiliza para validar el origen y el hostname de Turnstile.
- `SUPABASE_SECRET_KEY`: clave privilegiada solo en el servidor para insertar solicitudes.

La ruta `POST /api/privacy-requests` falla de forma cerrada si Turnstile no está configurado o no valida el token.

## Migración

Aplicar `supabase/migrations/20261207170000_create_privacy_requests.sql` en el proyecto Supabase correspondiente antes de habilitar el formulario.

La tabla no tiene políticas para `anon` ni `authenticated`; el formulario escribe mediante una ruta de servidor protegida por Turnstile y la clave privilegiada. No se concede acceso directo desde el navegador.

## Procedimiento humano

1. Revisar la solicitud en `public.privacy_requests` desde un entorno administrativo autorizado.
2. Verificar identidad mediante un canal independiente antes de revelar, rectificar o eliminar información.
3. Evaluar obligaciones de conservación, derechos de terceros y alcance de la solicitud.
4. Ejecutar la acción aprobada; registrar estado, fechas y una nota sin copiar datos sensibles.
5. Responder al solicitante por un canal verificado y actualizar el estado.

La aplicación solo registra la solicitud. No elimina cuentas, datos contables ni información de Supabase Auth automáticamente.

## Datos legales que deben completarse antes de operar comercialmente

- Nombre legal del responsable del tratamiento y domicilio.
- Canal institucional de privacidad y soporte.
- Plazos de conservación por categoría de datos y por proveedor.
- Región efectiva de los proyectos Supabase y Vercel, y revisión de transferencias internacionales.
- Inventario real de cookies en producción, incluidas las tecnologías de Turnstile.

No declarar certificaciones, plazos o ubicaciones que no hayan sido comprobados.
