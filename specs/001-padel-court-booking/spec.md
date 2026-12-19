# Feature Specification: Reserva de Canchas de Pádel

**Feature Branch**: `001-padel-court-booking`

**Created**: 2026-12-18

**Status**: Draft

**Input**: User description: "Autenticación de usuarios con correo y contraseña; exploración de las 5 canchas fijas (Laureles, El Poblado, Belén, Robledo, Envigado) con calendario y grilla de 24 bloques de 1 hora marcados como Disponible/Reservado; un usuario solo puede tener una reserva activa a la vez; creación de reservas por bloque entero con re-validación de disponibilidad antes de confirmar (prevención de colisión) y sin reservas en el pasado; panel 'Mis Reservas' con reservas futuras e historial, mostrando cancha, fecha y hora, y cancelación de reservas futuras con confirmación. Non-goals: pagos, panel de administración de canchas, notificaciones externas, reservas de más de 1 hora en un solo clic."

> Nota: el límite de "una reserva activa" del texto original fue reemplazado en la clarificación del 2026-12-18 por un máximo de 2 (FR-018). La grilla de 24 bloques fue reemplazada el 2026-12-19 por el horario de atención de 06:00 a 21:00 (FR-010, FR-028).

## Clarifications

### Session 2026-12-18

- Q: ¿Cuántas reservas activas puede tener un usuario a la vez? → A: Máximo 2 (permite 2 horas seguidas con 2 reservas independientes).
- Q: ¿Con cuánta anticipación se puede reservar? → A: Ventana de 7 días (hoy + 6 días siguientes).

### Session 2026-12-19

- Q: ¿Puede un usuario tener sus 2 reservas activas en el mismo horario pero en canchas distintas? → A: No; el servidor rechaza una reserva que coincide en fecha y hora con otra reserva activa del mismo usuario.
- Q: ¿Después de cuánto tiempo sin actividad debe expirar la sesión? → A: 2 horas de inactividad.
- Q: ¿Debe el sistema limitar los intentos fallidos de inicio de sesión? → A: Sí; tras 5 intentos fallidos seguidos para un mismo correo, se bloquea el inicio de sesión de ese correo por 15 minutos.
- Q: ¿Cuál es el horario de atención para reservar? → A: De 06:00 a 21:00 (cierre a las 9 pm): 15 bloques por día, de 06:00–07:00 a 20:00–21:00. La grilla muestra solo esos bloques.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Registro e inicio de sesión (Priority: P1)

Una persona que quiere jugar pádel crea una cuenta con su correo electrónico y una contraseña, y luego inicia sesión para acceder a la disponibilidad y las reservas. También puede cerrar sesión.

**Why this priority**: Sin sesión activa no se puede ver la disponibilidad completa ni reservar (Principio III de la constitución). Es la puerta de entrada de todo lo demás.

**Independent Test**: Registrar una cuenta nueva, cerrar sesión, iniciar sesión con las mismas credenciales y comprobar que se accede a la vista de canchas; intentar acceder a la disponibilidad sin sesión y comprobar que se redirige al inicio de sesión.

**Acceptance Scenarios**:

1. **Given** una persona sin cuenta, **When** se registra con un correo válido no usado y una contraseña que cumple las reglas mínimas, **Then** la cuenta queda creada y la persona queda con sesión activa.
2. **Given** un correo ya registrado, **When** alguien intenta registrarse con ese mismo correo, **Then** el registro se rechaza con el mensaje "Este correo ya está registrado".
3. **Given** un usuario registrado, **When** inicia sesión con correo y contraseña correctos, **Then** obtiene una sesión activa y ve el listado de canchas.
4. **Given** un usuario registrado, **When** inicia sesión con una contraseña incorrecta, **Then** se rechaza con un mensaje genérico ("Correo o contraseña incorrectos") que no revela cuál de los dos falló.
5. **Given** una persona sin sesión activa, **When** intenta ver la grilla de disponibilidad, reservar o abrir "Mis Reservas", **Then** es redirigida al inicio de sesión.
6. **Given** un usuario con sesión activa, **When** cierra sesión, **Then** pierde el acceso a la disponibilidad y a sus reservas hasta volver a iniciar sesión.
7. **Given** un correo con 5 intentos fallidos seguidos de inicio de sesión, **When** se intenta iniciar sesión de nuevo con ese correo dentro de los 15 minutos siguientes (incluso con la contraseña correcta), **Then** se rechaza con el mensaje "Demasiados intentos fallidos. Intenta de nuevo en 15 minutos."

---

### User Story 2 - Consultar disponibilidad de una cancha (Priority: P1)

