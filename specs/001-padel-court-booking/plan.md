# Implementation Plan: Reserva de Canchas de Pádel

**Branch**: `001-padel-court-booking` | **Date**: 2026-12-19 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/001-padel-court-booking/spec.md`

## Summary

Aplicación web para reservar las 5 canchas fijas del club en bloques de 1 hora. Incluye:

- Registro e inicio de sesión con correo y contraseña. La sesión expira tras 2 h de inactividad y un correo se bloquea 15 min después de 5 intentos fallidos.
- Una grilla con los 15 bloques del horario de atención (06:00–21:00) por cancha y fecha, dentro de una ventana de 7 días.
- Creación de reservas sin colisiones, con máximo 2 activas por usuario y sin dos reservas del mismo usuario a la misma hora.
- Un panel "Mis Reservas" con "Próximas", "Historial" y cancelación.

**Enfoque técnico**: un SPA en React + Tailwind (Vite) que consume una API REST en Express sobre SQLite (`better-sqlite3`). La regla crítica, cero doble reserva, se garantiza con dos capas: una transacción `BEGIN IMMEDIATE` que comprueba e inserta, y unos índices únicos parciales en la base de datos (`research.md` R1). El tiempo de negocio se maneja en hora de Colombia con un desfase fijo de −5 h. Los estados "en curso" y "terminada" se derivan de la hora actual y no se guardan.

## Technical Context

**Language/Version**: TypeScript 7.x (`strict`) sobre Node.js 24 LTS (backend) y el navegador (frontend). Versiones exactas en `research.md` R12

**Primary Dependencies**:
- Backend: Express 5, better-sqlite3 12. Para contraseñas, sesiones y tokens se usan los módulos nativos de Node (`crypto`), sin librerías extra.
- Frontend: React 19, React Router 8, Tailwind CSS 4, Vite 8.

**Storage**: SQLite local `db/padel.db` (WAL, `busy_timeout = 5000`), esquema en `db/schema.sql`

**Testing**: Vitest 5 en ambos lados, Supertest (HTTP del backend), React Testing Library + jsdom (componentes), y `worker_threads` para la prueba de concurrencia de SC-001

**Target Platform**: Servidor Node.js (Linux/macOS) y navegadores modernos de escritorio y móvil

**Project Type**: Aplicación web (frontend SPA + backend API)

**Performance Goals**: la grilla responde en menos de 2 s (SC-003); en local el objetivo es menos de 100 ms por petición

**Constraints**:
- Cero reservas duplicadas, incluso con 20 confirmaciones simultáneas (SC-001).
- Todo el tiempo de negocio en UTC−5.
- Mensajes de error solo en español y amigables (FR-020).
- Sin dependencias que la spec no justifique.

**Scale/Scope**: un club, 5 canchas, como máximo 525 bloques reservables visibles (5 × 7 × 15), decenas o cientos de usuarios. 5 pantallas y 9 endpoints.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cumplimiento en el diseño | Estado |
|---|---|---|
| **I. Catálogo cerrado** | Constante `COURTS` con 5 IDs, sembrada en `courts`. No hay endpoints de escritura. Cualquier otro `courtId` responde 400 `INVALID_REQUEST` | ✅ |
| **II. Prevención de colisiones** | La comprobación y el `INSERT` van en una misma transacción `IMMEDIATE`, más el índice único parcial `(court_id, date, start_hour) WHERE vigente`. Un bloque ocupado responde 409 `SLOT_TAKEN`. Reloj de 24 h con bloques de 60 min en hora en punto dentro del horario de atención de la spec (06:00–21:00, FR-028), como precisa la constitución v1.0.2 | ✅ |
| **III. Autenticación obligatoria** | Un *middleware* `requireSession` protege la disponibilidad, las reservas y "Mis Reservas", y responde 401. `apiFetch` en el frontend redirige a `/login` ante un 401. Solo `GET /api/courts` (los nombres) y el registro/inicio de sesión son públicos, como dicen los supuestos de la spec | ✅ |
| **IV. Simplicidad y estructura plana** | Solo `/frontend`, `/backend` y `/db`. Módulos de funciones con SQL directo en `better-sqlite3`. Sin ORM, sin capas de repositorio o servicio, sin inyección de dependencias (el reloj se controla en las pruebas con *fake timers*). Componentes funcionales con Hooks | ✅ |
| **V. Errores amigables y HTTP semántico** | Formato de error único `{ error: { code, message } }` en español. Usa 400, 401 y 409 donde la constitución los pide y 500 genérico en un *handler* final. Usa **404** (reserva ajena o inexistente, FR-007) y **429** (bloqueo de inicio de sesión, FR-004a), permitidos expresamente desde la constitución v1.0.1 | ✅ |
| **VI. Spec como fuente de la verdad** | Cada endpoint, tabla y dependencia remite a un FR, un SC o un supuesto (ver contrato y research). No hay pagos, notificaciones ni administración | ✅ |
| **Stack** | TypeScript, React + Tailwind, Node + Express, SQLite `padel.db` + better-sqlite3. Dependencias extra justificadas: React Router (FR-006, redirección), Vite (build de React + Tailwind), las de prueba (SC-001, SC-005) | ✅ |
| **Estilo** | `camelCase` para funciones y variables, `PascalCase` para tipos y componentes. Toda la validación se repite en el backend | ✅ |

Se verificó contra la **constitución v1.0.2** (horario de atención remitido a la spec) y antes contra la v1.0.1 (enmienda del 2026-12-19, hecha a raíz de `/speckit-analyze`: ortografía "Cancha Belén", códigos 404/429 permitidos, bloques de 60 min).

**Notas**:

1. **Nombres de cancha**: el ID es `belen` (ASCII) y el nombre visible es "Cancha Belén", igual que en la constitución y la spec.
2. **Duplicado de correo → 409**: es un conflicto de recurso, coherente con la semántica de 409.

**Resultado del gate (antes de la Phase 0)**: PASA. **Revisión después de la Phase 1**: PASA. El diseño (data-model, contrato) no introduce capas, dependencias ni endpoints fuera de la spec.

## Project Structure

### Documentation (this feature)

```text
specs/001-padel-court-booking/
├── plan.md              # Este archivo
├── research.md          # Phase 0: decisiones técnicas R1–R12
├── data-model.md        # Phase 1: tablas, índices, estados
├── quickstart.md        # Phase 1: puesta en marcha y validación
├── contracts/
│   └── api.md           # Phase 1: contrato HTTP y catálogo de errores
├── checklists/
│   └── requirements.md
└── tasks.md             # Phase 2 (/speckit-tasks; no lo crea este comando)
```

### Source Code (repository root)

```text
package.json               # npm workspaces: frontend, backend; scripts dev/test
.gitignore                 # node_modules, dist, db/padel.db*

