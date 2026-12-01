# Plan de trabajo — Aplicación para gestionar coberturas de turnos

## Objetivo

Crear una aplicación web para instituciones que necesitan cubrir clases o turnos cuando una persona falta. El primer caso de uso son gimnasios y clubes con profesores; el diseño debe permitir extender el producto a otros equipos con horarios y requisitos de habilitación.

El flujo combinará WhatsApp para iniciar ausencias y recibir respuestas, y una web para que el encargado configure la institución, consulte las búsquedas y ajuste asignaciones.

## Posicionamiento informado por el mercado

El relevamiento encontró productos que ya cubren planificación de horarios, turnos abiertos, sustituciones de clases y comunicación por WhatsApp. Por eso, el producto no debería competir solo como otro planificador de horarios ni basar su diferencia únicamente en WhatsApp.

La propuesta inicial será **gestionar la cobertura de punta a punta**: desde el aviso de ausencia hasta la confirmación de cada clase cubierta, reuniendo las respuestas de varios profesores antes de asignar. El flujo de MVP no será “el primero que responde se queda con el turno”: el sistema esperará las respuestas hasta que todos los invitados respondan o venza el plazo y luego asignará con reglas explícitas.

Las diferencias que se buscarán validar son:

- **Cobertura por lotes:** el aviso de ausencia genera búsquedas para todas las clases del profesor en el rango; cada candidato puede seleccionar una o varias clases y las respuestas se evalúan en conjunto.
- **Asignación transparente y equilibrada:** respetar habilitaciones y conflictos, explicar por qué quedó cada asignación y evaluar un reparto equilibrado de horas, en vez de adjudicar siempre por orden de llegada.
- **Ruta urgente:** identificar el tiempo hasta la primera clase afectada, alertar al encargado y pausar la convocatoria normal si ya no hay tiempo suficiente para esperar.
- **Ajuste operativo:** dar al encargado un tablero para corregir asignaciones y dejar registro y avisos para las personas afectadas.
- **Inicio simple para gimnasios y clubes:** priorizar clases recurrentes, disciplinas y sedes en el primer producto; mantener un modelo que permita sumar otros rubros una vez validado el caso inicial.