Un usuario con sesión activa elige una de las 5 canchas, selecciona una fecha en un calendario y ve la grilla de los 15 bloques de 1 hora del horario de atención (06:00–07:00 hasta 20:00–21:00) con cada bloque marcado claramente como "Disponible" o "Reservado".

**Why this priority**: Es la información que el usuario necesita para decidir cuándo jugar; sin ella no se puede reservar.

**Independent Test**: Con reservas precargadas en una cancha y fecha, iniciar sesión, elegir esa cancha y fecha, y verificar que los bloques ocupados aparecen como "Reservado" y el resto como "Disponible".

**Acceptance Scenarios**:

1. **Given** un usuario con sesión activa, **When** abre la vista de canchas, **Then** ve exactamente las 5 canchas: Cancha Laureles, Cancha El Poblado, Cancha Belén, Cancha Robledo y Cancha Envigado.
2. **Given** un usuario que eligió una cancha, **When** selecciona una fecha en el calendario, **Then** ve los 15 bloques de 1 hora del horario de atención (06:00–07:00 a 20:00–21:00) para esa cancha y fecha, y ningún bloque fuera de ese horario.
3. **Given** un bloque con una reserva vigente (de cualquier usuario), **When** se muestra la grilla, **Then** ese bloque aparece como "Reservado" sin revelar quién lo reservó.
4. **Given** un bloque sin reserva vigente y cuya hora de inicio aún no ha llegado, **When** se muestra la grilla, **Then** aparece como "Disponible" y es seleccionable.
5. **Given** la fecha de hoy, **When** se muestra la grilla, **Then** los bloques cuya hora de inicio ya pasó aparecen como no seleccionables.
6. **Given** el calendario, **When** el usuario intenta elegir una fecha pasada o posterior a la ventana de 7 días (hoy y los 6 días siguientes), **Then** no puede seleccionarla.

---

### User Story 3 - Crear una reserva sin colisiones (Priority: P1)

Un usuario con sesión activa selecciona un bloque "Disponible" y confirma la reserva. Justo antes de confirmar, el sistema vuelve a verificar que el bloque sigue libre; si otro usuario lo tomó en ese lapso, la reserva se rechaza con un mensaje claro.

**Why this priority**: Es el valor central del producto, y la prevención de doble reserva es la regla no negociable (Principio II).

**Independent Test**: Reservar un bloque disponible y comprobar que pasa a "Reservado" y aparece en "Mis Reservas"; luego simular dos usuarios confirmando el mismo bloque casi a la vez y comprobar que solo uno lo obtiene y el otro recibe el mensaje de conflicto.

**Acceptance Scenarios**:

1. **Given** un usuario con menos de 2 reservas activas y un bloque "Disponible" futuro, **When** lo selecciona y confirma, **Then** la reserva queda creada, el bloque pasa a "Reservado" para todos y el usuario ve un mensaje de éxito con cancha, fecha y hora.
2. **Given** dos usuarios que ven el mismo bloque como "Disponible", **When** ambos confirman casi al mismo tiempo, **Then** exactamente uno obtiene la reserva y el otro recibe el mensaje "La cancha ya fue reservada en este horario" y ve la grilla actualizada.
3. **Given** un usuario que ya tiene 2 reservas activas, **When** intenta confirmar una tercera, **Then** se rechaza con el mensaje "Ya tienes 2 reservas activas, el máximo permitido. Cancela una o espera a que termine para hacer otra."
7. **Given** un usuario con 1 reserva activa de 14:00–15:00 en una cancha, **When** reserva el bloque 15:00–16:00 de la misma cancha, **Then** la reserva se crea y el usuario queda con 2 horas seguidas mediante 2 reservas independientes.
8. **Given** un usuario con 1 reserva activa de 14:00–15:00 en Cancha Laureles, **When** intenta reservar 14:00–15:00 de la misma fecha en Cancha Belén, **Then** se rechaza con el mensaje "Ya tienes una reserva en este horario".
4. **Given** un bloque cuya hora de inicio ya pasó, **When** un usuario intenta reservarlo (incluso forzando la petición), **Then** se rechaza con el mensaje "No puedes reservar en un horario que ya pasó".
5. **Given** una petición de reserva que no corresponde a un bloque entero de 1 hora dentro del horario de atención o a una de las 5 canchas, **When** se envía, **Then** se rechaza como petición inválida con un mensaje amigable.
6. **Given** un usuario que seleccionó un bloque, **When** cancela el diálogo de confirmación, **Then** no se crea ninguna reserva.

---