db/
├── schema.sql             # tablas, índices únicos parciales, CHECKs
└── padel.db               # generado en tiempo de ejecución (ignorado por git)

backend/
├── package.json
├── tsconfig.json
├── src/
│   ├── server.ts          # app Express, rutas, middleware de errores, arranque
│   ├── db.ts              # conexión better-sqlite3, pragmas, aplicar schema, sembrar canchas
│   ├── courts.ts          # COURTS (catálogo) y cálculo de disponibilidad
│   ├── time.ts            # hora de Bogotá, ventana de 7 días, inicio/fin de bloque
│   ├── auth.ts            # registro, login, bloqueo, scrypt, sesiones, requireSession
│   ├── reservations.ts    # createReservation (transacción), listMine, cancelReservation
│   ├── validation.ts      # validadores puros de entrada
│   └── errors.ts          # AppError, catálogo de códigos y mensajes en español
└── tests/
    ├── time.test.ts
    ├── auth.test.ts
    ├── availability.test.ts
    ├── reservations.test.ts
    ├── myReservations.test.ts
    ├── errors.test.ts        # SC-007
    ├── helpers.ts            # base temporal, usuarios con sesión
    ├── concurrency.test.ts   # SC-001 con worker_threads
    └── concurrencyWorker.ts

frontend/
├── package.json
├── vite.config.ts         # React, Tailwind, proxy /api → :3000
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx            # rutas y guardia de sesión
│   ├── api.ts             # apiFetch (JSON, 401 → /login, mensajes de error)
│   ├── session.tsx        # contexto de sesión, RequireAuth, GuestOnly, useLogout
│   ├── types.ts           # Court, Block, Reservation, ApiError
│   ├── pages/
│   │   ├── LoginPage.tsx
│   │   ├── RegisterPage.tsx
│   │   ├── CourtsPage.tsx
│   │   ├── CourtPage.tsx         # tira de 7 días + grilla + confirmación
│   │   └── MyReservationsPage.tsx
│   └── components/
│       ├── DayStrip.tsx
│       ├── SlotGrid.tsx
│       ├── ConfirmDialog.tsx
│       └── ReservationItem.tsx
└── tests/
    ├── App.test.tsx              # regresión: registro sin sesión y redirección a /login
    ├── SlotGrid.test.tsx
    └── ConfirmDialog.test.tsx
```

**Structure Decision**: es una aplicación web con la estructura plana que exige el Principio IV: `/frontend`, `/backend` y `/db` en la raíz. El único añadido es un `package.json` raíz con *npm workspaces*, para instalar y ejecutar ambos proyectos con un comando, sin lógica propia. El backend tiene un módulo por área funcional con funciones que ejecutan SQL directamente; no hay carpetas `models/`, `services/` ni `repositories/`.

## Complexity Tracking

Sin violaciones de la constitución que justificar.
