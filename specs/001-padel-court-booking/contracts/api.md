# Contrato HTTP: API de Reservas de Pádel

**Feature**: `001-padel-court-booking` | **Fecha**: 2026-12-19 | **Plan**: [../plan.md](../plan.md)

- Base: `/api`. Cuerpos en JSON (`Content-Type: application/json`). Los `POST` sin ese tipo de contenido responden 400.
- Autenticación: cookie `sid` (`HttpOnly`, `SameSite=Lax`), ver `research.md` R5. Los endpoints marcados con 🔒 responden **401** sin una sesión válida o con la sesión expirada (FR-006, FR-006a).
- Fechas en `YYYY-MM-DD` y horas como entero `startHour`, siempre en hora de Colombia. Los bloques reservables empiezan entre las 6 y las 20 (horario de atención 06:00–21:00, FR-028).

## Formato de error (todas las respuestas 4xx/5xx)

```json
{ "error": { "code": "SLOT_TAKEN", "message": "La cancha ya fue reservada en este horario" } }
```

`message` siempre está en español, es amigable y no trae detalles técnicos (FR-020, SC-007). El frontend muestra `message` tal cual. `code` sirve para la lógica del cliente (por ejemplo, refrescar la grilla ante `SLOT_TAKEN`).

| HTTP | `code` | `message` | Origen |
|---|---|---|---|
| 400 | `INVALID_REQUEST` | "La solicitud no es válida. Revisa los datos e intenta de nuevo." | Forma inválida, cancha inexistente, hora no entera (FR-014, FR-019) |
| 400 | `INVALID_EMAIL` | "Ingresa un correo electrónico válido." | FR-002 |
| 400 | `WEAK_PASSWORD` | "La contraseña debe tener al menos 8 caracteres." | FR-002 |
| 400 | `PAST_SLOT` | "No puedes reservar en un horario que ya pasó" | FR-017 |
| 400 | `OUTSIDE_HOURS` | "Solo puedes reservar entre las 06:00 y las 21:00." | FR-028 (`startHour` entero 0–23 pero fuera de 6–20) |
| 400 | `OUT_OF_WINDOW` | "Solo puedes reservar desde hoy hasta 6 días después." | FR-026 |
| 401 | `UNAUTHENTICATED` | "Tu sesión no está activa. Inicia sesión para continuar." | FR-006 |
| 401 | `INVALID_CREDENTIALS` | "Correo o contraseña incorrectos" | FR-004 |
| 404 | `RESERVATION_NOT_FOUND` | "No encontramos esa reserva." | FR-007 (ajena, inexistente o cancelada) |
| 409 | `EMAIL_TAKEN` | "Este correo ya está registrado" | US1-2 |
| 409 | `SLOT_TAKEN` | "La cancha ya fue reservada en este horario" | FR-016 |
| 409 | `USER_OVERLAP` | "Ya tienes una reserva en este horario" | FR-027 |
| 409 | `MAX_ACTIVE` | "Ya tienes 2 reservas activas, el máximo permitido. Cancela una o espera a que termine para hacer otra." | FR-018 |
| 409 | `ALREADY_STARTED` | "Esta reserva ya inició y no puede cancelarse" | FR-024, caso borde |
| 429 | `TOO_MANY_ATTEMPTS` | "Demasiados intentos fallidos. Intenta de nuevo en 15 minutos." | FR-004a |
| 500 | `INTERNAL` | "Ocurrió un error inesperado. Intenta de nuevo más tarde." | Principio V |

---

## Autenticación

### `POST /api/auth/register`

Request: `{ "email": "ana@correo.com", "password": "secreta123" }`

- **201**: `{ "user": { "id": 1, "email": "ana@correo.com" } }`, con `Set-Cookie: sid=…`. La persona queda con sesión iniciada (US1-1).
- **400** `INVALID_EMAIL` | `WEAK_PASSWORD` | `INVALID_REQUEST`
- **409** `EMAIL_TAKEN` (el correo se compara sin distinguir mayúsculas)

### `POST /api/auth/login`

Request: `{ "email": "...", "password": "..." }`

- **200**: `{ "user": { "id": 1, "email": "..." } }`, con `Set-Cookie: sid=…`
- **401** `INVALID_CREDENTIALS`: el mismo mensaje si el correo no existe o la contraseña es incorrecta.
- **429** `TOO_MANY_ATTEMPTS`: correo bloqueado, aunque la contraseña sea correcta (FR-004a).