### User Story 4 - Gestionar "Mis Reservas" (Priority: P2)

Un usuario con sesión activa abre su panel "Mis Reservas", donde ve sus reservas futuras y su historial de reservas pasadas (cada ítem con nombre de la cancha, fecha y hora), y puede cancelar una reserva futura previa confirmación.

**Why this priority**: Permite corregir planes y liberar canchas, pero el flujo de reservar ya entrega valor sin él.

**Independent Test**: Con un usuario que tiene una reserva futura y varias pasadas, abrir el panel, verificar ambas listas, cancelar la futura confirmando la acción y comprobar que desaparece de la lista y el bloque vuelve a "Disponible" en la grilla.

**Acceptance Scenarios**:

1. **Given** un usuario con reservas futuras y pasadas, **When** abre "Mis Reservas", **Then** ve dos secciones: "Próximas" (orden cronológico ascendente) e "Historial" (orden cronológico descendente), cada ítem con cancha, fecha y hora.
2. **Given** un usuario con una reserva futura, **When** elige "Cancelar" y confirma, **Then** la reserva se elimina de "Próximas", el bloque vuelve a "Disponible" para todos y el usuario recupera ese cupo dentro de su máximo de 2 reservas activas.
3. **Given** un usuario que eligió "Cancelar", **When** desiste en el diálogo de confirmación, **Then** la reserva se mantiene intacta.
4. **Given** una reserva del historial (ya iniciada o terminada), **When** el usuario ve su ítem, **Then** no tiene opción de cancelarla.
5. **Given** una reserva perteneciente a otro usuario, **When** alguien intenta verla o cancelarla (incluso forzando la petición), **Then** la acción se rechaza y la reserva no se altera.
6. **Given** un usuario sin reservas, **When** abre "Mis Reservas", **Then** ve un mensaje indicando que aún no tiene reservas y un acceso para reservar.

---

### Edge Cases

- **Bloque en curso**: si son las 14:20, el bloque 14:00–15:00 ya inició y no puede reservarse ni cancelarse (FR-017, FR-024).
- **Reserva que termina**: una reserva deja de ser "activa" cuando su hora de fin llega; a partir de ese momento libera un cupo del máximo de 2 y pasa al historial. Si la reserva ya inició pero no ha terminado, sigue contando como activa pero ya no es cancelable.
- **Último bloque del día**: el bloque 20:00–21:00 es el último; a partir de las 20:00 de hoy ya no quedan bloques seleccionables y el usuario debe elegir otro día de la ventana.
- **Fuera del horario de atención**: una petición de reserva para un bloque que empieza antes de las 06:00 o a las 21:00 o después se rechaza como petición inválida (FR-028).
- **Colisión al confirmar**: si el bloque se ocupó entre que el usuario lo vio y confirmó, la reserva se rechaza y la grilla se refresca para mostrar el estado real.
- **Cancelación simultánea**: si un usuario cancela un bloque mientras otro lo está mirando, el segundo lo verá "Disponible" al refrescar o al intentar reservar.
- **Sesión expirada a mitad de flujo**: si la sesión expira antes de confirmar, la reserva no se crea y el usuario es redirigido al inicio de sesión.
- **Doble clic en "Confirmar"**: confirmar dos veces seguidas no debe crear dos reservas; la segunda se trata como cualquier otro intento sobre un bloque ya ocupado y se rechaza por colisión.
- **Cancelar una reserva que acaba de iniciar**: si el usuario abre el diálogo antes de la hora de inicio y confirma después, la cancelación se rechaza con el mensaje "Esta reserva ya inició y no puede cancelarse".
- **Bloqueo por intentos fallidos**: el bloqueo de 15 minutos aplica igual a correos registrados y no registrados, para no revelar si un correo existe; no afecta a sesiones ya abiertas de ese usuario.
- **Datos de registro inválidos**: correo con formato inválido o contraseña que no cumple las reglas mínimas se rechazan con mensajes específicos antes de crear la cuenta.

## Requirements *(mandatory)*

### Functional Requirements

**Autenticación**

