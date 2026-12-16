# Diseño técnico — Aplicación de cobertura de clases

**Etapa:** Technical Design  
**Fecha de revisión:** 25 de noviembre de 2026  
**Estado:** propuesta revisada; pendiente de aprobación antes de Implementation  
**Alcance:** gimnasios y clubes de Uruguay; evolución futura a otras instituciones con equipos y horarios.

Este documento especifica una arquitectura para el MVP. Las reglas de producto marcadas como aprobadas son requisitos de diseño. Las recomendaciones tecnológicas son una propuesta concreta, sujeta a validación operativa y comercial antes del piloto. No se implementaron cambios de aplicación.

## 1. Decisiones de producto aprobadas

- Una ausencia origina una campaña agrupada que puede incluir varias ocurrencias de clase afectadas.
- Cada instructor recibe una invitación agrupada y puede ofrecer cubrir una o varias clases. El encargado ve por clase quién puede cubrir, quién declinó y quién no respondió.
- El plazo de respuesta es configurable por institución; el valor inicial es 60 minutos. Cada ronda cierra cuando todos sus invitados respondieron para todas las ocurrencias de esa ronda o vence su deadline, lo que suceda primero. El estado agregado de campaña puede seguir requiriendo acción sobre otras ocurrencias.
- Una respuesta cuenta como oportuna solo si el backend la recibe antes del deadline. Se almacena también el timestamp del evento del proveedor para diagnóstico. Una respuesta tardía no reabre la campaña ni cambia una asignación existente en forma silenciosa; se alerta al encargado si pudiera ser relevante.
- La asignación maximiza primero el número total de ocurrencias cubiertas, respetando habilitaciones, elecciones, conflictos de agenda y una persona como máximo por ocurrencia. Entre soluciones factibles que cubren el mismo máximo, se prefiere la respuesta válida más temprana. No se agrega fairness ni balanceo de carga al MVP.
- La urgencia se evalúa por ocurrencia. Se pausa la convocatoria automática únicamente para ocurrencias urgentes y se alerta al encargado; las no urgentes de la misma campaña siguen el flujo normal. El encargado puede iniciar outreach manual para las urgentes.
- El instructor puede declinar una ocurrencia o declinar todas las ocurrencias pendientes de la campaña. Si cambia su selección mientras la campaña sigue abierta, se usa su respuesta válida más reciente y se conserva el historial; tras el cierre no se aceptan ediciones.
- El encargado puede informar una ausencia desde la web y modificar asignaciones. Los cambios se auditan y se notifica a las personas afectadas. Los asignados reciben confirmación final.
- La ausencia por WhatsApp requiere identidad y fechas claras; si no lo son, el sistema pide aclaración. El motivo médico no se comparte con candidatos.

## 2. Arquitectura recomendada para el MVP

### Stack elegido

