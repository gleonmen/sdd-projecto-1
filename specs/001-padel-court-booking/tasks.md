---

description: "Lista de tareas de implementación: Reserva de Canchas de Pádel"
---

# Tasks: Reserva de Canchas de Pádel

**Input**: Documentos de diseño en `specs/001-padel-court-booking/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md

**Tests**: Se incluyen. SC-001 exige una prueba de concurrencia, SC-005 exige rechazar el 100 % de las peticiones inválidas, y el plan define los archivos de prueba. En cada historia, las pruebas se escriben primero y deben FALLAR antes de implementar.

**Organization**: Tareas agrupadas por historia de usuario. Cada historia se puede implementar y probar por separado.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Se puede hacer en paralelo (archivos distintos, sin dependencias pendientes)
- **[Story]**: Historia de usuario (US1–US4 de spec.md)

## Path Conventions

Aplicación web con estructura plana (Principio IV): `backend/src/`, `backend/tests/`, `frontend/src/`, `frontend/tests/`, `db/`.

Documentos de referencia, citados por nombre en las tareas:

- **contrato**: `contracts/api.md`, con endpoints, cuerpos y el catálogo de errores (`code` + `message`).
- **modelo**: `data-model.md`, con tablas, campos (`Entidad.campo`), índices y reglas derivadas.
- **research**: `research.md`, con las decisiones R1–R12.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicializar los proyectos y sus dependencias.

- [X] T001 Crear `package.json` raíz con `"private": true`, `"workspaces": ["backend", "frontend"]` y scripts `dev` (levanta backend y frontend a la vez con `npm run dev -w backend & npm run dev -w frontend`; funciona en macOS y Linux, en Windows usar WSL o dos terminales), `test` (`npm test --workspaces`; npm 12 no acepta `-ws`). Crear `.gitignore` con `node_modules/`, `dist/`, `db/padel.db*`. Archivos: package.json, .gitignore
- [X] T002 [P] Inicializar el backend: `backend/package.json` (`"type": "module"`; dependencias `express@5` y `better-sqlite3@12`; dependencias de desarrollo `typescript`, `tsx`, `vitest`, `supertest`, `@types/express`, `@types/better-sqlite3`, `@types/supertest`, `@types/node`; scripts `dev: tsx watch src/server.ts`, `test: vitest run`, `test:concurrency: vitest run tests/concurrency.test.ts`) y `backend/tsconfig.json` (`strict`, `module`/`moduleResolution` `NodeNext`, `target` ES2023). Archivos: backend/package.json, backend/tsconfig.json
- [X] T003 [P] Inicializar el frontend con Vite, React 19 y TypeScript: `frontend/package.json` (dependencias `react`, `react-dom`, `react-router`; dependencias de desarrollo `vite`, `@vitejs/plugin-react`, `tailwindcss@4`, `@tailwindcss/vite`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/user-event`, `@types/react`, `@types/react-dom`), `frontend/vite.config.ts` (plugins de React y Tailwind, `server.proxy` de `/api` a `http://localhost:3000`, `test.environment: 'jsdom'`), `frontend/tsconfig.json`, `frontend/index.html` (`lang="es"`), `frontend/src/main.tsx` y `frontend/src/index.css` (`@import "tailwindcss";`). Archivos: frontend/package.json, frontend/vite.config.ts, frontend/tsconfig.json, frontend/index.html, frontend/src/main.tsx, frontend/src/index.css

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Base de datos, tiempo, errores, sesiones, servidor y esqueleto del frontend, que todas las historias necesitan.

**⚠️ CRITICAL**: Ninguna historia puede empezar hasta terminar esta fase.

### Backend

