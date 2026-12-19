<!--
Sync Impact Report
==================
Version change: 1.0.0 → 1.0.1 (PATCH: aclaraciones, sin redefinir principios)
Principios modificados (sin cambio de título):
  - I. Catálogo Cerrado de Canchas: ortografía "Cancha Belen" → "Cancha Belén".
  - V. Errores Amigables y HTTP Semántico: se aclara que, además de 400/401/409/500,
    se permiten otros códigos HTTP semánticos estándar justificados por spec.md
    (en particular 404 y 429).
  - II. Prevención de Colisiones: se precisa que los bloques son de 60 minutos y la
    operación es de 24 h (resuelve TODO(BLOCK_DURATION), fijado por spec 001).
Secciones añadidas: ninguna
Secciones eliminadas: ninguna
Templates revisados (no modificados; leen la constitución en tiempo de ejecución):
  - .specify/templates/plan-template.md      ✅ sin cambios requeridos
  - .specify/templates/spec-template.md      ✅ sin cambios requeridos
  - .specify/templates/tasks-template.md     ✅ sin cambios requeridos
TODOs diferidos: ninguno (TODO(BLOCK_DURATION) resuelto)
-->

# Sistema de Reservas de Pádel Constitution

Aplicación para la reserva de canchas de pádel. Su propósito es permitir a los usuarios
autenticarse y gestionar reservas de tiempo en espacios específicos.

## Core Principles

### I. Catálogo Cerrado de Canchas

El sistema MUST manejar exactamente 5 canchas fijas y ninguna otra:

- Cancha Laureles
- Cancha El Poblado
- Cancha Belén
- Cancha Robledo
- Cancha Envigado

MUST NOT implementarse creación, edición ni eliminación de canchas desde la aplicación.
Toda reserva MUST referenciar una de estas 5 canchas; cualquier otro identificador se
rechaza con 400.

**Rationale**: El dominio es cerrado; un catálogo fijo elimina toda una clase de flujos
administrativos innecesarios.

### II. Prevención de Colisiones (NO NEGOCIABLE)

Es la regla crítica del sistema. Bajo ninguna circunstancia se MUST escribir una reserva
en la base de datos sin validar primero que la cancha seleccionada está libre en ese
horario.

- La validación de disponibilidad y la inserción MUST ejecutarse de forma atómica (misma
  transacción SQLite) para impedir condiciones de carrera.
- Dos reservas de la misma cancha MUST NOT solaparse en el tiempo.
- Un intento de reserva sobre un horario ocupado MUST responder 409 Conflict.
- Las reservas operan con reloj de 24 horas (00:00–23:59), en bloques de 60 minutos que
  empiezan en hora en punto, las 24 horas del día (definido en spec.md).

**Rationale**: El double-booking es el único fallo que invalida por completo el propósito
del sistema.

### III. Autenticación Obligatoria

Todo flujo de reserva (consultar las propias, crear, cancelar) MUST exigir un usuario con
sesión activa. Las peticiones sin sesión válida MUST responder 401 Unauthorized y la UI
MUST redirigir al inicio de sesión.

**Rationale**: Cada reserva debe ser atribuible a un usuario concreto.

### IV. Simplicidad y Estructura Plana

- La estructura del repositorio MUST ser plana: `/frontend`, `/backend` y `/db`.
- MUST NOT implementarse "Clean Architecture", capas de repositorios/servicios abstractos,
  inyección de dependencias ni patrones complejos.
- Se MUST priorizar la programación funcional y los componentes funcionales con Hooks en
  React. Las clases MUST evitarse salvo que una librería lo haga obligatorio.
- MUST NOT usarse ORMs pesados; el acceso a datos se hace con `better-sqlite3` o SQL puro.

**Rationale**: Proyecto pequeño; cada capa extra añade coste sin beneficio (YAGNI).

### V. Errores Amigables y HTTP Semántico

- **UI**: MUST NOT exponerse errores crudos ni stack traces al usuario final. Todo error
  técnico MUST traducirse a un mensaje amigable en español (ej.: "La cancha ya fue
  reservada en este horario").
- **Backend**: MUST retornar códigos HTTP semánticos: 400 (petición inválida),
  401 (no autenticado), 409 (conflicto de reserva). Los errores inesperados responden 500
  con un mensaje genérico, sin detalles internos.
- Se permiten otros códigos HTTP semánticos estándar cuando un requisito de `spec.md` los
  justifique, en particular 404 (recurso inexistente o ajeno, sin revelar su existencia) y
  429 (demasiados intentos). Nunca deben usarse para sustituir a 400, 401 o 409 en los casos
  que este principio les asigna.

**Rationale**: Contratos predecibles para el frontend y una experiencia de usuario clara.

### VI. Spec como Fuente de la Verdad (Cero Código Sombra)

- Se MUST construir estrictamente lo documentado en `spec.md`. MUST NOT añadirse
  características "por si acaso" (pasarelas de pago, perfiles complejos, notificaciones,
  etc.).
- Si una instrucción del usuario contradice esta constitución, o se detecta una falla
  lógica, el agente de IA MUST detenerse, advertir del problema y solicitar actualizar
  `spec.md` antes de tocar el código fuente.

**Rationale**: El desarrollo guiado por especificaciones (SDD) solo funciona si la spec y
el código no divergen.

## Stack Tecnológico

- **Lenguaje**: TypeScript en todo el stack (frontend y backend).
- **Frontend / UI**: React con Tailwind CSS para los estilos.
- **Backend**: Node.js con Express.
- **Base de datos**: SQLite local en el archivo `padel.db`, accedida con `better-sqlite3`
  o sentencias SQL puras.

Cualquier dependencia adicional MUST estar justificada por un requisito de `spec.md`.

## Estilo de Código y Nomenclatura

- `camelCase` para funciones y variables.
- `PascalCase` para Interfaces y Tipos (y componentes React).
- Funciones puras y pequeñas por encima de objetos con estado.
- Toda validación de entrada (cancha, fecha, hora) MUST hacerse en el backend; la
  validación en la UI es complementaria, nunca sustituta.

## Governance

- Esta constitución prevalece sobre cualquier otra práctica, plantilla o instrucción
  puntual. Ante un conflicto, se aplica el Principio VI: detenerse y actualizar
  `spec.md` / la constitución antes de implementar.
- **Enmiendas**: Toda modificación MUST hacerse mediante `/speckit-constitution`,
  documentando el cambio en el Sync Impact Report y actualizando la versión.
- **Versionado** (SemVer):
  - MAJOR: eliminación o redefinición incompatible de un principio.
  - MINOR: nuevo principio/sección o ampliación material de una guía.
  - PATCH: aclaraciones, redacción o correcciones tipográficas.
- **Cumplimiento**: Cada `plan.md` MUST pasar el "Constitution Check" antes de la fase de
  diseño y volver a verificarse tras ella. Toda revisión de código MUST comprobar
  especialmente los Principios II (colisiones) y III (autenticación). Cualquier
  complejidad adicional MUST justificarse explícitamente en el plan.

**Version**: 1.0.1 | **Ratified**: 2026-12-18 | **Last Amended**: 2026-12-19
