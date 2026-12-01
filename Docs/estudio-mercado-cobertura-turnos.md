# Estudio de mercado — Gestión de coberturas de turnos

**Fecha de consulta:** 25 de noviembre de 2026  
**Mercado inicial:** Uruguay, con foco en gimnasios y clubes  
**Expansión posible:** instituciones que asignan horarios a equipos y necesitan reemplazos

## Resumen ejecutivo

Hay competencia en los componentes principales de la idea: planificación de horarios, turnos abiertos, intercambio de turnos, búsqueda de suplentes y comunicación por WhatsApp. También hay soluciones verticales para cubrir clases en escuelas y para reemplazar instructores en gimnasios.

En Uruguay aparecen al menos dos alternativas cercanas: MiStaff, que centraliza turnos y notificaciones por WhatsApp, y GoCliente, que cubre gestión de personal, ausencias, turnos y alertas de cobertura. A nivel internacional, Mindbody y Gym Software incluyen funciones relacionadas con reemplazos de instructores; FillMyClass se especializa en coberturas escolares. Homebase y When I Work cubren necesidades generales de turnos y vacantes. ShiftPilot se posiciona como una herramienta de coordinación de equipos mediante WhatsApp.

Por eso, no conviene diferenciar el producto solo como “horarios por WhatsApp” o “software para asignar turnos”. La oportunidad está en especializarse en el proceso de **ausencia → identificación de las clases afectadas → recolección de disponibilidad para varios turnos → asignación automática con reglas → confirmaciones y resolución de pendientes**.

La investigación es un relevamiento de páginas públicas, no una validación exhaustiva de mercado. Los sitios describen las funciones que sus proveedores anuncian; que una función no aparezca en la página consultada no significa que el producto no la ofrezca.

## Competidores y alternativas

| Producto | Tipo | Funciones relevantes anunciadas | Lectura para el proyecto |
|---|---|---|---|
| **MiStaff** | Uruguay; planificación de equipos y turnos | Planificación semanal por áreas y roles, filtros por disponibilidad, alertas de turnos sin cubrir y doble asignación, notificaciones por WhatsApp y avisos de cambios. También incluye horas y propinas. | Competidor local cercano. WhatsApp y la planificación de turnos por sí solos no diferencian el producto. La información pública revisada no detalla el flujo completo de ausencia del profesor, selección de múltiples clases por los suplentes y asignación al cierre de una ventana de respuestas; conviene validarlo en una demo. |
| **GoCliente** | Uruguay; gestión de RR. HH. | Legajos, licencias y ausencias, calendario, cuadros semanales de turnos, mínimos por cargo y alertas cuando una licencia deja un puesto sin cubrir. | Alternativa local adyacente para instituciones que buscan ordenar personal y ausencias. La página consultada no describe una convocatoria automatizada a candidatos con respuestas por turno. |
| **Mindbody** | Global; administración de gimnasios y estudios | Permite pedir un sustituto para una clase al personal seleccionado. La documentación indica que la primera persona que acepta se convierte en sustituta; también se puede cambiar el instructor de una clase individual y notificar por email. | Competidor vertical directo para gimnasios. El producto propuesto puede ofrecer una experiencia más orientada a solicitudes con varios turnos, ventana de respuesta y reglas de asignación configurables. |
| **Gym Software** | Global; agenda y reservas de gimnasios | Maneja horarios recurrentes, instructores, reemplazo para clases individuales y verificación de conflictos de agenda. | Competidor vertical en agenda de clases. La información pública consultada pone el foco en agenda y reservas; no explica en detalle un flujo de cobertura distribuido entre varios profesores. |
| **FillMyClass** | Estados Unidos; sustituciones en centros educativos | El docente o administrador crea la solicitud; primero se puede ofrecer a suplentes preferidos y luego al grupo más amplio. Considera disponibilidad, muestra el estado en un tablero y comunica por push, email o texto. La primera persona calificada que acepta queda confirmada. | Referencia fuerte de diseño para resolver ausencias, aunque pertenece al ámbito escolar. Su modelo de primer clic difiere de la idea de recopilar preferencias durante un plazo y luego distribuir varias clases automáticamente. |
| **Homebase** | Global; turnos para pequeñas empresas | Horarios, licencias, turnos abiertos, intercambios, detección de conflictos y búsqueda automática de personas para cubrir vacantes. | Competidor horizontal con un conjunto amplio de funciones operativas. El proyecto puede ser más simple y específico en el flujo de reemplazos, especialmente en clases recurrentes y habilitaciones docentes. |
| **When I Work** | Global; planificación de equipos | Publica turnos abiertos que empleados elegibles pueden tomar. Puede habilitar solicitudes de interés para que un encargado elija y apruebe a la persona. | Competidor horizontal. Tiene selección por elegibilidad y procesos de aprobación, pero la idea del proyecto apunta a asignar automáticamente al terminar la ventana de respuestas, con el encargado editando después si hace falta. |
| **ShiftPilot** | Global; coordinación de horarios mediante WhatsApp | Anuncia gestión de horarios, avisos de enfermedad, cambios, turnos abiertos, disponibilidad, habilitaciones y detección de dobles asignaciones, todo desde WhatsApp. | Competidor importante para la estrategia de canal. Confirma que WhatsApp como interfaz ya existe en el mercado. La diferenciación debe estar en el flujo de cobertura, su adaptación a instituciones y las reglas de asignación, no solo en el canal. |

