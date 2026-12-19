# Quickstart y validación: Reserva de Canchas de Pádel

**Feature**: `001-padel-court-booking` | **Plan**: [plan.md](./plan.md) | **Contrato**: [contracts/api.md](./contracts/api.md) | **Modelo**: [data-model.md](./data-model.md)

Guía para levantar la aplicación y comprobar de punta a punta que cumple la spec. Los comandos dependen de los scripts que se definan en la implementación (ver "Estructura" en el plan).

## Prerrequisitos

- Node.js 24 LTS y npm 11 o superior.
- Toolchain de compilación nativa para `better-sqlite3` (en macOS: `xcode-select --install`), solo si no hay binario precompilado.

## Puesta en marcha

```bash
npm install                 # instala los workspaces frontend/ y backend/
                            # (better-sqlite3 y esbuild ya están aprobados en allowScripts)
npm run dev                 # backend en :3000 y frontend (Vite) en :5173, con proxy de /api
```

- Abrir `http://localhost:5173`.
- El backend crea `db/padel.db` y aplica `db/schema.sql` si no existen, y siembra las 5 canchas.
- Para reiniciar los datos: detener la aplicación y borrar `db/padel.db`.

## Pruebas automatizadas

```bash
npm test                    # Vitest en backend y frontend
npm run test:concurrency -w backend   # SC-001: 20 workers sobre el mismo bloque
```

Resultado esperado: todo en verde. La prueba de concurrencia debe reportar **1 éxito, 19 `SLOT_TAKEN` y 1 fila en la base**.

## Validación manual por historia

Con dos navegadores (o una ventana normal y otra privada) se simulan dos usuarios. Para los casos que dependen de la hora, usar las pruebas con `vi.setSystemTime` o elegir bloques cercanos a la hora actual.

### US1: Registro e inicio de sesión

| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Registrarse con `ana@correo.com` / `secreta123` | Entra a "Canchas" con sesión iniciada |
| 2 | Registrarse de nuevo con `ANA@correo.com` | "Este correo ya está registrado" |
| 3 | Registrarse con la contraseña `1234567` | Mensaje de contraseña mínima |
| 4 | Cerrar sesión y abrir `/canchas/belen` | Redirige a `/login` |
| 5 | Iniciar sesión con una contraseña incorrecta | "Correo o contraseña incorrectos" |
| 6 | Fallar 5 veces seguidas y luego usar la contraseña correcta | "Demasiados intentos fallidos. Intenta de nuevo en 15 minutos." |
| 7 | Repetir el paso 6 con un correo **no registrado** | El mismo comportamiento (no revela si el correo existe) |

### US2: Disponibilidad

| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Abrir "Canchas" | Exactamente las 5 canchas con sus nombres |
| 2 | Elegir "Cancha Belén" | Tira de 7 días (hoy + 6) y grilla de 15 bloques, de 06:00–07:00 a 20:00–21:00 |
| 3 | Revisar los bloques de hoy anteriores a la hora actual | No seleccionables |
| 4 | Pedir `GET /api/courts/belen/availability?date=<hoy+7>` | 400 `OUT_OF_WINDOW` |
| 5 | Con una reserva de otro usuario | El bloque aparece como "Reservado", sin datos de quién reservó |

### US3: Crear reserva

| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Elegir un bloque futuro "Disponible" y confirmar | Mensaje de éxito con cancha, fecha y hora; el bloque pasa a "Reservado" |
| 2 | Cancelar el diálogo de confirmación | No se crea ninguna reserva |
| 3 | Usuario A y usuario B abren el mismo bloque; A confirma y luego B confirma | B ve "La cancha ya fue reservada en este horario" y la grilla se actualiza |
| 4 | Doble clic rápido en "Confirmar" | Una sola reserva |
| 5 | Con 14:00 reservado en Laureles, reservar 15:00 en Laureles | Se crea la reserva (2 horas seguidas) |
| 6 | Con 14:00 reservado en Laureles, reservar 14:00 en Belén | "Ya tienes una reserva en este horario" |
| 7 | Con 2 reservas activas, intentar una tercera | Mensaje de máximo de 2 |
| 8 | Enviar `POST /api/reservations` con un bloque ya iniciado | 400 "No puedes reservar en un horario que ya pasó" |
| 9 | Enviar `POST` con `courtId: "padel-x"` o `startHour: 14.5` | 400 `INVALID_REQUEST` |
| 10 | Enviar `POST` con `startHour: 5` o `startHour: 21` | 400 "Solo puedes reservar entre las 06:00 y las 21:00." |

### US4: Mis Reservas

| # | Paso | Resultado esperado |
|---|---|---|
| 1 | Usuario sin reservas abre "Mis Reservas" | Mensaje de estado vacío y acceso para reservar |
| 2 | Con reservas | "Próximas" en orden ascendente e "Historial" en orden descendente, con el formato `Cancha Belén — 20/12/2026 — 14:00–15:00` |
| 3 | Cancelar una próxima y confirmar | Desaparece; el bloque vuelve a "Disponible" para el otro usuario; se libera el cupo |
| 4 | Desistir en el diálogo | La reserva sigue igual |
| 5 | `DELETE /api/reservations/<id de otro usuario>` | 404 y sin cambios en la base |
| 6 | Reserva en curso o del historial | Sin botón "Cancelar"; un `DELETE` forzado sobre una en curso responde 409 `ALREADY_STARTED` |

## Comprobaciones transversales

- **Sesión (FR-006a)**: con `vi.setSystemTime`, avanzar 2 h sin peticiones. La siguiente petición responde 401 y la interfaz redirige a `/login`.
- **Errores (SC-007)**: forzar un 500 (por ejemplo, con la base de solo lectura). La interfaz muestra el mensaje genérico, sin stack traces.
- **Rendimiento (SC-003)**: la grilla carga en menos de 2 s (en local debería tardar menos de 100 ms).
