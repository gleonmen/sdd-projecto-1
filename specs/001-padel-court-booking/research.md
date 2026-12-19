# Research: Reserva de Canchas de Pádel

**Feature**: `001-padel-court-booking` | **Fecha**: 2026-12-19 | **Plan**: [plan.md](./plan.md)

El stack lo fija la constitución (TypeScript, React + Tailwind, Node + Express, SQLite con `better-sqlite3`). Esta investigación resuelve los puntos abiertos *dentro* de ese stack, con la regla de que toda dependencia adicional se justifique con un requisito de la spec.

---

## R1. Atomicidad de la reserva (Principio II, FR-015, FR-018, FR-027, SC-001)

- **Decision**: Dos capas.
  1. **Transacción `IMMEDIATE`** de `better-sqlite3` (`db.transaction(fn).immediate(...)`). Dentro de ella se hacen, en orden, las comprobaciones de bloque ocupado, reserva del mismo usuario en la misma hora y máximo de 2 activas, y después el `INSERT`. `BEGIN IMMEDIATE` toma el bloqueo de escritura al empezar, así que ninguna otra conexión puede intercalar una escritura entre la lectura y la inserción.
  2. **Índices únicos parciales** como red de seguridad en la base de datos:
     - `UNIQUE (court_id, date, start_hour) WHERE status = 'vigente'`, para que no haya doble reserva de un bloque.
     - `UNIQUE (user_id, date, start_hour) WHERE status = 'vigente'`, para FR-027.
     Si la comprobación previa fallara por un bug, el `INSERT` lanza `SQLITE_CONSTRAINT_UNIQUE` y el backend lo traduce a 409.
- **Rationale**: `better-sqlite3` es síncrono. En un solo proceso Node las peticiones ya se serializan, pero la garantía no debe depender de eso: con varias conexiones (tests con *workers*, un segundo proceso) `BEGIN IMMEDIATE` y los índices siguen impidiendo la colisión. El máximo de 2 activas no se puede expresar como índice, por eso necesita la transacción `IMMEDIATE`.
- **Alternatives considered**:
  - Solo comprobar en la aplicación, sin índice: un bug futuro reabre la doble reserva. Rechazado.
  - `BEGIN DEFERRED` (el valor por defecto): dos conexiones pueden leer "libre" a la vez y una falla al escribir con `SQLITE_BUSY` en lugar de recibir un 409 limpio. Rechazado.
  - Mutex en memoria: no protege entre procesos. Rechazado.
- **Configuración de conexión**: `journal_mode = WAL`, `busy_timeout = 5000`, `foreign_keys = ON`.

## R2. Orden de validaciones al crear una reserva

- **Decision**: (1) sesión válida → 401; (2) forma de la entrada (cancha del catálogo, fecha `YYYY-MM-DD`, `startHour` entero 0–23) → 400 `INVALID_REQUEST`; (2b) `startHour` dentro del horario de atención (6–20) → 400 `OUTSIDE_HOURS`; (3) fecha dentro de la ventana de 7 días → 400; (4) bloque no iniciado → 400; (5) dentro de la transacción: bloque ocupado → 409 `SLOT_TAKEN`; (6) el usuario ya tiene reserva a esa hora → 409 `USER_OVERLAP`; (7) ya tiene 2 activas → 409 `MAX_ACTIVE`; (8) `INSERT` → 201.
- **Rationale**: el caso borde "doble clic en Confirmar" exige que el segundo intento se rechace **por colisión**. Como el mismo usuario también choca con FR-027, `SLOT_TAKEN` debe evaluarse antes que `USER_OVERLAP`.

## R3. Zona horaria y "ahora" (FR-017, FR-026, supuesto UTC−5)

- **Decision**: Colombia no tiene horario de verano, así que se usa un desfase fijo de −5 h sin librería de zonas horarias. Un único módulo `backend/src/time.ts` expone funciones puras:
  - `nowInBogota(): { date: 'YYYY-MM-DD', hour, minute }`, derivado de `Date.now()`.
  - `blockStartUtc(date, startHour)` y `blockEndUtc(...)`, que devuelven milisegundos UTC.
  - `bookingWindow(): string[]`, con hoy y los 6 días siguientes en hora de Bogotá.
  Las reservas se guardan como `date TEXT 'YYYY-MM-DD'` + `start_hour INTEGER` en hora local de Colombia, que es justo lo que ve el usuario. El horario de atención (FR-028) vive en el mismo módulo como constantes `OPEN_HOUR = 6` y `CLOSE_HOUR = 21`, con `OPEN_HOURS` (6…20) e `isOpenHour(h)`; la disponibilidad y la validación de reservas las usan. No se modifica el esquema: el `CHECK` de `start_hour` (0–23) se mantiene y el rango 6–20 se valida en el servidor.