La agenda, disponibilidad, filtros por habilitación y notificaciones por WhatsApp ya aparecen en ofertas del mercado. Se tratarán como capacidades necesarias para competir, no como diferenciadores únicos. El relevamiento detallado está en [Estudio de mercado — Gestión de coberturas de turnos](https://chatgpt.com/library?file_id=libfile_9c425ca1b0ec81918cfb0c51bd5028a1&account_id=0308ebad-a2c7-4eb9-a208-157e4364165d).

## Alcance acordado para el MVP

- Un profesor puede informar una ausencia por WhatsApp indicando un rango de fechas. El sistema identifica al remitente y busca todas sus clases programadas dentro del rango, inclusive.
- El encargado también puede registrar una ausencia desde la web.
- Cada clase afectada se ofrece para cobertura como un turno independiente.
- El sistema contacta a los profesores habilitados que se ofrecieron para cubrir. Cada persona puede seleccionar una o varias clases.
- La búsqueda cierra cuando todos los invitados respondieron o vence el plazo configurado por la institución. El valor inicial será 60 minutos.
- Al cierre, el sistema asigna los turnos automáticamente con reglas explícitas. El encargado puede modificar las asignaciones desde la web.
- El encargado recibe un reporte con la ausencia, las coberturas asignadas y los turnos que quedaron sin cubrir.
- Al finalizar el proceso, cada profesor asignado recibe la confirmación de sus turnos. Si el encargado modifica una asignación, se notifica a las personas afectadas.
- Si el aviso llega demasiado cerca del primer turno afectado, el sistema marca el caso como urgente, alerta inmediatamente al encargado y pausa la convocatoria automática normal para que pueda resolverlo con rapidez. El encargado puede iniciar manualmente la búsqueda desde la web si lo considera útil.
- Si las fechas o la identidad del remitente no se pueden determinar con claridad, el sistema pide aclaración antes de iniciar una búsqueda.
- No se comparte el motivo médico de la ausencia con los demás profesores.

## Plan por etapas

### 1. Discovery de producto

**Objetivo:** cerrar los flujos y reglas de negocio antes de elegir arquitectura.

**Actividades**

- Mapear actores y permisos: encargado, profesor y administrador de la institución.
- Describir los flujos de ausencia por WhatsApp y por web, respuestas, cierre, asignación automática y cambios manuales.
- Relevar cómo se representan horarios recurrentes, clases puntuales, sedes, actividades y habilitaciones.
- Contrastar el flujo propuesto con las alternativas de gimnasios y de gestión general identificadas en el estudio de mercado; separar funciones mínimas de diferenciadores reales.
- Validar la necesidad con entre 5 y 10 gimnasios o clubes de Uruguay: frecuencia de ausencias, tiempo actual para cubrir, herramientas usadas, disposición a delegar la asignación automática y voluntad de pago.
- Solicitar demostraciones de alternativas locales y verticales para validar qué funciones ya cubren y dónde sigue habiendo trabajo manual.
- Definir casos urgentes, mensajes ambiguos, ausencia sin clases, falta de candidatos, no respuesta, duplicados, cancelaciones y fallas de entrega.
- Investigar opciones actuales de integración oficial con WhatsApp, costos, requisitos de plantillas, recepción de eventos y ventanas de mensajería.
- Acordar qué información personal se necesita y quién puede verla.

**Entregables**

- Flujos de usuario y mapa de estados.
- Requisitos funcionales y no funcionales del MVP.
- Hipótesis de diferenciación contrastadas con encargados de instituciones piloto.
- Reglas confirmadas, supuestos y decisiones pendientes.
- Criterios de aceptación para los escenarios principales.

**Punto de revisión:** aprobar el alcance del MVP y las reglas de urgencia y asignación.

### 2. Technical Design

**Objetivo:** definir una solución mínima, confiable y ampliable a varias instituciones.

**Actividades**

- Comparar el proveedor de WhatsApp y las alternativas técnicas encontradas en Discovery.
- Diseñar el modelo de datos para instituciones, usuarios, horarios, habilitaciones, disponibilidad de cobertura, ausencias, turnos afectados, invitaciones, respuestas, asignaciones y notificaciones.
- Definir aislamiento entre instituciones, autenticación web y asociación segura del número de WhatsApp con una cuenta.
- Diseñar el procesamiento asíncrono: recepción de webhooks, vencimiento del plazo, reintentos, idempotencia y registro de fallas.
- Especificar la asignación automática, incluyendo conflictos entre profesores que eligen el mismo turno y prevención de solapamientos.
- Definir y documentar un criterio de asignación equilibrado, auditable y entendible para el encargado; establecer cómo se resuelven empates.
- Diseñar estados, auditoría de cambios y mensajes de cada etapa.
- Elegir stack, infraestructura, estrategia de despliegue, monitoreo y costos estimados.

**Entregables**

- Diagrama de componentes y secuencia de los flujos principales.
- Modelo de datos y contratos de API/webhooks.
- Decisión documentada de tecnología e integración.
- Estrategia de pruebas, QA manual y rollback.

**Punto de revisión:** aprobar el diseño antes de implementar.

### 3. Implementación incremental

Cada incremento debe entregar un flujo usable y mantener el alcance aprobado.

1. **Base de la plataforma:** instituciones, autenticación, roles, profesores y configuración inicial.
2. **Agenda y elegibilidad:** horarios, clases, habilitaciones y quién acepta recibir solicitudes de cobertura.
3. **Web del encargado:** administración de datos, calendario/turnos, registro de ausencias y vista del estado de coberturas.
4. **Motor de cobertura:** crear una búsqueda por cada turno afectado, seleccionar candidatos, recibir respuestas múltiples, controlar el plazo y cerrar búsquedas.
5. **Asignación automática:** aplicar reglas determinísticas y equilibradas, esperar la ventana de respuestas (sin prioridad por orden de llegada), detectar conflictos y producir el resultado cubierto/sin cubrir con una explicación por turno.
6. **WhatsApp:** vincular números, recibir ausencias, solicitar coberturas, interpretar respuestas estructuradas y enviar confirmaciones y avisos.
7. **Edición y auditoría:** permitir cambios del encargado, guardar quién/cuándo/qué cambió y notificar a los profesores afectados.
8. **Urgencias y fallas:** alerta inmediata al encargado, reintentos controlados y visibilidad de mensajes no entregados.

La IA no será necesaria para asignar turnos. En el MVP se priorizarán respuestas estructuradas y reglas verificables. La interpretación de texto libre con IA puede evaluarse después, con confirmación cuando el mensaje sea ambiguo.

La prioridad de producto será completar el flujo de cobertura de gimnasios y clubes antes de agregar nómina, asistencia, liquidación de horas u otras funciones de un sistema general de RR. HH. La importación de horarios desde CSV/Excel y el alta rápida del equipo se evaluarán con la institución piloto para reducir el costo de puesta en marcha.

### 4. Automated Verification

**Objetivo:** verificar reglas y contratos de forma repetible.

- Pruebas unitarias para fechas, elegibilidad, solapamientos, urgencia y asignación.
- Pruebas de integración para el ciclo de ausencia, respuestas, vencimiento, cierre y notificaciones.
- Pruebas de autorización y aislamiento entre instituciones.
- Pruebas de idempotencia para mensajes o webhooks duplicados y de reintentos ante fallas.
- Validación de tipos, lint, build y pruebas enfocadas según el stack elegido.

### 5. Manual QA y piloto

**Objetivo:** comprobar la experiencia real con una institución piloto antes de ampliar el uso.

- Probar un caso normal con varios turnos y respuestas en distintos momentos.
- Probar vencimiento sin respuesta, cobertura parcial y ausencia urgente.
- Probar que dos candidatos no queden confirmados para el mismo turno.
- Probar edición del encargado y notificación a quien deja y a quien toma el turno.
- Probar mensajes ambiguos, número no registrado, duplicados y entrega fallida.
- Ejecutar un piloto con datos controlados, revisar incidencias y ajustar mensajes/reglas.

### 6. Review y entrega

- Revisar el cambio completo contra el alcance y el diseño aprobado.
- Documentar configuración por institución, operación, recuperación de fallas y soporte.
- Revisar métricas básicas: búsquedas iniciadas, tiempo de cobertura, porcentaje cubierto, urgencias y fallos de notificación.
- Preparar la salida a producción y el plan de rollback.

## Decisiones pendientes para Discovery

1. ¿Cuánto tiempo antes del primer turno convierte una ausencia en urgente? Debe configurarse por institución.
2. ¿Qué criterio desempata cuando varios profesores eligen el mismo turno? Propuesta a evaluar: priorizar a quien acumuló menos coberturas recientemente y alternar empates.
3. ¿Se avisa también a quienes ofrecieron disponibilidad pero no recibieron ningún turno?
4. ¿Qué recordatorios se envían antes del cierre de la búsqueda?
5. ¿Cómo puede corregirse una ausencia ya enviada y qué ocurre si un profesor cancela una cobertura confirmada?
6. ¿Qué horarios, sedes y tipos de habilitación necesita soportar la primera institución piloto?

## Forma de trabajo con Engineering Workflow

Cada feature o corrección recorrerá las etapas aplicables de Engineering Workflow: Discovery, Technical Design, Implementation, Automated Verification, Manual QA y Review/Delivery. En cada etapa se documentará la evidencia, el alcance, los riesgos y el siguiente paso. El trabajo se hará en incrementos pequeños; no se mezclará una etapa de diseño con cambios de implementación sin revisar primero el diseño.

## Criterio de éxito del MVP

Una institución piloto puede configurar profesores, horarios y habilitaciones; registrar o informar una ausencia; obtener respuestas por WhatsApp para una o varias clases; cerrar la búsqueda al recibir todas las respuestas o vencer el plazo configurado; asignar turnos sin duplicados ni conflictos con una regla equilibrada y explicable; activar la ruta urgente cuando corresponda; consultar el reporte; y corregir una asignación desde la web con notificación a las personas afectadas.
