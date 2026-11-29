export class AppError extends Error {
  constructor(message: string, public readonly status = 400, public readonly fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = "AppError";
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "No tiene permiso para realizar esta acción.") {
    super(message, 403);
    this.name = "ForbiddenError";
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = "Su sesión expiró. Inicie sesión nuevamente.") {
    super(message, 401);
    this.name = "UnauthenticatedError";
  }
}

export class NotFoundError extends AppError {
  constructor(message = "El registro no existe o no tiene acceso a él.") {
    super(message, 404);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
    this.name = "ConflictError";
  }
}

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new AppError(message);
}
