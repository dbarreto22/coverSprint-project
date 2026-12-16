# Cobertura de clases

Aplicación de cobertura de clases para gimnasios y clubes, en etapa inicial de implementación.

## Desarrollo

Consulta el [estado del proyecto](Docs/project-status.md), los [estándares de desarrollo](Docs/development-standards.md), los [criterios de cierre](Docs/definition-of-done.md) y el [registro de deuda técnica](Docs/technical-debt.md). El [diseño técnico](Docs/diseno-tecnico-cobertura-turnos.md) define las reglas del producto.

## Servicios y configuración

Para ejecutar escenarios manuales aislados con datos sintéticos, usa la [guía de Manual QA local](Docs/manual-qa-local.md). No uses esas credenciales ni esos comandos contra un proyecto hospedado.

La aplicación usa Next.js/TypeScript, Supabase Auth y PostgreSQL, e Inngest para cierres durables y reconciliación de deadlines. Para iniciar en local:

1. Crear un proyecto Supabase y configurar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` usando `.env.example` como guía.
2. Para un entorno nuevo y autorizado, aplicar la cadena de migraciones en orden. Antes de iniciar o migrar un entorno existente, verificar su identidad, las versiones aplicadas y la [activación coordinada](Docs/manual-qa-local.md#dev-001-verification-and-activation).
3. Crear al menos una institución, configurar su `urgent_threshold_minutes`, crear usuarios/membresías con rol `manager`, instructores, actividades, habilitaciones y ocurrencias desde un proceso administrativo seguro. El umbral queda sin configurar intencionalmente porque su valor es una decisión operativa por institución. No hay auto-registro público de instituciones.
4. Configurar `INNGEST_EVENT_KEY` e `INNGEST_SIGNING_KEY`, registrar `/api/inngest` en el proyecto de Inngest y apuntarlo al host local durante desarrollo.
5. Instalar dependencias con el gestor del proyecto y arrancar `npm run dev`.

Los secretos de Supabase e Inngest y las credenciales de WhatsApp son solo de servidor. No copiar `SUPABASE_SECRET_KEY` al cliente. El uso real de WhatsApp requiere completar alta de cuenta, número, opt-in, plantillas y pruebas de Flow; la plataforma no debe considerarse habilitada hasta pasar la puerta del piloto indicada en el Diseño Técnico.

La ventana de outreach manual urgente usa `institutions.response_window_minutes` (default 60 minutos) desde el inicio de la ronda.