- **FR-001**: El sistema MUST permitir registrarse con correo electrónico y contraseña.
- **FR-002**: El sistema MUST rechazar el registro si el correo tiene formato inválido, si ya está registrado (sin distinguir mayúsculas/minúsculas) o si la contraseña tiene menos de 8 caracteres.
- **FR-003**: El sistema MUST permitir iniciar sesión con correo y contraseña, y cerrar sesión.
- **FR-004**: Ante credenciales incorrectas, el sistema MUST responder con un mensaje genérico que no revele si el correo existe.
- **FR-004a**: Tras 5 intentos fallidos consecutivos de inicio de sesión para un mismo correo (exista o no), el sistema MUST bloquear el inicio de sesión de ese correo durante 15 minutos, aun con la contraseña correcta, y responder con el mensaje "Demasiados intentos fallidos. Intenta de nuevo en 15 minutos.". Un inicio de sesión exitoso reinicia el contador; al vencer el bloqueo, el contador vuelve a cero.
- **FR-005**: El sistema MUST almacenar las contraseñas de forma que no puedan recuperarse en texto plano.
- **FR-006**: La grilla de disponibilidad, la creación y cancelación de reservas y el panel "Mis Reservas" MUST requerir sesión activa; sin ella, el sistema MUST rechazar la operación como no autenticada y la interfaz MUST redirigir al inicio de sesión.
- **FR-006a**: La sesión MUST expirar tras 2 horas sin actividad del usuario; cada petición autenticada renueva ese plazo. Una sesión expirada se trata como no autenticada (FR-006).
- **FR-007**: Un usuario MUST poder ver y cancelar únicamente sus propias reservas; cualquier intento sobre reservas ajenas MUST rechazarse sin alterar datos.

**Canchas y disponibilidad**

- **FR-008**: El sistema MUST ofrecer exactamente 5 canchas fijas: Cancha Laureles, Cancha El Poblado, Cancha Belén, Cancha Robledo y Cancha Envigado. No existe forma de crear, editar ni eliminar canchas desde la aplicación.
- **FR-009**: El usuario MUST poder elegir una cancha y una fecha mediante un calendario; las fechas pasadas y las posteriores a la ventana de reserva (FR-026) MUST NOT poder seleccionarse.
- **FR-010**: Para la cancha y fecha elegidas, el sistema MUST mostrar los 15 bloques de 1 hora del horario de atención (FR-028), de 06:00–07:00 a 20:00–21:00, y ningún bloque fuera de ese horario.
- **FR-011**: Cada bloque MUST mostrarse claramente como "Disponible" o "Reservado"; los bloques cuya hora de inicio ya pasó MUST mostrarse como no seleccionables.
- **FR-012**: La grilla MUST NOT revelar la identidad de quien reservó un bloque.

**Creación de reservas**

- **FR-013**: El usuario MUST poder seleccionar un bloque "Disponible" y confirmarlo explícitamente para crear la reserva.
- **FR-014**: Cada reserva MUST cubrir exactamente un bloque entero de 1 hora que empieza en hora en punto, dentro del horario de atención (FR-028), en una de las 5 canchas.
- **FR-015**: Al confirmar, el sistema MUST volver a verificar que el bloque sigue libre y crear la reserva como una sola operación indivisible, de modo que dos reservas vigentes de la misma cancha nunca coincidan en el mismo bloque, ni siquiera ante confirmaciones simultáneas.
- **FR-016**: Si el bloque ya fue tomado, el sistema MUST rechazar la reserva como conflicto con el mensaje "La cancha ya fue reservada en este horario" y mostrar la disponibilidad actualizada.
- **FR-017**: El sistema MUST rechazar reservas cuyo bloque ya haya iniciado, validándolo en el servidor y no solo en la interfaz.
- **FR-018**: Un usuario MUST NOT tener más de 2 reservas activas a la vez, en cualquier combinación de canchas y horarios (consecutivas o no), siempre que no coincidan en fecha y hora (ver FR-027). Una reserva es "activa" desde que se crea hasta que llega su hora de fin, salvo que se cancele. Un intento que supere el máximo MUST rechazarse con un mensaje amigable, validándolo en el servidor y de forma indivisible junto con la creación de la reserva.
- **FR-019**: Toda validación de entrada (cancha, fecha, hora, pertenencia) MUST hacerse en el servidor; la validación en la interfaz es complementaria.
- **FR-020**: Los errores MUST mostrarse al usuario como mensajes amigables en español, sin detalles técnicos.

**Mis Reservas**

- **FR-021**: El usuario MUST contar con un panel "Mis Reservas" con dos secciones: "Próximas" (reservas que aún no han iniciado o están en curso) e "Historial" (reservas ya terminadas).
- **FR-022**: Cada ítem MUST mostrar el nombre de la cancha, la fecha y el horario del bloque (ej. "Cancha Belén — 20/12/2026 — 14:00–15:00").
- **FR-023**: El usuario MUST poder cancelar una reserva que aún no ha iniciado, previa confirmación explícita; al cancelarse, el bloque MUST quedar disponible de inmediato para cualquier usuario.
- **FR-024**: Las reservas ya iniciadas o terminadas MUST NOT poder cancelarse.
- **FR-025**: Las reservas canceladas MUST dejar de mostrarse en el panel y MUST NOT contar como reserva activa.

