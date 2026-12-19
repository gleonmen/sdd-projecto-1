// Tipos alineados con los cuerpos de contracts/api.md.

export interface User {
  id: number;
  email: string;
}

export interface Court {
  id: string;
  name: string;
}

export interface Block {
  startHour: number;
  label: string;
  status: 'disponible' | 'reservado';
  selectable: boolean;
}

export interface Availability {
  court: Court;
  date: string;
  blocks: Block[];
}

export interface Reservation {
  id: number;
  courtId: string;
  courtName: string;
  date: string;
  startHour: number;
  label: string;
  cancellable?: boolean;
}

export interface MyReservations {
  upcoming: Reservation[];
  history: Reservation[];
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