### `POST /api/auth/logout` (pública, idempotente)

- **204**: borra la sesión si existe y limpia la cookie. Sin sesión o con la sesión expirada también responde 204; nunca 401. No usa `requireSession`.

### `GET /api/auth/me` 🔒

- **200**: `{ "user": { "id": 1, "email": "..." } }`. El frontend lo usa para saber si hay sesión.
- **401** `UNAUTHENTICATED`

## Canchas y disponibilidad

### `GET /api/courts` (pública)

Según el supuesto de la spec, sin sesión solo se ven los nombres de las canchas.

- **200**:
  ```json
  { "courts": [
    { "id": "laureles",   "name": "Cancha Laureles" },
    { "id": "el-poblado", "name": "Cancha El Poblado" },
    { "id": "belen",      "name": "Cancha Belén" },
    { "id": "robledo",    "name": "Cancha Robledo" },
    { "id": "envigado",   "name": "Cancha Envigado" }
  ] }
  ```

### `GET /api/courts/:courtId/availability?date=YYYY-MM-DD` 🔒

- **200**:
  ```json
  {
    "court": { "id": "belen", "name": "Cancha Belén" },
    "date": "2026-12-20",
    "blocks": [
      { "startHour": 6,  "label": "06:00–07:00", "status": "disponible", "selectable": true },
      { "startHour": 14, "label": "14:00–15:00", "status": "reservado",  "selectable": false },
      { "startHour": 20, "label": "20:00–21:00", "status": "disponible", "selectable": true }
    ]
  }
  ```
  Siempre trae los 15 bloques del horario de atención (`startHour` 6 a 20), ordenados (FR-010, FR-028). En la fecha de hoy, los bloques ya iniciados vienen con `selectable: false` (FR-011). Nunca incluye datos de quién reservó (FR-012).
- **400** `INVALID_REQUEST` (cancha inexistente o fecha mal formada) | `OUT_OF_WINDOW`
- **401** `UNAUTHENTICATED`

## Reservas

### `POST /api/reservations` 🔒

Request: `{ "courtId": "belen", "date": "2026-12-20", "startHour": 14 }`

Validaciones en el orden de `research.md` R2. La comprobación y la inserción son atómicas (R1).

- **201**:
  ```json
  { "reservation": { "id": 42, "courtId": "belen", "courtName": "Cancha Belén",
                     "date": "2026-12-20", "startHour": 14, "label": "14:00–15:00" } }
  ```
- **400** `INVALID_REQUEST` | `OUTSIDE_HOURS` | `PAST_SLOT` | `OUT_OF_WINDOW`
- **401** `UNAUTHENTICATED`
- **409** `SLOT_TAKEN` | `USER_OVERLAP` | `MAX_ACTIVE`. Ante `SLOT_TAKEN` el cliente vuelve a pedir la disponibilidad.

### `GET /api/reservations/mine` 🔒

- **200**:
  ```json
  {
    "upcoming": [
      { "id": 42, "courtId": "belen", "courtName": "Cancha Belén", "date": "2026-12-20",
        "startHour": 14, "label": "14:00–15:00", "cancellable": true }
    ],
    "history": [
      { "id": 7, "courtId": "robledo", "courtName": "Cancha Robledo", "date": "2026-12-15",
        "startHour": 9, "label": "09:00–10:00", "cancellable": false }
    ]
  }
  ```
  `upcoming` incluye las reservas activas (también las que están en curso, con `cancellable: false`), en orden ascendente. `history` incluye las terminadas, en orden descendente. Las canceladas no aparecen (FR-021, FR-025). El frontend da formato a la fecha como `20/12/2026` (FR-022).
- **401** `UNAUTHENTICATED`

### `DELETE /api/reservations/:id` 🔒

- **204**: la reserva queda `cancelada`; el bloque y el cupo se liberan de inmediato (FR-023).
- **404** `RESERVATION_NOT_FOUND`: no existe, es de otro usuario o ya estaba cancelada (FR-007).
- **409** `ALREADY_STARTED`: el bloque ya inició (FR-024). Se valida en el servidor en el momento de la petición.
- **401** `UNAUTHENTICATED`
