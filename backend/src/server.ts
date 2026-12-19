// App Express: rutas de la API, middleware de errores y arranque. Ver contracts/api.md.
import express, { type NextFunction, type Request, type Response } from 'express';
import { fileURLToPath } from 'node:url';
import { createSession, destroySession, loginUser, registerUser, requireSession } from './auth.js';
import { COURTS, getAvailability } from './courts.js';
import { openDb, type Db } from './db.js';
import { AppError, toErrorBody } from './errors.js';
import { cancelReservation, createReservation, listMyReservations } from './reservations.js';
import { isInWindow } from './time.js';
import { parseCourtId, parseDate, parseId } from './validation.js';

export const createApp = (db: Db) => {
  const app = express();
  const auth = requireSession(db);

  app.use(express.json({ limit: '10kb' }));

  // Los POST solo aceptan JSON (research R5: bloquea formularios entre sitios).
  app.use('/api', (req, _res, next) => {
    if (req.method === 'POST' && !req.is('application/json')) throw new AppError('INVALID_REQUEST');
    next();
  });

  app.get('/api/courts', (_req, res) => {
    res.json({ courts: COURTS });
  });

  app.post('/api/auth/register', async (req, res) => {
    const user = await registerUser(db, req.body?.email, req.body?.password);
    createSession(db, user.id, res);
    res.status(201).json({ user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const user = await loginUser(db, req.body?.email, req.body?.password);
    createSession(db, user.id, res);
    res.json({ user });
  });

  // Pública e idempotente: sin sesión también responde 204 (contrato).
  app.post('/api/auth/logout', (req, res) => {
    destroySession(db, req, res);
    res.status(204).end();
  });

  app.get('/api/auth/me', auth, (req, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/courts/:courtId/availability', auth, (req, res) => {
    const courtId = parseCourtId(req.params.courtId);
    const date = parseDate(req.query.date);
    if (!isInWindow(date)) throw new AppError('OUT_OF_WINDOW');
    res.json(getAvailability(db, courtId, date));
  });

  app.post('/api/reservations', auth, (req, res) => {
    res.status(201).json({ reservation: createReservation(db, req.user!.id, req.body) });
  });

  app.get('/api/reservations/mine', auth, (req, res) => {
    res.json(listMyReservations(db, req.user!.id));
  });

  app.delete('/api/reservations/:id', auth, (req, res) => {
    cancelReservation(db, req.user!.id, parseId(req.params.id));
    res.status(204).end();
  });

  app.use('/api', () => {
    throw new AppError('INVALID_REQUEST');
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.status).json(toErrorBody(err.code));
      return;
    }
    // JSON mal formado o cuerpo demasiado grande: petición inválida.
    const status = (err as { status?: number })?.status;
    if (status === 400 || status === 413) {
      res.status(400).json(toErrorBody('INVALID_REQUEST'));
      return;
    }
    console.error(err);
    res.status(500).json(toErrorBody('INTERNAL'));
  });

  return app;
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  createApp(openDb()).listen(port, () => {
    console.log(`API de reservas escuchando en http://localhost:${port}`);
  });
}