- **Testing**: Vitest `vi.useFakeTimers()` / `vi.setSystemTime()` controlan `Date.now()`, así que no hace falta inyectar un reloj (la constitución prohíbe la inyección de dependencias).
- **Alternatives considered**: `date-fns-tz`, `luxon` o `Temporal`. Añaden dependencias que ningún requisito justifica con un desfase fijo. Rechazados.

## R4. Contraseñas (FR-005)

- **Decision**: `crypto.scrypt` nativo de Node, con sal aleatoria de 16 bytes y clave de 64 bytes. Se guarda como `scrypt$<salt_hex>$<hash_hex>` y se compara con `crypto.timingSafeEqual`.
- **Rationale**: es un KDF robusto incluido en Node, sin dependencia nativa extra.
- **Alternatives considered**: `bcrypt` (necesita compilación nativa) y `argon2` (dependencia nativa). Ninguno aporta algo que la spec exija. Rechazados.

## R5. Sesiones (FR-003, FR-006, FR-006a)

- **Decision**: sesiones del lado del servidor guardadas en SQLite.
  - Al iniciar sesión se genera un token aleatorio de 32 bytes (`crypto.randomBytes`). El cliente lo recibe en la cookie `sid` (`HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` en producción). En la base solo se guarda su **SHA-256**.
  - Tabla `sessions(token_hash, user_id, last_activity_at)`. Cada petición autenticada valida `now - last_activity_at < 2 h` y actualiza `last_activity_at` (expiración deslizante). Una sesión expirada se borra y la petición responde 401.
  - Cerrar sesión borra la fila y limpia la cookie.
  - La cookie se lee con una función propia de unas 10 líneas que parsea `req.headers.cookie`, sin `cookie-parser`. Se escribe con `res.cookie` de Express.
- **Rationale**: cerrar sesión es inmediato y real (FR-003, US1-6) y la expiración por inactividad se aplica exactamente. Sin dependencias extra.
- **Alternatives considered**:
  - `express-session`: añade una dependencia y un *store* para SQLite. Rechazado.
  - JWT: no permite cerrar sesión de verdad ni hacer expiración deslizante sin estado en el servidor. Rechazado.
- **CSRF**: `SameSite=Lax` más una API que solo acepta `application/json` en los `POST` bloquea el envío de formularios entre sitios (un `DELETE` no se puede enviar desde un formulario HTML). No se añaden tokens CSRF.

## R6. Bloqueo por intentos fallidos (FR-004a)

- **Decision**: tabla `login_attempts(email PRIMARY KEY, failed_count, locked_until)`, indexada por el **correo normalizado**, exista o no la cuenta.
  - Si `locked_until > now`, responde **429** con el mensaje de bloqueo **sin comprobar la contraseña**.
  - Si hay un bloqueo vencido, el contador se reinicia a 0 antes de evaluar.
  - Si el inicio falla, se hace `failed_count += 1`. Al llegar a 5 se fija `locked_until = now + 15 min` y esa misma respuesta ya es 429.
  - Si el inicio tiene éxito, se borra la fila.
  - Limpieza: en cada intento se borran **todas** las filas con `locked_until ≤ now`. Es equivalente a la regla de FR-004a (un bloqueo vencido vuelve el contador a cero) y evita acumular correos inventados ya bloqueados. Las filas con menos de 5 fallos se conservan, porque borrarlas por antigüedad cambiaría la regla de "5 fallos consecutivos" de la spec. Ese crecimiento residual se acepta en esta iteración.
  - Para no revelar si el correo existe (FR-004), cuando el correo no existe se calcula igualmente un hash scrypt contra una sal fija, así el tiempo de respuesta es similar.
- **Código HTTP**: **429 Too Many Requests**, permitido por el Principio V desde la constitución v1.0.1.
- **Alternatives considered**:
  - Límite por IP: descartado en la clarificación (opción C).
  - Guardar los contadores en memoria: se pierden al reiniciar el proceso. Rechazado.

## R7. Normalización del correo (FR-002, pendiente menor de la clarificación)