- **Lenguaje y aplicación:** TypeScript; Next.js para la interfaz web y rutas HTTP acotadas. Mantener lógica de dominio en módulos independientes de UI, proveedor de autenticación y canal WhatsApp. No duplicar reglas en componentes de cliente.
- **Límite backend:** módulos de dominio para instituciones/permisos, agenda, ausencias, campañas, respuestas, asignación y notificaciones. Rutas de Next.js reciben comandos/consultas y delegan en esos módulos. Webhooks verifican y persisten eventos con rapidez; el procesamiento de negocio ocurre de forma asíncrona. Si el volumen o equipo lo justifica, el mismo dominio puede extraerse luego a un servicio API TypeScript separado.
- **Persistencia:** PostgreSQL administrado en Supabase, con migraciones versionadas y transacciones para respuestas, deadline y asignación. PostgreSQL es apropiado para relaciones entre campañas, clases, elegibilidad, historia y auditoría.
- **Aislamiento multi-tenant:** `institution_id` en cada entidad institucional, claves foráneas compuestas que incluyan tenant donde corresponda, autorización explícita en servidor y políticas RLS en tablas accesibles desde el cliente. El backend nunca confía en el tenant enviado por el browser: deriva instituciones autorizadas de la sesión. El servicio privilegiado de backend debe tener permisos acotados y probarse para evitar omisiones de filtro/RLS.
- **Autenticación de encargados:** Supabase Auth con invitación por email y recuperación de cuenta. Autorización propia por membresía institucional y rol (encargado); verificar acceso en cada operación del servidor. El proveedor Auth autentica identidad, pero no sustituye autorización por tenant.
- **Cola y scheduler durables:** Inngest para tareas con persistencia, reintentos y programación de vencimientos; evento/función idempotente para envíos, reconciliación de entregas y cierre. El deadline se programa al crear la campaña y también se reconcilia periódicamente para recuperar trabajos perdidos. Usar claves idempotentes por invitación/mensaje y por cierre de campaña. No depender de un timer en memoria o de una función web efímera.
- **WhatsApp:** integración directa con Meta Cloud API mediante un adaptador propio. Mantener interfaces de envío y eventos desacopladas del negocio.
- **Hosting piloto:** Next.js en Vercel; PostgreSQL/Auth en Supabase; jobs durables en Inngest; secretos en sus gestores, con entornos separados para desarrollo y piloto. Esto minimiza trabajo de infraestructura para un equipo TypeScript pequeño. Antes de cargar datos reales, validar región de datos disponible, backups, retención, términos, SLA, costos y latencia. Si residencia/región o control operacional no resultan adecuados, reevaluar un hosting consolidado en región aprobada.
- **Observabilidad:** Sentry para errores y trazas; logs estructurados y métricas de campañas, retraso de jobs, webhooks no procesados, tasa de entrega, fallas y urgencias abiertas. No registrar motivos médicos, tokens, teléfonos completos ni cuerpos de mensajes salvo necesidad operativa documentada.

### Por qué esta recomendación

Es una ruta práctica para un piloto: evita administrar servidores/colas propios, usa TypeScript de punta a punta y conserva la consistencia relacional que requiere la asignación por campaña. La contraparte es dependencia de varios servicios gestionados. Se deben mantener SQL/migraciones, adaptador de mensajería y lógica de dominio portables para reducir el costo de cambiar de proveedor.

No se recomiendan microservicios ni Kubernetes en el MVP: no hay evidencia de carga que compense su complejidad operativa.

## 3. Alternativas de WhatsApp y elección

### Meta Cloud API directa — recomendada para el piloto

**Ventajas:** integración directa con el canal oficial, menor intermediación, acceso directo a capacidades y webhooks de Meta, y menos riesgo de sobrecosto de un BSP. Meta presenta Cloud API como la API para enviar y recibir mensajes desde el número empresarial. [WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)

**Costes y riesgos:** el equipo debe operar onboarding, permisos, número/WABA, plantillas, calidad, suscripciones de webhook y soporte de primera línea. Hay que confirmar requisitos de verificación y costos vigentes para Uruguay; no se fija aquí una cifra. Las plantillas requieren creación/aprobación según los flujos usados. El número propio de cada institución puede requerir más asistencia de alta.

### BSP/proveedor

**Ventajas:** puede simplificar onboarding, soporte, administración de múltiples clientes y paneles. Puede ser preferible si el proveedor ofrece un flujo de alta que reduzca fricción para las instituciones piloto.

**Costes y riesgos:** cargos adicionales, dependencia y límites de abstracción; datos y eventos pasan por un tercero. Deben verificarse acceso a identificadores/eventos originales, retries, portabilidad del número, baja y retención de datos.

**Recomendación:** comenzar el piloto con Cloud API directa si se consigue habilitar una cuenta y un número en plazo razonable. Mantener BSP como alternativa documentada si Meta onboarding resulta el principal bloqueo. Antes de confirmar, comparar cotización total de ambos, portabilidad, operación de número por tenant, soporte en Uruguay, Flows, webhooks y tratamiento de datos. El proveedor queda intercambiable en la capa de canal.

### Tenancy del número: opción operativa por validar

- **Número empresarial de cada institución:** identifica directamente al gimnasio y facilita la expectativa de consentimiento; exige onboarding y soporte por institución, configuración de plantillas y gestión de credenciales/números en escala.
- **Número compartido de la plataforma:** simplifica configuración y administración central, pero el instructor ve al operador de la plataforma; exige mapeo robusto de tenant, gestión separada de consentimiento y bajas por institución, y concentra reputación/calidad del canal.

