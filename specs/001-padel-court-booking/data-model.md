# Data Model: Reserva de Canchas de Pádel

**Feature**: `001-padel-court-booking` | **Fecha**: 2026-12-19 | **Plan**: [plan.md](./plan.md)

Almacenamiento: SQLite (`db/padel.db`). El esquema vive en `db/schema.sql` y se aplica al arrancar con `CREATE TABLE IF NOT EXISTS`. Todas las fechas y horas de negocio están en **hora de Colombia (UTC−5)**. Las marcas técnicas (`created_at`, `last_activity_at`, `locked_until`) se guardan en **milisegundos UTC** (`INTEGER`).

```text
users 1 ──── * reservations * ──── 1 courts
users 1 ──── * sessions
login_attempts   (sin FK: se indexa por correo, exista o no la cuenta)
```

---

## users (Usuario)

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `email` | TEXT NOT NULL UNIQUE COLLATE NOCASE | Se guarda normalizado (`trim().toLowerCase()`), con formato válido y ≤ 254 caracteres (FR-002) |
| `password_hash` | TEXT NOT NULL | `scrypt$<salt_hex>$<hash_hex>`; nunca texto plano (FR-005) |
| `created_at` | INTEGER NOT NULL | ms UTC |

**Validación (servidor)**: correo con formato válido; contraseña de 8 a 128 caracteres; correo no registrado (409 `EMAIL_TAKEN`).

## courts (Cancha)

Catálogo **inmutable** de 5 filas, sembrado con `INSERT OR IGNORE` al arrancar a partir de la constante `COURTS` del backend (Principio I). No hay endpoints de escritura.

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | TEXT PK | Uno de: `laureles`, `el-poblado`, `belen`, `robledo`, `envigado` |
| `name` | TEXT NOT NULL | `Cancha Laureles`, `Cancha El Poblado`, `Cancha Belén`, `Cancha Robledo`, `Cancha Envigado` |

## reservations (Reserva)

| Columna | Tipo | Reglas |
|---|---|---|
| `id` | INTEGER PK AUTOINCREMENT | |
| `user_id` | INTEGER NOT NULL FK → users.id | |
| `court_id` | TEXT NOT NULL FK → courts.id | Debe ser del catálogo (FR-008, 400 si no) |
| `date` | TEXT NOT NULL | `YYYY-MM-DD`, en hora de Colombia, dentro de la ventana de 7 días al crearse (FR-026) |
| `start_hour` | INTEGER NOT NULL CHECK (start_hour BETWEEN 0 AND 23) | Bloque entero en hora en punto (FR-014). Al crearse, además debe estar entre 6 y 20 (horario de atención, FR-028; se valida en el servidor, el CHECK de la base se mantiene en 0–23 para no migrar la tabla); el fin es `start_hour + 1` |
| `status` | TEXT NOT NULL CHECK (status IN ('vigente','cancelada')) DEFAULT 'vigente' | |
| `created_at` | INTEGER NOT NULL | ms UTC |
| `cancelled_at` | INTEGER NULL | ms UTC, solo si `status = 'cancelada'` |

**Índices**:

- `ux_reservations_slot`: `UNIQUE (court_id, date, start_hour) WHERE status = 'vigente'`. Impide la doble reserva (Principio II, FR-015).
- `ux_reservations_user_slot`: `UNIQUE (user_id, date, start_hour) WHERE status = 'vigente'`. Impide que un usuario tenga dos reservas a la misma hora (FR-027).
- `ix_reservations_user`: `(user_id, status, date, start_hour)`. Sirve para "Mis Reservas" y el conteo de activas.

**Reglas derivadas** (calculadas con `now` en hora de Colombia, ver `research.md` R3):

| Concepto | Definición |
|---|---|
| **Iniciada** | `now ≥ inicio(date, start_hour)` |
| **Activa** (cuenta para el máximo de 2, FR-018) | `status = 'vigente'` y `now < fin(date, start_hour)` |
| **Próxima** (FR-021) | Activa (incluye las que están en curso) |
| **Historial** (FR-021) | `status = 'vigente'` y `now ≥ fin` |
| **Cancelable** (FR-023, FR-024) | `status = 'vigente'` y no iniciada |
| **Visible en "Mis Reservas"** | `status = 'vigente'` (las canceladas no se muestran, FR-025) |

### Transiciones de estado

```text
              crear (transacción IMMEDIATE, ver R1/R2)
   (nada) ─────────────────────────────────────────► vigente
                                                        │
              cancelar  [dueño ∧ now < inicio]          │
   cancelada ◄──────────────────────────────────────────┤
   (terminal; libera el bloque y el cupo)               │
                                                        │ el tiempo avanza (no se guarda)
                                                        ▼
                              vigente·en curso (inicio ≤ now < fin): activa, no cancelable
                                                        │
                                                        ▼
                              vigente·terminada (now ≥ fin): historial, no activa
```

"En curso" y "terminada" **no se guardan**: se derivan de `now` y no hacen falta procesos en segundo plano.

**Restricciones al crear** (en este orden, dentro de una sola transacción `IMMEDIATE`):

1. No existe una reserva `vigente` con el mismo `(court_id, date, start_hour)`. Si existe → 409 `SLOT_TAKEN`.
2. El usuario no tiene una reserva `vigente` con el mismo `(date, start_hour)`. Si la tiene → 409 `USER_OVERLAP`.
3. El usuario tiene menos de 2 reservas activas. Si no → 409 `MAX_ACTIVE`.

## sessions (Sesión)

| Columna | Tipo | Reglas |
|---|---|---|
| `token_hash` | TEXT PK | SHA-256 en hex del token de la cookie `sid` |
| `user_id` | INTEGER NOT NULL FK → users.id ON DELETE CASCADE | |
| `created_at` | INTEGER NOT NULL | ms UTC |
| `last_activity_at` | INTEGER NOT NULL | ms UTC; se actualiza en cada petición autenticada |

**Regla (FR-006a)**: la sesión es válida si `now − last_activity_at < 7 200 000` ms (2 h). Si no lo es, se borra la fila y la petición responde 401. Cerrar sesión borra la fila.

## login_attempts (Intentos de inicio de sesión)

| Columna | Tipo | Reglas |
|---|---|---|
| `email` | TEXT PK | Correo normalizado; puede no corresponder a ningún usuario |
| `failed_count` | INTEGER NOT NULL DEFAULT 0 | Fallos consecutivos |
| `locked_until` | INTEGER NULL | ms UTC |

**Reglas (FR-004a)**:

- Si `locked_until > now`, responde 429 sin evaluar la contraseña.
- Si `locked_until ≤ now` (bloqueo vencido), el contador se reinicia a 0 antes de evaluar.
- Si el inicio falla, `failed_count += 1`. Al llegar a 5 se fija `locked_until = now + 900 000` ms (15 min) y se responde 429.
- Si el inicio tiene éxito, se borra la fila.
- En cada intento se borran todas las filas con `locked_until ≤ now` (equivale a reiniciar los bloqueos vencidos).

## Bloque horario (derivado, no se guarda)

Se calcula para `(courtId, date)` con las reservas `vigente` de esa cancha y fecha, solo para los 15 bloques del horario de atención:

| Campo | Valor |
|---|---|
| `startHour` | 6–20 (horario de atención, FR-028) |
| `label` | `"HH:00–HH+1:00"` (el primero es `"06:00–07:00"` y el último `"20:00–21:00"`) |
| `status` | `"disponible"` \| `"reservado"` (FR-011) |
| `selectable` | `status = "disponible"` y el bloque no ha iniciado |

Nunca incluye datos del usuario que reservó (FR-012).