**Alcance de fechas**

- **FR-026**: El usuario MUST poder reservar solo dentro de una ventana de 7 días: hoy y los 6 días siguientes (hora de Colombia). El servidor MUST rechazar como petición inválida cualquier reserva fuera de esa ventana, con un mensaje amigable.

**Horario de atención**

- **FR-028**: El horario de atención MUST ser de 06:00 a 21:00 (hora de Colombia), todos los días: los bloques reservables empiezan entre las 06:00 y las 20:00. El servidor MUST rechazar como petición inválida, con un mensaje amigable, cualquier reserva cuyo bloque empiece fuera de ese rango.

**Solapamiento por usuario**

- **FR-027**: Un usuario MUST NOT tener dos reservas activas en la misma fecha y hora de inicio, aunque sean en canchas distintas. El servidor MUST rechazar el intento con el mensaje "Ya tienes una reserva en este horario", validándolo de forma indivisible junto con la creación de la reserva.

### Key Entities

- **Usuario**: Persona registrada que reserva canchas. Atributos: correo electrónico (único), credencial de contraseña protegida, fecha de registro.
- **Cancha**: Una de las 5 canchas fijas del club. Atributos: identificador, nombre. Catálogo inmutable.
- **Reserva**: Ocupación de una cancha durante un bloque de 1 hora por un usuario. Atributos: usuario, cancha, fecha, hora de inicio (en punto, entre las 06:00 y las 20:00 según el horario de atención, FR-028; la hora de fin es inicio + 1 h), estado (vigente / cancelada), fecha de creación. Restricciones: no puede haber dos reservas vigentes para la misma cancha, fecha y hora; un usuario no puede tener más de 2 reservas activas ni dos reservas vigentes en la misma fecha y hora (en cualquier cancha).
- **Bloque horario**: Concepto derivado (no almacenado) que representa una hora entera de un día para una cancha, solo dentro del horario de atención (15 bloques, de 06:00–07:00 a 20:00–21:00, FR-028); su estado (Disponible / Reservado) y si es seleccionable (no lo es si ya está reservado o si su hora de inicio ya llegó) se calculan a partir de las reservas y la hora actual.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Cero reservas duplicadas: en una prueba con al menos 20 confirmaciones simultáneas sobre el mismo bloque, exactamente una tiene éxito y las demás reciben el mensaje de conflicto.
- **SC-002**: Un usuario nuevo completa registro y primera reserva en menos de 3 minutos.
- **SC-003**: Un usuario con sesión activa ve la disponibilidad de una cancha y fecha en menos de 2 segundos tras seleccionarla.
- **SC-004**: El 90 % de los usuarios de prueba identifica correctamente, en su primer intento, qué bloques están disponibles y cuáles reservados.
- **SC-005**: El 100 % de los intentos de reservar en el pasado, fuera de la ventana de 7 días, por encima del máximo de 2 reservas activas, fuera del horario de atención, en un horario donde el usuario ya tiene otra reserva, sin sesión, con un correo bloqueado por intentos fallidos, sobre canchas inexistentes o sobre reservas ajenas es rechazado sin alterar datos.
- **SC-006**: Un usuario cancela una reserva futura en menos de 30 segundos, y el bloque aparece como "Disponible" para otros usuarios en su siguiente consulta.
- **SC-007**: Ningún mensaje de error mostrado al usuario contiene detalles técnicos internos.

## Assumptions

- Todas las canchas están en Medellín y área metropolitana; todas las fechas y horas se interpretan en la zona horaria de Colombia (UTC−5, sin horario de verano).
- Todas las canchas comparten el mismo horario de atención, de 06:00 a 21:00, todos los días; no hay días bloqueados ni horarios distintos por cancha en esta iteración.
- Sin sesión, una persona puede ver como máximo el nombre de las 5 canchas y las pantallas de registro/inicio de sesión; la grilla de disponibilidad requiere sesión.
- No hay verificación de correo ni recuperación de contraseña en esta iteración (no hay notificaciones externas).
- Las reservas canceladas no se muestran en el historial; el historial solo contiene reservas que llegaron a realizarse.
- El pago se gestiona presencialmente en el club; no se registra estado de pago.
- Fuera de alcance: pasarela de pagos, panel de administración de canchas, notificaciones (correo, SMS, WhatsApp) y reservas de más de 1 hora en una sola acción.