No es una decisión cerrada. En cualquiera de las opciones, el evento se mapea usando el número empresarial receptor (phone number ID/WABA asociado) y el número WA del remitente ya vinculado; nunca por nombre solamente. Un mismo teléfono asociado de forma ambigua a más de una institución debe rechazarse y escalarse para aclaración.

El consentimiento debe identificar al negocio emisor y la categoría de mensajes operativos que recibirá el instructor; registrar fecha, método y alcance; respetar bajas. La política oficial establece que la empresa debe tener el número y permiso de opt-in para enviar mensajes, además de respetar bajas. [Política de mensajes de WhatsApp Business](https://business.whatsapp.com/policy/preview?lang=es_LA)

## 4. Modelo de datos

Todas las filas con datos institucionales incluyen `institution_id`. Las claves y relaciones entre entidades deben impedir referencias cruzadas entre instituciones.

| Entidad | Responsabilidad/campos importantes |
|---|---|
| `Institution` | zona horaria, duración configurable de ventana (default 60 min), umbral de urgencia, configuración y estado de WhatsApp. |
| `InstitutionMembership` / `User` | identidad de Auth y roles institucionales; permisos de encargado. |
| `InstructorProfile` | perfil, teléfono normalizado, consentimiento y estado de vinculación. |
| `Site`, `Activity`, `Qualification` | sedes, disciplinas y habilitaciones necesarias para elegibilidad. |
| `ClassSeries`, `ClassOccurrence` | horario recurrente y ocurrencia concreta; excepciones, fecha/hora, sede, actividad, instructor original y estado. |
| `Absence` | instructor ausente, rango, creador/canal, estado y referencia privada al detalle sensible si se necesita. |
| `OutreachCampaign` | contenedor de la ausencia y sus ocurrencias; estado agregado reportable, zona institucional y versión. No tiene un único cierre que bloquee ocurrencias pendientes de acción. |
| `CampaignOccurrence` | relación campaña-ocurrencia y snapshot de sus datos; estado independiente de urgencia/outreach, deadline aplicable y ronda activa/cerrada. |
| `OutreachRound` | conjunto de ocurrencias convocadas juntas con una misma finalidad/ventana. La ronda automática incluye ocurrencias no urgentes; el encargado puede iniciar una ronda manual posterior para una urgente pausada. Cada ronda tiene estado, iniciador, deadline, motivo y timestamps propios. |
| `CampaignInvitation` | relación entre instructor y ronda; estado general de invitación y canal. Las invitaciones pertenecen a su ronda y no se reutilizan para reabrir elecciones cerradas. |
| `AvailabilityResponse` | historial inmutable de respuestas de invitación, instante de creación server-side, timestamp del proveedor, ID externo, versión y resultado de validación. |
| `AvailabilityChoice` | estado actual por invitación y ocurrencia de una ronda: `can_cover`, `declined`, `no_response`; referencia a respuesta vigente. Un rechazo general crea declinaciones para todas las ocurrencias aún pendientes de esa ronda. |
| `Assignment` | como máximo una asignación activa por ocurrencia; modo automática/manual, respuesta origen, criterio aplicado y explicación. |
| `Message` / `DeliveryEvent` | mensaje saliente, proveedor, ID externo, estado enviado/entregado/leído/fallido y eventos de estado. |
| `WebhookEvent` | ID/idempotency key, hash/payload mínimo, timestamp proveedor, timestamp recepción servidor, proceso/resultado. |
| `AuditEvent` | actor, tenant, entidad, acción y diff necesario para cambios de asignación/respuesta. |

La vista del encargado agrupa por ocurrencia: instructores que marcaron `can_cover`, los que `declined`, los que siguen en `no_response`, además de ronda, entregas fallidas y deadline. Un instructor puede tener un estado diferente por clase. El estado de ocurrencia es la fuente de verdad; el estado de campaña es un resumen derivado, no controla si otra ocurrencia puede recibir acción.

### 4.1 Ciclo de vida agregado y por ocurrencia

El MVP conserva una sola `OutreachCampaign` por ausencia y usa rondas independientes. Así se mantienen invitaciones agrupadas sin hacer que el cierre de la convocatoria normal clausure el trabajo urgente pendiente.

- Estados por ocurrencia: `urgent_paused` → `outreach_open` → `closed` → `assigned` / `partially_covered` / `uncovered`. Una ocurrencia urgente solo sale de `urgent_paused` cuando el encargado inicia outreach manual; la transición registra actor, hora y evento `urgent_outreach_started`.
- Estado de ronda: `open` hasta que todas las invitaciones respondan para todas las ocurrencias de esa ronda o venza su deadline; después `closed`, seguido por asignación y resultado. Una ronda cerrada no se reabre.
- La ronda automática agrupa las ocurrencias no urgentes. Su cierre solo cierra esas ocurrencias y esa ronda; no cambia `urgent_paused` en otras ocurrencias.
- Al iniciar manualmente una ocurrencia urgente se crea una nueva ronda manual con invitaciones y respuestas propias. El MVP puede agrupar varias ocurrencias urgentes iniciadas en la misma acción. No se reutiliza ni reabre la ronda automática.
- Estado agregado derivado de campaña: `outreach_active` si existe ronda abierta; `manager_action_required` si no hay ronda abierta y queda alguna ocurrencia `urgent_paused`; `partially_resolved` si hay resultados terminales pero quedan ocurrencias accionables; `completed` cuando todas las ocurrencias son terminales (`assigned`, `partially_covered`, `uncovered` o `cancelled`). Mostrar siempre resumen y estados individuales para explicar el trabajo pendiente.

## 5. Flujos técnicos

### 5.1 Crear una campaña

1. Ausencia llega por WhatsApp o el encargado la registra desde web autenticada.
2. El backend resuelve identidad/tenant, valida rango y expande las ocurrencias afectadas. La agenda usa zona horaria de la institución; los instantes se persisten en UTC.
3. En una transacción se crea ausencia, campaña agrupada y relación a cada ocurrencia; se fija el deadline de la ronda automática (ahora + ventana configurada) y se fija una versión de campaña.
4. Se evalúa urgencia por ocurrencia según umbral institucional. Cada ocurrencia urgente queda `urgent_paused`, alerta al encargado y no genera outreach automático. Las no urgentes pasan a `outreach_open` y siguen normalmente.
5. Para ocurrencias no urgentes se calcula el conjunto de instructores elegibles. Se crea una invitación agrupada para cada candidato que puede cubrir al menos una clase y una fila de elección por clase pertinente. La lista de destinatarios debe reflejar habilitación, disponibilidad y conflictos conocidos.
6. Se crea la ronda automática para las ocurrencias no urgentes; se programan mensajes, se guardan los IDs externos y se programa su cierre. Fallos de envío quedan visibles; reintentos respetan idempotencia. Las urgentes siguen pausadas sin bloquear esta ronda.

### Compatibilidad temporal de clases y cobertura

REQ-001 agrega `institutions.minimum_class_transition_minutes`, un entero obligatorio entre 0 y 120 minutos, con valor inicial y por defecto de 30. Dos intervalos entran en conflicto si el inicio de cada uno es anterior al fin del otro más el mínimo institucional. La comparación es simétrica y estricta. La separación exactamente igual al mínimo es válida. Con cero minutos se admiten clases contiguas y se siguen rechazando solapamientos. PostgreSQL y el planificador comparan instantes absolutos con precisión de microsegundos. La zona de la institución conserva su función para interpretar fechas locales y mostrar horarios.

- **FUNC-001.** Tanto la convocatoria automática como la urgente excluyen conflictos con clases regulares y asignaciones activas de cobertura. La invitación agrupada automática debe tener al menos una elección elegible. Conserva habilitaciones, pertenencia institucional y exclusión del instructor ausente.
- Las clases canceladas y las coberturas inactivas no bloquean. Una cobertura activa vinculada a una clase cancelada tampoco bloquea. Esa inconsistencia se revisa por separado y conserva sus registros. La asignación de un sustituto conserva el compromiso regular del instructor original.
- La convocatoria usa el valor vigente al abrir la ronda. Las invitaciones y respuestas existentes se conservan. Reducir el mínimo no agrega invitaciones a rondas abiertas. Una oferta sigue siendo evidencia de voluntad y su elegibilidad se reevalúa al asignar.
- El planificador aplica el mínimo como restricción entre propuestas del mismo instructor y conserva el máximo de cobertura, el orden determinista y los límites de búsqueda. La persistencia verifica el valor actual, las clases regulares y las coberturas activas.
- **FUNC-002.** Antes de escribir asignaciones, auditoría o eventos de resultado, la transacción también valida la compatibilidad entre las propuestas del mismo instructor y la unicidad de cada ocurrencia en el lote. Un lote incompatible se rechaza completo.
- La persistencia toma primero el bloqueo de ronda, luego un bloqueo compartido de la fila de institución y por último los bloqueos de recursos por orden léxico. Si el valor difiere del utilizado por el planificador, el flujo vuelve a leerlo, descarta exclusiones dependientes del valor anterior y recalcula con el límite de reintentos existente. Las asignaciones confirmadas se conservan.
- En DEV-002, el encargado podrá editar solo el valor de su institución mediante una operación autorizada. Esa operación debe actualizar la fila de institución con bloqueo incompatible con el de asignación y auditar actor, valor anterior y nuevo en la misma transacción. Debe evitar tomar después bloqueos de ronda o recursos. Los instructores y usuarios anónimos carecen de ese permiso.
- La asignación manual y el reemplazo por el encargado son futuros. Sus escrituras deberán aplicar la misma compatibilidad y orden de bloqueos, incluyendo la validación antes de desactivar una asignación sustituida.

### 5.1.1 Iniciar outreach manual para una ocurrencia urgente

1. El encargado autenticado selecciona una ocurrencia `urgent_paused`, revisa sus datos y confirma “Iniciar convocatoria”.
2. En una transacción, validar permisos, elegibilidad y estado; crear una ronda manual con deadline propio, invitar candidatos, cambiar la ocurrencia a `outreach_open` y escribir `urgent_outreach_started` con actor, hora, `occurrence_id` y `round_id`.
3. Encolar invitaciones idempotentes y recalcular el estado agregado. Esta acción está permitida aunque la ronda automática de las clases no urgentes ya haya cerrado y sus asignaciones estén confirmadas.
4. Mensajes y respuestas pertenecen a la ronda manual nueva. Su timeout o cierre temprano afecta solo esa ronda/ocurrencia; las respuestas anteriores no se reabren ni se reutilizan.

### 5.2 Responder y editar selección

1. El webhook se verifica, persiste y deduplica antes de responder al proveedor. Procesamiento asíncrono resuelve tenant por número empresarial receptor y perfil por teléfono vinculado.
2. Validar que invitación, ronda y ocurrencias pertenezcan a la misma campaña/tenant, que la ronda y cada ocurrencia sigan abiertas, y que el backend reciba la respuesta antes del deadline de esa ronda.
3. Para considerarse respondida, cada invitación debe expresar una elección para todas las ocurrencias de esa ronda para las que fue invitada: ofrecerse o declinar individualmente. “Declinar todas las restantes” declina las ocurrencias pendientes de esa ronda. Las urgentes pausadas no forman parte de invitaciones automáticas; el inicio manual crea invitaciones en una ronda separada.
4. Registrar cada respuesta válida en historial con `provider_event_at` y `server_received_at`. Actualizar elecciones de forma atómica; la respuesta válida más reciente recibida mientras la campaña sigue abierta sustituye el estado vigente. Clases sin elección explícita permanecen sin respuesta.
5. El cierre de cada ronda ocurre cuando todas las invitaciones han respondido a todas sus ocurrencias o vence su deadline, lo que ocurra primero. Si cierra temprano porque todos respondieron, las ediciones posteriores de esa ronda se rechazan aunque el deadline aún no llegue. La historia se conserva; no se reemplaza ni elimina. El cierre no cierra otras rondas ni ocurrencias.
6. Mensajes duplicados no crean otra respuesta efectiva. Respuestas recibidas tras el cierre de su ronda se registran como tardías y no editan selecciones ni asignaciones.

### 5.3 Asignación determinista que maximiza cobertura

Al cierre de la campaña:

1. Tomar las elecciones vigentes y oportunas; excluir `declined`, sin respuesta, no habilitados y candidatos con conflictos que impidan cubrir esa ocurrencia.
2. Resolver conjuntamente las ocurrencias de la campaña, no una por vez en orden cronológico. El objetivo primario es maximizar el número de clases cubiertas, sujeto a habilitación y oferta del instructor, horarios sin solapamiento para cada instructor y como máximo un instructor por ocurrencia. Un instructor puede cubrir varias ocurrencias de la misma campaña si sus horarios no se superponen y cumple los requisitos para cada clase.
3. Desempatar soluciones de cobertura máxima con un orden total determinista: ordenar ocurrencias por hora de inicio y luego por `occurrence_id` estable; comparar las soluciones lexicográficamente en ese orden. Para cada ocurrencia, ordenar asignaciones por `server_received_at` ascendente y luego por `instructor_id` estable ascendente. Una ocurrencia sin asignación se ordena después de las opciones asignadas. Elegir la solución cuya primera diferencia tenga el menor valor según ese orden. El timestamp del proveedor se conserva para diagnóstico y no concede prioridad si la respuesta llegó tarde al backend.
4. Ejemplo: A y B no se solapan; tanto X como Y pueden cubrir ambas, y cada instructor puede tomar ambas. X respondió A a las 10:01 y B a las 10:04; Y respondió A a las 10:02 y B a las 10:03. Ambas soluciones cubren dos clases. La comparación empieza por A: se elige X→A por 10:01 y luego Y→B, frente a Y→A y X→B. Si una asignación de X a A hiciera que X no pudiera cubrir B por solapamiento, solo soluciones factibles se comparan; la cobertura máxima sigue teniendo prioridad.
5. Persistir asignaciones y razones dentro de una transacción: clase, elegibilidad, conflictos considerados, respuesta que ganó y criterio de desempate. Las clases sin candidato quedan sin cubrir.
6. Enviar confirmación final a cada instructor asignado y publicar reporte de cobertura total/parcial/sin cubrir.

El procedimiento debe resolver un problema de asignación máxima (p. ej., matching con restricciones de solapamiento por instructor); no usar heurística de “clase primero” que pueda reducir cobertura total. La prioridad lexicográfica anterior hace reproducible el desempate aun cuando el algoritmo interno devuelva soluciones en orden distinto. No se introduce fairness ni balanceo de trabajo.

### 5.4 Override del encargado

El encargado autorizado selecciona nueva persona desde web. El backend valida habilitación, conflicto horario y pertenencia institucional con bloqueo/transacción; no permite dos asignaciones activas para una clase. Registra antes/después, actor, hora y motivo opcional. Notifica al instructor que sale y al que entra. Si falla el envío, el cambio permanece auditado y el panel muestra notificación pendiente/fallida.

## 6. Deadlines, eventos tardíos y concurrencia

- Regla aprobada: una respuesta cuenta solo si el backend la recibe **antes** del deadline. Igualdad con deadline se considera tardía; almacenar timestamps con precisión suficiente y comparar `server_received_at < deadline_at`.
- `provider_event_at` se persiste en paralelo, pero nunca convierte un webhook recibido después del plazo en respuesta oportuna.
- Cierre por timeout y última respuesta pueden competir. El cierre adquiere bloqueo o control optimista de versión, verifica deadline/estado de la ronda y se ejecuta una sola vez. Una ronda/ocurrencia cerrada no vuelve a `open`; una ocurrencia urgente pausada puede iniciar su primera ronda manual aunque otra ronda de campaña esté cerrada.
- Un webhook tardío se guarda como tardío (`late_response`) y no altera elecciones vigentes ni asignaciones. Si podría afectar una clase sin cubrir o contradecir una asignación, generar alerta al encargado con posibilidad de revisión manual; no reasignar automáticamente.
- Los webhooks repetidos se deduplican por ID de mensaje/evento. Los eventos fuera de orden se registran y se aplican a la historia; ningún evento de entrega puede rebajar un estado más avanzado sin una regla expresa.
- Un cierre disparado por todas las respuestas antes del deadline también impide cambios posteriores en esa ronda: llegada posterior al cierre es tardía aunque el deadline no haya vencido. No afecta una ocurrencia urgente que continúe `urgent_paused`.
- Scheduler perdido o worker caído: reconciliador periódico busca rondas abiertas con deadline vencido y vuelve a encolar su cierre idempotente.
- Mensaje saliente aceptado por API no significa entregado. Mantener separado estado de entrega y estado de respuesta. Los reintentos de envío no deben duplicar invitaciones lógicas.

## 7. WhatsApp: capacidades y límites relevantes

La documentación oficial actual de Meta confirma que Flows soporta componentes estructurados y que el changelog documenta soporte de Flows en WhatsApp Web desde diciembre de 2025. El changelog también registra componentes como `CheckboxGroup`, adecuados en principio para escoger varias ocurrencias en un Flow. El envío/publicación de Flows requiere condiciones de cuenta señaladas por Meta, incluida verificación empresarial y calidad alta. Estas referencias prueban la capacidad documentada, no que esté disponible o resulte usable en toda cuenta o dispositivo del piloto. [Changelog de WhatsApp Flows](https://developers.facebook.com/documentation/business-messaging/whatsapp/flows/changelog/)

Hay documentación distinta para listas y botones interactivos estándar: esas selecciones son de una opción por mensaje y la guía indica que solo están disponibles dentro de la ventana de 24 horas desde el último mensaje del usuario. No extrapolar ese límite automáticamente a Flows; los Flows tienen documentación propia y pueden asociarse con plantillas. Las plantillas interactivas permiten hasta tres botones de respuesta rápida, insuficientes para seleccionar arbitrariamente muchas clases. [Mensajes interactivos](https://developers.facebook.com/docs/whatsapp/guides/interactive-messages/?locale=es_ES) · [Plantillas de mensaje](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/) · [Plantillas con botones](https://developers.facebook.com/docs/whatsapp/api/messages/message-templates/interactive-message-templates/)

**Diseño recomendado:** Flow con CheckboxGroup como interacción preferida para selección múltiple, sujeto a configuración/plantilla y prueba real; enlace web seguro como fallback obligatorio. Si Flow falla o la lista no es práctica, la invitación dirige a la web móvil con token aleatorio, de alcance único, expiración y revocación. No incluir datos personales ni IDs predecibles en la URL. El backend valida nuevamente invitación, tenant y deadline.

Meta Cloud API soporta envío/recepción y webhooks como parte de la plataforma, pero las ventanas, plantillas, eventos, elegibilidad de cuenta y pricing deben verificarse al habilitar el número del piloto. No asumir tarifa/categoría exacta para Uruguay sin consultar la tarifa vigente. [Overview oficial de WhatsApp Business Platform](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/) · [Política oficial](https://business.whatsapp.com/policy/preview?lang=es_LA)

## 8. Seguridad, privacidad y fallas

- Autorización por tenant en toda lectura y mutación; RLS como defensa en profundidad junto a controles de servidor y relaciones compuestas.
- Vinculación de teléfono mediante invitación autenticada/código de un solo uso; soportar cambio/revocación de número. Rechazar asociación ambigua.
- Validar firma/origen de webhook de acuerdo con documentación Meta/proveedor. Persistir evento antes de ACK y procesar en cola; deduplicar.
- Secretos de API y claves de webhook en gestores de secretos; rotación y acceso mínimo.
- Minimizar mensajes/cuerpos almacenados. No compartir causa de ausencia; acceso sensible limitado al encargado si se conserva.
- Política de retención y eliminación, backups cifrados y procedimiento de exportación/baja deben fijarse antes de datos reales.
- Casos visibles al encargado: número no vinculado, remitente ambiguo, fechas ambiguas, campaña sin candidatos, envío rechazado, entrega fallida, webhook inválido/duplicado/tardío, cola atrasada, Flow fallido, respuesta conflictiva, no cubierto y override con aviso fallido.
- Si el estado del proveedor no llega, mostrar “estado de entrega desconocido” en vez de asegurar entrega. Nunca perder la posibilidad de contactar manualmente al instructor para urgencias.

## 9. Decisiones tecnológicas a validar antes/durante el piloto

1. Número empresarial de la institución versus número compartido de plataforma; confirmar onboarding, confianza, consentimiento, portabilidad y soporte operativo.
2. Cloud API directa versus BSP: comparar costo vigente, alta, atención de incidentes, acceso a webhooks originales, Flow, retención y portabilidad.
3. Región, residencia, backups, SLA y costo de Vercel/Supabase/Inngest; reevaluar hosting consolidado si los requisitos de datos o latencia lo demandan.
4. Flow real en dispositivos iOS/Android y WhatsApp Web, selección múltiple, plantillas aprobadas y comportamiento con ventanas. Esta es una condición de habilitación antes del piloto/rollout de WhatsApp, no un bloqueo para construir el producto web ni el resto del flujo de cobertura: el fallback web seguro permite desarrollar y validar el núcleo antes de esa prueba.
5. Ventana de respuesta para outreach urgente manual. **Recomendación pendiente de aprobación:** reutilizar la ventana configurable institucional (default 60 minutos), contada desde el inicio manual. Es simple y consistente; el encargado puede cerrar antes si todos responden. No modifica el deadline ni el comportamiento de la ronda automática.
6. Configuración del umbral de urgencia y contenido/destino de la alerta inmediata por institución.
7. Política de recordatorios y aviso a quienes declinaron/no recibieron asignación, aparte de confirmación a asignados y avisos tras cambios.
8. Retención de historial de respuesta y datos personales, validada con operación y asesoría local.

Las reglas aprobadas sobre deadline, urgencia por ocurrencia, cambios de selección, cobertura máxima y primera respuesta no están abiertas para redefinición técnica. La única elección de producto pendiente añadida en este ciclo de vida es la ventana recomendada para outreach urgente manual.

## 10. Validación técnica

- Probar alta y webhook con Cloud API y, si el onboarding directo bloquea el piloto, con un BSP candidato; comparar la matriz del apartado 9.
- Ejecutar fixtures de asignación donde una elección flexible compite con una elección exclusiva; confirmar máximo número de clases cubiertas, desempate por primera respuesta, repetibilidad y explicación auditada.
- Probar deadlines con recepción justo antes, exactamente en, y después del deadline; evento proveedor previo pero recepción posterior; webhook duplicado y fuera de orden; no debe reabrirse campaña ni mutarse asignación por tardíos.
- Probar cambio de selecciones y “declinar todas las restantes”; historial completo y estado vigente correcto.
- Probar urgencia mixta: ocurrencia urgente pausada/alertada, no urgente de la misma campaña convocada normalmente; cerrar temprano la ronda normal, confirmar que la campaña siga `manager_action_required`, iniciar ronda urgente manual y verificar transición/auditoría, deadline y respuestas aisladas.
- Probar autorización de encargados, aislamiento entre instituciones, override simultáneo, retries de cola y recuperación de scheduler.
- Revisar costos reales de servicios gestionados y operación con volumen del piloto.

### Puerta previa al piloto/rollout de WhatsApp

- En teléfono real iOS y Android, y en WhatsApp Web, probar Flow con CheckboxGroup para varias clases, confirmación, webhook, fallas y variaciones de cliente. La documentación de Meta respalda estas capacidades, pero no garantiza compatibilidad con cada cuenta/cliente del piloto.
- Mantener la ruta web segura y verificar expiración, revocación y asociación a una única invitación. El flujo central del producto debe poder desarrollarse y probarse usando este fallback antes de que Flow pase la validación.
- Verificar plantilla aprobada, opt-in, ventana de mensajería aplicable y costos actuales para el caso Uruguay con cuenta real; documentar evidencia y fecha. No iniciar el piloto por WhatsApp hasta pasar esta puerta.

## Estado de revisión

El diseño incorpora las reglas de producto aprobadas y recomienda una arquitectura concreta para MVP. Las decisiones operativas abiertas están limitadas a tenancy y onboarding de WhatsApp, validación de Flow/dispositivos antes del piloto, proveedores/costos, región/hosting, políticas complementarias de notificación/retención y la ventana recomendada para outreach urgente manual. **No iniciar Implementation hasta aprobación explícita de este documento.**