## Qué puede mejorar la propuesta

### 1. Resolver la cobertura de punta a punta

La propuesta debe hacerse cargo de lo que hoy obliga al encargado a escribir o llamar a varias personas:

- Recibir la ausencia por WhatsApp o desde la web.
- Identificar automáticamente las clases asignadas dentro de las fechas indicadas.
- Filtrar candidatos por habilitación, agenda y disponibilidad para cubrir.
- Permitir que cada candidato seleccione una o varias clases.
- Reunir respuestas que llegan en diferentes momentos.
- Asignar las clases sin duplicar personas ni dejar asignaciones superpuestas.
- Notificar el resultado y destacar lo que sigue sin cubrir.

Esto es más específico que una agenda y más controlado que una vacante abierta que gana quien responde primero.

### 2. Asignar de forma justa y explicable

La asignación automática puede ser un punto fuerte si las reglas son visibles y configurables. Debe respetar, como mínimo, habilitaciones, conflictos de horario y las elecciones que hizo cada profesor. Como criterio a validar, se puede priorizar a quien haya cubierto menos horas recientemente y alternar empates.

El sistema debería guardar por qué asignó cada turno a una persona. El encargado podría cambiar la asignación desde la web y el sistema avisaría al profesor que deja el turno y al que lo toma.

### 3. Diferenciar urgencias del flujo normal

El caso urgente es una oportunidad clara de diseño: calcular cuánto falta para la primera clase afectada, avisar de inmediato al encargado y pausar la convocatoria normal cuando ya no queda tiempo para esperar. Desde la web, el encargado puede tomar el caso y resolverlo directamente o iniciar manualmente la convocatoria.

El umbral debe configurarse por institución. El sistema debe mostrar claramente qué clases están en modo urgente y cuáles siguen en el flujo automático.

### 4. Empezar con una vertical antes de generalizar

El modelo debe permitir instituciones, sedes, clases, roles y habilitaciones. Para el lanzamiento, conviene resolver bien el trabajo de gimnasios y clubes: clases recurrentes, instructores habilitados, cambios puntuales de horario y suplentes por disciplina.

Luego se pueden agregar plantillas para otros rubros sin convertir el MVP en un sistema general de RR. HH. La arquitectura puede ser genérica; la experiencia inicial debería hablar el lenguaje del primer sector.

### 5. Reducir el esfuerzo de puesta en marcha

Una ventaja para un negocio local sería poder cargar o importar una agenda semanal con facilidad, invitar profesores por un enlace y configurar sus disciplinas y disponibilidad sin una implementación larga. Conviene evaluar importación CSV/Excel después de probar el proceso inicial con una institución piloto.