- [X] T004 Escribir el esquema SQLite en `db/schema.sql` con `CREATE TABLE IF NOT EXISTS` y `CREATE [UNIQUE] INDEX IF NOT EXISTS`, según el modelo. Tablas y campos: `users` (`users.id`, `users.email`, `users.password_hash`, `users.created_at`); `courts` (`courts.id`, `courts.name`); `reservations` (`reservations.id`, `reservations.user_id`, `reservations.court_id`, `reservations.date`, `reservations.start_hour`, `reservations.status`, `reservations.created_at`, `reservations.cancelled_at`), con los índices `ux_reservations_slot`, `ux_reservations_user_slot` e `ix_reservations_user`; `sessions` (`sessions.token_hash`, `sessions.user_id`, `sessions.created_at`, `sessions.last_activity_at`); `login_attempts` (`login_attempts.email`, `login_attempts.failed_count`, `login_attempts.locked_until`). Archivo: db/schema.sql
- [X] T005 [P] Crear `AppError` (`status`, `code`, `message`) y un catálogo `ERRORS` con cada `code` y su `message` exactamente como en la tabla "Formato de error" del contrato, más una función `toErrorBody(err)` que devuelve `{ error: { code, message } }`. Archivo: backend/src/errors.ts
- [X] T006 [P] Definir la constante `COURTS` (los 5 pares `courts.id`/`courts.name` del modelo, con `Cancha Belén` acentuado) y `isCourtId(value)`. Exportar el tipo `CourtId`. Archivo: backend/src/courts.ts
- [X] T007 [P] Implementar las funciones puras de tiempo de research R3, con desfase fijo de −5 h y sin librerías: `nowInBogota()`, `todayInBogota()`, `bookingWindow()` (7 fechas `YYYY-MM-DD`), `isInWindow(date)`, `blockStartUtc(date, startHour)`, `blockEndUtc(date, startHour)`, `hasStarted(date, startHour)`, `hasEnded(date, startHour)`, `blockLabel(startHour)` (`"23:00–24:00"` para el último bloque). Todas leen `Date.now()`. Archivo: backend/src/time.ts
- [X] T008 [P] Probar `time.ts` con `vi.setSystemTime`: cambio de día en Bogotá a las 05:00 UTC, ventana de 7 días, que `blockEndUtc` del bloque 23 caiga a las 00:00 del día siguiente, `hasStarted` a las 14:20 para el bloque 14 (caso borde "bloque en curso") y etiquetas. Archivo: backend/tests/time.test.ts
- [X] T009 [P] Implementar validadores puros que lanzan `AppError` 400 según el contrato. `parseEmail` normaliza con `trim().toLowerCase()`, valida formato y longitud de `users.email` y lanza `INVALID_EMAIL`. `parsePassword` aplica 8–128 caracteres (research R7) y lanza `WEAK_PASSWORD`. `parseCourtId` acepta `reservations.court_id` del catálogo. `parseDate` acepta `reservations.date` en `YYYY-MM-DD` y comprueba que sea una fecha real. `parseStartHour` acepta `reservations.start_hour` como entero 0–23 (rechaza `14.5` y `"14"`). `parseId` acepta un entero positivo. Los tres últimos lanzan `INVALID_REQUEST`. Archivo: backend/src/validation.ts
- [X] T010 Implementar la conexión: `openDb(path = process.env.PADEL_DB_PATH ?? '<repo>/db/padel.db')` aplica los pragmas `journal_mode=WAL`, `busy_timeout=5000` y `foreign_keys=ON`, ejecuta `db/schema.sql` y siembra `COURTS` con `INSERT OR IGNORE`. Exportar también un `db` por defecto para el servidor. Depende de T004 y T006. Archivo: backend/src/db.ts
- [X] T011 Implementar el núcleo de sesiones de research R5 en `auth.ts`. Debe incluir:
  - `parseCookies(header)`.
  - `createSession(db, userId, res)`: token de 32 bytes, guarda su SHA-256 en `sessions.token_hash` con `sessions.user_id`, `sessions.created_at` y `sessions.last_activity_at`, y fija la cookie `sid` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` si `NODE_ENV=production`).
  - `destroySession(db, req, res)`.
  - El *middleware* `requireSession`: valida la sesión con la regla de 2 h de inactividad de `sessions.last_activity_at` (FR-006a), renueva `last_activity_at`, borra las sesiones expiradas, pone `req.user = { id, email }` y, si no hay sesión válida, lanza `AppError` 401 `UNAUTHENTICATED`.
  Depende de T010. Archivo: backend/src/auth.ts
- [X] T012 Crear `createApp(db)` y el arranque en el puerto `PORT ?? 3000`. Debe incluir:
  - `express.json()`, y rechazar con 400 `INVALID_REQUEST` los `POST` sin `Content-Type: application/json`.
  - `GET /api/courts` pública, que devuelve `{ courts: COURTS }`.
  - `GET /api/auth/me` con `requireSession`.
  - Un 400 `INVALID_REQUEST` para cualquier otra ruta `/api` (el contrato no define un código para rutas desconocidas).
  - Un *handler* final de errores: un `AppError` produce `toErrorBody`; cualquier otro error se registra con `console.error` en el servidor y responde 500 `INTERNAL`, sin detalles (Principio V).
  Solo arranca el servidor si se ejecuta como archivo principal, para que Supertest pueda importar `createApp`. Depende de T005 y T011. Archivo: backend/src/server.ts
- [X] T013 Crear utilidades de prueba:
  - `makeTestApp()`: base de datos temporal en `os.tmpdir()` + `createApp`.
  - `createUserWithSession(db, email)`: inserta el usuario directamente con SQL y crea su sesión; devuelve un `supertest.agent` con la cookie `sid`. Así US2–US4 se prueban sin depender de los endpoints de US1.
  - `insertReservation(db, {...})` para precargar reservas.
  Archivo: backend/tests/helpers.ts

### Frontend

- [X] T014 [P] Definir los tipos `Court`, `Block`, `Reservation`, `MyReservations`, `User` y `ApiError`, alineados con los cuerpos de respuesta del contrato. Archivo: frontend/src/types.ts
- [X] T015 [P] Implementar `apiFetch<T>(path, options)`. Debe:
  - Enviar y recibir JSON con `credentials: 'same-origin'`.
  - Ante un 401 `UNAUTHENTICATED` (no ante `INVALID_CREDENTIALS`), redirigir a `/login`.
  - Ante cualquier otro error, lanzar un `ApiError` con el `code` y el `message` del servidor.
  - Ante un error de red o de JSON, lanzar el mensaje genérico de `INTERNAL`. Nunca mostrar texto técnico (FR-020).
  Archivo: frontend/src/api.ts
  - Nota (corrección del PR #7): un 401 `UNAUTHENTICATED` ya no navega desde `apiFetch`; marca la sesión como cerrada (`setUser(null)`) y `RequireAuth` redirige a `/login` desde las rutas protegidas. La consulta inicial de sesión usa `authRedirect: false`, así `/login` y `/registro` no redirigen. Regresión cubierta en `frontend/tests/App.test.tsx`.
- [X] T016 [P] Crear el componente `ConfirmDialog` (props `open`, `title`, `message`, `confirmLabel`, `onConfirm` asíncrono, `onCancel`). Debe ser accesible (`role="dialog"`, `aria-modal`, foco en el botón de confirmar, Esc cancela). El botón "Confirmar" se deshabilita mientras `onConfirm` está pendiente, para evitar el doble envío. Archivo: frontend/src/components/ConfirmDialog.tsx
- [X] T017 [P] Probar `ConfirmDialog`: confirmar llama a `onConfirm` una sola vez aunque se haga doble clic; cancelar y Esc llaman a `onCancel` sin llamar a `onConfirm`. Archivo: frontend/tests/ConfirmDialog.test.tsx
- [X] T018 [P] Crear `CourtsPage`: lista las 5 canchas desde `GET /api/courts`, cada una enlazada a `/canchas/:courtId`. Archivo: frontend/src/pages/CourtsPage.tsx
- [X] T019 Crear el enrutado. `App.tsx` usa React Router con un *layout* (cabecera con enlaces "Canchas" y "Mis Reservas") y un guardia `RequireAuth` que consulta `GET /api/auth/me` y redirige a `/login` si no hay sesión. Rutas iniciales: `/` redirige a `/canchas`, y `/canchas` → `CourtsPage` protegida. Montar `<App />` en `main.tsx`. Depende de T015 y T018. Archivos: frontend/src/App.tsx, frontend/src/main.tsx

**Checkpoint**: `npm test` pasa (time, ConfirmDialog). `GET /api/courts` responde con las 5 canchas. `GET /api/auth/me` sin cookie responde 401.

---

## Phase 3: User Story 1 - Registro e inicio de sesión (Priority: P1) 🎯 MVP

**Goal**: Registro, inicio y cierre de sesión con correo y contraseña. Incluye el bloqueo tras 5 intentos fallidos y la expiración tras 2 h de inactividad.

**Independent Test**: Registrar una cuenta, cerrar sesión y volver a entrar con las mismas credenciales: se llega a "Canchas". Sin sesión, `/canchas` redirige a `/login`.

### Tests for User Story 1 ⚠️

- [X] T020 [P] [US1] Escribir las pruebas HTTP de autenticación con Supertest y `vi.setSystemTime`:
  - Registro: 201 con cookie `sid` y usuario autenticado (US1-1); duplicado con otras mayúsculas → 409 `EMAIL_TAKEN`; correo inválido → 400 `INVALID_EMAIL`; 7 caracteres → 400 `WEAK_PASSWORD`.
  - Inicio de sesión: correcto → 200; contraseña incorrecta y correo inexistente → 401 `INVALID_CREDENTIALS` con el mismo mensaje.
  - Bloqueo: 5 fallos y luego la contraseña correcta → 429 `TOO_MANY_ATTEMPTS`; lo mismo con un correo inexistente; a los 15 min se puede entrar de nuevo; un inicio exitoso reinicia el contador.
  - Una sesión abierta antes del bloqueo sigue funcionando mientras el correo está bloqueado (caso borde de la spec).
  - Sesión: cerrar sesión → 204 y luego `/me` → 401; cerrar sesión sin cookie → 204; sesión inactiva 2 h → 401; actividad a la 1 h 59 min renueva el plazo.
  - En la base, `users.password_hash` nunca contiene la contraseña.
  Archivo: backend/tests/auth.test.ts

### Implementation for User Story 1

- [X] T021 [US1] Implementar `hashPassword` y `verifyPassword` en `auth.ts` con `crypto.scrypt` y `timingSafeEqual`, en el formato de `users.password_hash` (research R4). Implementar `registerUser(db, email, password)`: usa `parseEmail`/`parsePassword`, inserta `users.email` y `users.created_at`, y convierte el error de unicidad en 409 `EMAIL_TAKEN`. Archivo: backend/src/auth.ts
- [X] T022 [US1] Implementar `loginUser(db, email, password)` en `auth.ts` con el bloqueo de research R6 y las reglas de `login_attempts.email`, `login_attempts.failed_count` y `login_attempts.locked_until` del modelo. Para correos inexistentes calcula igualmente un hash con una sal fija, así no se revela que el correo no existe. En cada intento borra las filas con `login_attempts.locked_until` vencido (research R6). Lanza 401 `INVALID_CREDENTIALS` o 429 `TOO_MANY_ATTEMPTS`. Archivo: backend/src/auth.ts
- [X] T023 [US1] Agregar las rutas `POST /api/auth/register` (201, crea la sesión), `POST /api/auth/login` (200, crea la sesión) y `POST /api/auth/logout` (204 idempotente, **sin** `requireSession`: sin sesión también responde 204), según el contrato. Depende de T021 y T022. Archivo: backend/src/server.ts
- [X] T024 [P] [US1] Crear `LoginPage`: formulario de correo y contraseña que hace `POST /api/auth/login`, muestra `message` en caso de error y navega a `/canchas` al entrar. Incluye un enlace a "Crear cuenta". Archivo: frontend/src/pages/LoginPage.tsx
- [X] T025 [P] [US1] Crear `RegisterPage`: formulario que valida en el cliente el formato del correo y el mínimo de 8 caracteres como apoyo (FR-019), hace `POST /api/auth/register`, muestra `message` del servidor y navega a `/canchas`. Archivo: frontend/src/pages/RegisterPage.tsx
- [X] T026 [US1] Conectar las rutas públicas `/login` y `/registro` en `App.tsx` (si ya hay sesión, redirigen a `/canchas`). Agregar en la cabecera el botón "Cerrar sesión", que hace `POST /api/auth/logout` y navega a `/login`. Depende de T024 y T025. Archivo: frontend/src/App.tsx

**Checkpoint**: T020 en verde. Validar US1 con la tabla de quickstart.md (pasos 1–7).

---

## Phase 4: User Story 2 - Consultar disponibilidad de una cancha (Priority: P1)

**Goal**: Elegir una cancha y un día dentro de la ventana de 7 días y ver los bloques como "Disponible" o "Reservado" (24 bloques en la versión inicial; desde la fase 8, los 15 del horario de atención).

**Independent Test**: Con reservas precargadas, los bloques ocupados aparecen como "Reservado", el resto como "Disponible" y los ya iniciados de hoy no se pueden seleccionar.

### Tests for User Story 2 ⚠️

- [X] T027 [P] [US2] Escribir las pruebas de `GET /api/courts/:courtId/availability`, usando los *helpers* de T013:
  - Devuelve 24 bloques ordenados con sus etiquetas.
  - Un bloque con reserva `vigente` de otro usuario aparece `reservado`, y la respuesta no contiene datos de usuario (FR-012).
  - Una reserva `cancelada` no ocupa el bloque.
  - Hoy a las 14:20, los bloques 0–14 vienen con `selectable: false`.
  - Hoy+7 y ayer → 400 `OUT_OF_WINDOW`; `courtId` desconocido o fecha mal formada → 400 `INVALID_REQUEST`; sin sesión → 401.
  - Con 5 reservas precargadas en el día, la respuesta tarda menos de 2 s (SC-003).
  Archivo: backend/tests/availability.test.ts

### Implementation for User Story 2

- [X] T028 [US2] Implementar `getAvailability(db, courtId, date)` en `courts.ts`. Consulta las reservas con `reservations.status = 'vigente'` para esa cancha y fecha y arma los 24 bloques derivados de la sección "Bloque horario" del modelo (`status`, `selectable` con `hasStarted`, `label` con `blockLabel`). Archivo: backend/src/courts.ts
- [X] T029 [US2] Agregar la ruta `GET /api/courts/:courtId/availability` con `requireSession`, `parseCourtId`, `parseDate` y la comprobación `isInWindow`, que responde 400 `OUT_OF_WINDOW` si la fecha está fuera. El cuerpo sigue el contrato. Archivo: backend/src/server.ts
- [X] T030 [P] [US2] Crear `DayStrip`: muestra los 7 días de la ventana (hoy + 6, calculados en hora de Colombia) como botones con día de la semana y `dd/mm`; marca el seleccionado con `aria-pressed`. No permite elegir otras fechas (FR-009). Archivo: frontend/src/components/DayStrip.tsx
- [X] T031 [P] [US2] Crear `SlotGrid`: 24 bloques con su etiqueta y el texto "Disponible" o "Reservado" (no solo color, FR-011). Los bloques con `selectable: false` quedan deshabilitados y atenuados. Llama a `onSelect(block)` solo para bloques seleccionables. Archivo: frontend/src/components/SlotGrid.tsx
- [X] T032 [P] [US2] Probar `SlotGrid`: muestra 24 bloques; los textos "Disponible" y "Reservado" corresponden a `status`; hacer clic en un bloque no seleccionable no llama a `onSelect`. Archivo: frontend/tests/SlotGrid.test.tsx
- [X] T033 [US2] Crear `CourtPage` en `/canchas/:courtId` (ruta protegida en `App.tsx`). Muestra el nombre de la cancha y `DayStrip` (hoy por defecto); al cambiar de día pide la disponibilidad y muestra `SlotGrid`. Incluye estados de carga y de error con `message`. Depende de T030 y T031. Archivos: frontend/src/pages/CourtPage.tsx, frontend/src/App.tsx

**Checkpoint**: T027 y T032 en verde. Validar US2 con quickstart.md (pasos 1–5).

---

## Phase 5: User Story 3 - Crear una reserva sin colisiones (Priority: P1)

**Goal**: Confirmar un bloque disponible con garantía de cero doble reserva, máximo 2 activas por usuario y ninguna reserva del mismo usuario a la misma hora.

**Independent Test**: Reservar un bloque: pasa a "Reservado". Con 20 intentos simultáneos sobre el mismo bloque solo uno tiene éxito.

### Tests for User Story 3 ⚠️

- [X] T034 [P] [US3] Escribir las pruebas de `POST /api/reservations`:
  - Éxito → 201 con `courtName` y `label`; el bloque queda `reservado` en la disponibilidad.
  - El mismo bloque con otro usuario → 409 `SLOT_TAKEN`.
  - Doble envío del mismo usuario → el segundo recibe 409 `SLOT_TAKEN`, no `USER_OVERLAP` (research R2).
  - 14:00 y 15:00 en Laureles → ambas 201 (US3-7); 14:00 en Laureles y 14:00 en Belén → 409 `USER_OVERLAP`; tercera reserva activa → 409 `MAX_ACTIVE`.
  - Cuando termina una reserva se libera el cupo; cancelar a mano (`status = 'cancelada'`) también lo libera.
  - Bloque ya iniciado (14:20, bloque 14) → 400 `PAST_SLOT`; hoy+7 → 400 `OUT_OF_WINDOW`; `courtId: "padel-x"` o `startHour: 14.5` → 400 `INVALID_REQUEST`; sin sesión → 401.
  - En todos los rechazos, el número de filas no cambia (SC-005).
  Archivo: backend/tests/reservations.test.ts
- [X] T035 [P] [US3] Escribir la prueba de concurrencia de SC-001 (research R11). Lanza 20 `worker_threads`, cada uno con su propia conexión (`openDb` sobre el mismo archivo temporal) y un usuario distinto, sincronizados con `SharedArrayBuffer` + `Atomics.wait`/`notify`. Para que el worker pueda cargar TypeScript, crearlo con `new Worker(new URL('./concurrencyWorker.ts', import.meta.url), { execArgv: ['--import', 'tsx'], workerData })`. Todos llaman a `createReservation` sobre el mismo bloque. Se espera 1 éxito, 19 `SLOT_TAKEN` y `COUNT(*) = 1` filas `vigente`. Archivos: backend/tests/concurrency.test.ts, backend/tests/concurrencyWorker.ts

### Implementation for User Story 3

- [X] T036 [US3] Implementar `createReservation(db, userId, { courtId, date, startHour })`, que valida en el orden de research R2.
  - Primero, fuera de la transacción: forma de la entrada con los validadores de T009 (`reservations.court_id`, `reservations.date`, `reservations.start_hour`), luego `OUT_OF_WINDOW` y luego `PAST_SLOT`.
  - Después, dentro de `db.transaction(...).immediate()` (research R1): `SLOT_TAKEN`, `USER_OVERLAP`, `MAX_ACTIVE` (conteo de activas según la regla "Activa" del modelo) y el `INSERT` de `reservations.user_id`, `reservations.court_id`, `reservations.date`, `reservations.start_hour`, `reservations.status = 'vigente'` y `reservations.created_at`.
  - Si salta `SQLITE_CONSTRAINT_UNIQUE`, se convierte en `SLOT_TAKEN` (índice `ux_reservations_slot`) o `USER_OVERLAP` (índice `ux_reservations_user_slot`).
  - Devuelve la reserva con el formato del contrato.
  Archivo: backend/src/reservations.ts
- [X] T037 [US3] Agregar la ruta `POST /api/reservations` con `requireSession`, que llama a `createReservation(db, req.user.id, req.body)` y responde 201. Depende de T036. Archivo: backend/src/server.ts
- [X] T038 [US3] Completar el flujo de reserva en `CourtPage`:
  - Seleccionar un bloque abre `ConfirmDialog` con cancha, fecha y hora.
  - Confirmar hace `POST /api/reservations`. Si sale bien, muestra "Reserva confirmada: <cancha> — dd/mm/aaaa — HH:00–HH:00" y recarga la grilla.
  - Si llega `SLOT_TAKEN`, muestra `message` y recarga la grilla. Con otros errores, muestra `message`.
  - Cancelar el diálogo no envía nada (US3-6).
  Archivo: frontend/src/pages/CourtPage.tsx

**Checkpoint**: T034 y T035 en verde (SC-001). Validar US3 con quickstart.md (pasos 1–9).

---

## Phase 6: User Story 4 - Gestionar "Mis Reservas" (Priority: P2)

**Goal**: Ver "Próximas" e "Historial" y cancelar reservas futuras con confirmación.

**Independent Test**: Con una reserva futura y varias pasadas se ven ambas listas. Cancelar la futura la quita de la lista y el bloque vuelve a "Disponible".

### Tests for User Story 4 ⚠️

- [X] T039 [P] [US4] Escribir las pruebas de "Mis Reservas" (con `insertReservation` y `vi.setSystemTime`):
  - `GET /api/reservations/mine`: `upcoming` en orden ascendente, incluida la que está en curso con `cancellable: false`; `history` en orden descendente; las canceladas no aparecen; usuario sin reservas → listas vacías; nunca aparecen reservas de otros usuarios.
  - `DELETE /api/reservations/:id`: futura propia → 204, el bloque vuelve a `disponible` y se libera el cupo (se puede crear una nueva hasta llegar a 2); ajena, inexistente o ya cancelada → 404 sin cambios; ya iniciada → 409 `ALREADY_STARTED`; sin sesión → 401.
  Archivo: backend/tests/myReservations.test.ts

### Implementation for User Story 4

- [X] T040 [US4] Implementar `listMyReservations(db, userId)` en `reservations.ts`. Clasifica las reservas con `reservations.status = 'vigente'` según las reglas "Próxima", "Historial" y "Cancelable" del modelo (usando `hasEnded` y `hasStarted`), con los órdenes de FR-021 y el formato de ítem del contrato. Archivo: backend/src/reservations.ts
- [X] T041 [US4] Implementar `cancelReservation(db, userId, id)` en `reservations.ts`, en una transacción. Si no existe, es de otro usuario o tiene `reservations.status = 'cancelada'`, lanza 404 `RESERVATION_NOT_FOUND`. Si ya inició, lanza 409 `ALREADY_STARTED`. Si no, actualiza `reservations.status = 'cancelada'` y `reservations.cancelled_at`. Archivo: backend/src/reservations.ts
- [X] T042 [US4] Agregar las rutas `GET /api/reservations/mine` y `DELETE /api/reservations/:id` (con `parseId`) protegidas por `requireSession`, según el contrato. Depende de T040 y T041. Archivo: backend/src/server.ts
- [X] T043 [P] [US4] Crear `ReservationItem`: muestra `"<courtName> — dd/mm/aaaa — <label>"` (FR-022) y el botón "Cancelar" solo si `cancellable`. Archivo: frontend/src/components/ReservationItem.tsx
- [X] T044 [US4] Crear `MyReservationsPage` en `/mis-reservas` (ruta protegida en `App.tsx`).
  - Muestra las secciones "Próximas" e "Historial".
  - Sin reservas, muestra "Aún no tienes reservas" con un enlace a `/canchas` (US4-6).
  - "Cancelar" abre `ConfirmDialog`. Confirmar hace `DELETE` y recarga la lista; desistir no cambia nada. Los errores muestran `message` (por ejemplo, "Esta reserva ya inició y no puede cancelarse").
  Depende de T043. Archivos: frontend/src/pages/MyReservationsPage.tsx, frontend/src/App.tsx

**Checkpoint**: T039 en verde. Validar US4 con quickstart.md (pasos 1–6). Las cuatro historias funcionan.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Calidad transversal y cierre.

- [X] T045 [P] Revisar la accesibilidad y la versión móvil de la grilla (SC-004). Cada bloque necesita un `aria-label` (por ejemplo, "14:00–15:00, Disponible"), foco visible, buen contraste de "Disponible" y "Reservado" y textos legibles sin color. La grilla debe ser responsiva (2 columnas en móvil, 4–6 en escritorio). Archivos: frontend/src/components/SlotGrid.tsx, frontend/src/components/DayStrip.tsx
- [X] T046 [P] Auditar los mensajes de error (SC-007). Agregar una prueba que fuerza una excepción inesperada en una ruta y comprueba que responde 500 `INTERNAL` con el mensaje genérico, sin stack trace. Revisar que ninguna página muestre `error.stack` ni textos en inglés. Archivos: backend/tests/errors.test.ts, frontend/src/api.ts
- [x] T047 Enmienda PATCH de la constitución (v1.0.1): registra 404 y 429 como códigos semánticos permitidos y corrige "Cancha Belen" a "Cancha Belén". Hecha antes de implementar, a raíz de `/speckit-analyze`. Archivo: .specify/memory/constitution.md
- [X] T048 Ejecutar `npm test` y `npm run test:concurrency -w backend`, y luego recorrer la validación manual completa de quickstart.md con dos navegadores. Registrar cualquier desvío como un cambio a `spec.md` antes de tocar el código (Principio VI). Archivo: specs/001-padel-court-booking/quickstart.md
  - Avance (2026-12-19): `npm test` (57 pruebas) y `test:concurrency` en verde; prueba de humo de la API a través del proxy de Vite en verde. Recorrido manual en navegador con dos usuarios confirmado por el usuario.

---

## Phase 8: Cambio: horario de atención 06:00–21:00 (FR-028)

**Purpose**: Aplicar la clarificación del 2026-12-19: solo se reserva de 06:00 a 21:00 (15 bloques, de 06:00–07:00 a 20:00–21:00), y la grilla muestra solo esos bloques.

**Independent Test**: La grilla trae 15 bloques (`startHour` 6–20). Una reserva con `startHour` 5 o 21 responde 400 `OUTSIDE_HOURS`, y con 6 o 20 se crea.

- [X] T049 Enmienda PATCH de la constitución a v1.0.2: el Principio II remite al horario de atención de la spec en vez de "las 24 horas del día". Archivo: .specify/memory/constitution.md
- [X] T050 Actualizar la spec (clarificación, US2, FR-010, FR-014, FR-028 nuevo, casos borde, supuestos, SC-005) y el diseño (contrato con `OUTSIDE_HOURS`, `reservations.start_hour` y "Bloque horario" en `data-model.md`, research R2/R3, plan, quickstart). Archivos: specs/001-padel-court-booking/spec.md, contracts/api.md, data-model.md, research.md, plan.md, quickstart.md
- [X] T051 Actualizar primero las pruebas, que deben fallar. Disponibilidad: 15 bloques con `startHour` 6–20 (primero `06:00–07:00`, último `20:00–21:00`); hoy a las 14:20, los bloques 6–14 no seleccionables. Reservas: `startHour` 5 y 21 → 400 `OUTSIDE_HOURS` sin cambios en la base; 6 y 20 → 201. Tiempo: `OPEN_HOURS` e `isOpenHour`. Grilla del frontend con 15 bloques. Archivos: backend/tests/availability.test.ts, backend/tests/reservations.test.ts, backend/tests/time.test.ts, frontend/tests/SlotGrid.test.tsx
- [X] T052 Agregar a `time.ts` las constantes `OPEN_HOUR = 6`, `CLOSE_HOUR = 21`, `OPEN_HOURS` (6…20) e `isOpenHour(h)` (research R3). Agregar a `errors.ts` el código `OUTSIDE_HOURS` (400) con el mensaje del contrato. Archivos: backend/src/time.ts, backend/src/errors.ts
- [X] T053 Generar en `getAvailability` solo los bloques de `OPEN_HOURS`. En `createReservation`, después de validar la forma de `reservations.start_hour` (data-model.md), rechazar con `OUTSIDE_HOURS` si `!isOpenHour(startHour)`, en el orden de research R2. Archivos: backend/src/courts.ts, backend/src/reservations.ts
- [X] T054 Ejecutar `npm test` y `npm run test:concurrency -w backend`, y revisar en el navegador que la grilla muestre de 06:00 a 21:00. Archivo: specs/001-padel-court-booking/quickstart.md
  - Avance (2026-12-19): 53 pruebas del backend, 9 del frontend y la de concurrencia en verde. Revisión en el navegador confirmada por el usuario: la grilla muestra de 06:00 a 21:00.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias.
- **Foundational (Phase 2)**: depende de Setup y BLOQUEA todas las historias. Orden interno: T004 → T010 → T011 → T012 → T013. T005–T009 y T014–T018 en paralelo. T019 después de T015 y T018.
- **US1–US4 (Phases 3–6)**: dependen solo de Foundational. Gracias a `createUserWithSession` (T013), US2–US4 se prueban sin los endpoints de US1.
- **Polish (Phase 7)**: después de las historias deseadas.

### User Story Dependencies

- **US1 (P1)**: independiente.
- **US2 (P1)**: independiente en backend. En frontend necesita el login de US1 para probarse de punta a punta a mano.
- **US3 (P1)**: el backend es independiente. T038 extiende `CourtPage` (T033), así que el frontend depende de US2.
- **US4 (P2)**: el backend es independiente (siembra reservas con `insertReservation`). Se integra con US3 de forma natural (las reservas creadas aparecen en el panel).

### Within Each User Story

- Pruebas primero (deben fallar) → lógica de backend → rutas → componentes → páginas.
- Archivos compartidos: `backend/src/server.ts` lo tocan T012, T023, T029, T037 y T042; `backend/src/auth.ts` T011, T021 y T022; `backend/src/reservations.ts` T036, T040 y T041; `frontend/src/App.tsx` T019, T026, T033 y T044. Las tareas que tocan el mismo archivo van en secuencia, nunca en [P].

### Parallel Opportunities

- Setup: T002 ∥ T003.
- Foundational: T005 ∥ T006 ∥ T007 ∥ T008 ∥ T009 ∥ T014 ∥ T015 ∥ T016 ∥ T017 ∥ T018.
- Después de Foundational, el backend de US1, US2, US3 y US4 puede avanzar en paralelo (cada historia toca su propio módulo y sus propias pruebas; las rutas en `server.ts` se agregan una por una).
- Dentro de cada historia, las tareas marcadas [P].

---

## Parallel Example: User Story 2

```bash
# Prueba de backend y componentes de frontend a la vez:
Task: "T027 [US2] Pruebas de availability en backend/tests/availability.test.ts"
Task: "T030 [US2] DayStrip en frontend/src/components/DayStrip.tsx"
Task: "T031 [US2] SlotGrid en frontend/src/components/SlotGrid.tsx"
Task: "T032 [US2] Pruebas de SlotGrid en frontend/tests/SlotGrid.test.tsx"
```

## Parallel Example: User Story 3

```bash
# Las dos suites de prueba antes de implementar createReservation:
Task: "T034 [US3] Pruebas HTTP en backend/tests/reservations.test.ts"
Task: "T035 [US3] Prueba de concurrencia en backend/tests/concurrency.test.ts + concurrencyWorker.ts"
```

---

## Implementation Strategy

### MVP First

1. Phase 1 (Setup) → Phase 2 (Foundational).
2. Phase 3 (US1): autenticación completa. **Validar** con quickstart.md.
3. El MVP con valor de producto es **US1 + US2 + US3** (las tres son P1). Sin reservar no hay producto. Después de US3, validar SC-001 y hacer una demostración.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → se puede entrar y salir.
3. US2 → se ve la disponibilidad.
4. US3 → se puede reservar sin colisiones (**primer entregable útil**).
5. US4 → se gestionan las reservas.
6. Polish → accesibilidad, auditoría de errores, validación final (la enmienda de la constitución, T047, ya está hecha).

### Parallel Team Strategy

- Todo el equipo hace Setup + Foundational.
- Después: dev A hace el backend de US1 y US3 (auth, reservations), dev B el backend de US2 y US4 (courts, mis reservas) y dev C el frontend en el orden US1 → US2 → US3 → US4.

---

## Notes

- [P] = archivos distintos y sin dependencias pendientes.
- Hacer commit al terminar cada tarea o grupo lógico; detenerse en cada checkpoint para validar.
- Toda la validación se repite en el servidor; la del cliente es solo de apoyo (FR-019).
- No agregar nada fuera de spec.md (Principio VI). Si aparece una falla lógica, detenerse y actualizar spec.md primero.

---

## Phase 9: Convergence

- [X] T055 CRITICAL: Reemplazar las clases `AppError` (backend/src/errors.ts) y `ApiError` (frontend/src/types.ts) por funciones que creen el error (`appError(code)` / `apiError(code, message, status)`) y guardas de tipo (`isAppError` / `isApiError`), actualizar sus usos en backend/src/*.ts, frontend/src/api.ts y las páginas, sin cambiar códigos, mensajes ni cuerpos del contrato, y volver a ejecutar `npm test` per Constitution IV (contradicts)
- [X] T056 Registrar la corrección del registro (PR #7) en el plan y las tareas: agregar `frontend/tests/App.test.tsx` a la estructura de plan.md y anotar en T015 que un 401 `UNAUTHENTICATED` marca la sesión como cerrada y `RequireAuth` redirige a `/login` (la consulta inicial de sesión usa `authRedirect: false`) per plan: estructura del proyecto (unrequested)