- **Decision**: `email.trim().toLowerCase()` antes de guardar, buscar e indexar `login_attempts`. La columna lleva `UNIQUE COLLATE NOCASE` como respaldo. El inicio de sesión también ignora mayúsculas, por coherencia con FR-002.
- **Validación de formato**: una expresión regular simple (`^[^\s@]+@[^\s@]+\.[^\s@]+$`) con longitud máxima de 254 caracteres. La contraseña debe tener entre 8 y 128 caracteres; el máximo evita abusar del costo de scrypt.

## R8. Identificadores y nombres de cancha (Principio I, inconsistencia "Belén")

- **Decision**: IDs estables en ASCII (`laureles`, `el-poblado`, `belen`, `robledo`, `envigado`) y nombres visibles en español correcto (`Cancha Belén`, como dice la spec). El catálogo es una **constante en el código del backend**, sembrada también en la tabla `courts` para tener la clave foránea. Cualquier otro `courtId` responde 400.
- **Rationale**: el identificador en ASCII es estable en URLs y el nombre visible "Cancha Belén" coincide con la spec y la constitución v1.0.1. El catálogo sigue cerrado y no hay endpoints para escribir canchas.
- La constitución v1.0.1 ya usa "Cancha Belén".

## R9. Respuesta ante reservas ajenas (FR-007, US4-5)

- **Decision**: cancelar (`DELETE`) una reserva que no existe, que es de otro usuario o que ya está cancelada responde **404** con el mismo mensaje en los tres casos.
- **Rationale**: no revela que la reserva existe y no altera datos. No hay endpoint para ver una reserva ajena; "Mis Reservas" siempre filtra por la sesión.

## R10. Frontend: enrutado, calendario y estado

- **Decision**:
  - **Vite** como herramienta de build y servidor de desarrollo, con *proxy* de `/api` al backend. Así todo queda en el mismo origen y la cookie funciona sin CORS.
  - **React Router** para las pantallas (`/login`, `/registro`, `/canchas`, `/canchas/:courtId`, `/mis-reservas`) y la redirección al inicio de sesión (FR-006). Esa redirección justifica la dependencia.
  - **Calendario**: una tira de 7 días (hoy + 6) generada con `Date`. Así es imposible elegir fechas fuera de la ventana (FR-009) sin librería de calendario.
  - **Estado**: `useState`/`useEffect` y un `fetch` envuelto en una función `apiFetch` que ante un 401 redirige a `/login`. Sin Redux ni React Query.
  - **Tailwind CSS v4** con el plugin de Vite.
- **Alternatives considered**:
  - Librería de calendario (`react-day-picker`): es más de lo que pide una ventana de 7 días. Rechazado.
  - Enrutado con estado manual: el *deep linking* y la redirección quedan frágiles. Rechazado.

## R11. Pruebas

- **Decision**: **Vitest** en backend y frontend. **Supertest** para las pruebas HTTP del backend contra una base SQLite temporal por archivo de prueba. **React Testing Library** con `jsdom` para los componentes clave (grilla, diálogo de confirmación).
- **Prueba de concurrencia (SC-001)**: 20 `worker_threads`, cada uno con **su propia conexión** `better-sqlite3` al mismo archivo, llaman a la misma función `createReservation` sobre el mismo bloque con usuarios distintos y arrancan juntos con una barrera (`Atomics.wait`). Se espera exactamente 1 éxito y 19 `SLOT_TAKEN`, y en la base debe quedar `COUNT(*) = 1`. Esto prueba la atomicidad real entre conexiones, cosa que 20 peticiones HTTP a un solo proceso síncrono no demostrarían.
- **Alternatives considered**: Jest (más configuración con ESM y TypeScript). Rechazado.

## R12. Versiones

Versiones instaladas en la implementación (npm resolvió las últimas estables; las del plan original eran una versión mayor más antiguas en TypeScript, React Router, Vite y Vitest, sin impacto en el diseño):

| Componente | Versión |
|---|---|
| Node.js | 24 LTS (probado con 24.18) |
| TypeScript | 7.1 (`strict: true`) |
| Express | 5.3 (propaga los errores de los *handlers* `async`) |
| better-sqlite3 | 12.11 (SQLite 3.53) |
| React | 19.3 |
| React Router | 8.5 |
| Vite | 8.4 |
| Tailwind CSS | 4.3 |
| Vitest | 5.1 |
| tsx (dev del backend y workers de prueba) | 4.23 |

npm 12 bloquea por defecto los scripts de instalación: `better-sqlite3` (binario nativo) y `esbuild` (lo usan Vite y tsx) quedan aprobados en `allowScripts` del `package.json` raíz.

Todas las incógnitas del Technical Context quedan resueltas. No queda ningún NEEDS CLARIFICATION.