## Posicionamiento sugerido

**“La forma más rápida de encontrar y confirmar reemplazos para cada clase cuando alguien falta.”**

El producto debe presentarse inicialmente como una herramienta de **gestión de coberturas para gimnasios y clubes**, integrada con los hábitos del equipo. No debería venderse como una plataforma completa de nómina o RR. HH. hasta que el uso real lo justifique.

## Prioridades recomendadas para el MVP

1. Agenda recurrente de clases, profesores, sedes y habilitaciones.
2. Ausencia por WhatsApp y registro desde la web del encargado.
3. Detección de clases afectadas en un rango de fechas.
4. Solicitud estructurada por clase con selección de uno o varios turnos.
5. Ventana de respuestas configurable, inicialmente 60 minutos.
6. Asignación automática determinística, evitando superposiciones y doble asignación.
7. Modo urgente con alerta directa al encargado.
8. Tablero con respuestas, asignaciones, pendientes y fallas de notificación.
9. Confirmaciones a profesores asignados y avisos tras cambios del encargado.
10. Registro de cambios y resultado de cada notificación.

No se recomienda agregar IA para decidir quién cubre. En el MVP, las respuestas estructuradas y las reglas explícitas reducen errores y hacen que las asignaciones sean auditables. La IA puede evaluarse luego para interpretar texto ambiguo, con confirmación antes de generar una búsqueda.

## Validación de mercado antes de ampliar

La búsqueda web no responde cuántos gimnasios comprarían el producto ni cómo resolverían hoy cada ausencia. Antes de invertir en una solución genérica, se recomienda validar con 5 a 10 gimnasios o clubes de Uruguay:

- ¿Cuántas ausencias y coberturas gestionan por mes?
- ¿Cuánto tarda hoy el encargado en cubrir una clase?
- ¿Qué usan para los horarios: planilla, aplicación, WhatsApp o sistema del gimnasio?
- ¿Quién puede cubrir cada disciplina y cómo registran esa habilitación?
- ¿Qué regla consideran justa cuando varias personas quieren la misma clase?
- ¿Qué significa “demasiado tarde” para activar una urgencia?
- ¿Pagarían por automatizar la cobertura, o esperarían que estuviera incluida en otro sistema?
- ¿Qué funciones ya cubre su sistema actual y qué parte sigue siendo manual?

También conviene solicitar demostraciones de MiStaff, GoCliente, Mindbody y una solución internacional de cobertura para observar flujos reales, límites, precios y facilidad de configuración.

## Conclusión

La categoría tiene competencia y la idea no parte de un espacio vacío. Sin embargo, hay lugar para una solución enfocada si evita competir como otro planificador genérico. La mejor oportunidad es reducir el trabajo manual de **recibir una ausencia, coordinar varios reemplazos y dejar cada clase confirmada**, con reglas de justicia, escalamiento urgente y una web clara para el encargado.

La hipótesis principal a validar es si gimnasios y clubes uruguayos pagarían por un flujo de cobertura más especializado que sus agendas actuales y si la asignación automática les da confianza frente al método de “primero que responde”.

## Fuentes revisadas

- [MiStaff — planificación y notificaciones de turnos](https://mistaff.app/)
- [GoCliente — software de RR. HH. para empresas en Uruguay](https://www.gocliente.com/software-para-rrhh)
- [Mindbody — cómo sustituir profesores](https://mindbody.my.site.com/customerservice/s/article/How-do-I-substitute-teachers-Business-app-iOS?language=en_US)
- [Gym Software — programación de clases y cobertura de instructores](https://gym.software/en/features/class-scheduling)
- [FillMyClass — gestión de sustituciones escolares](https://fillmyclass.com/)
- [Homebase — employee scheduling and shift coverage](https://www.joinhomebase.com/employee-scheduling)
- [When I Work — OpenShifts and shift bidding](https://help.wheniwork.com/articles/how-openshifts-work/)
- [ShiftPilot — scheduling over WhatsApp](https://www.shiftpilotapp.com/)
