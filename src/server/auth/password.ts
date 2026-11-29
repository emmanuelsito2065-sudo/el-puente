import { hash, verify } from "@node-rs/argon2";

// Argon2id con parámetros recomendados por OWASP (m=19 MiB, t=2, p=1)
const OPTS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

export async function hashPassword(plain: string): Promise<string> {
  return hash(plain, OPTS);
}

export async function verifyPassword(hashStr: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashStr, plain);
  } catch {
    return false;
  }
}

/** Política mínima: 10+ caracteres, mayúscula, minúscula y número. */
export function passwordPolicyErrors(pw: string): string[] {
  const errors: string[] = [];
  if (pw.length < 10) errors.push("Debe tener al menos 10 caracteres.");
  if (pw.length > 128) errors.push("No debe exceder 128 caracteres.");
  if (!/[a-z]/.test(pw)) errors.push("Debe incluir una letra minúscula.");
  if (!/[A-Z]/.test(pw)) errors.push("Debe incluir una letra mayúscula.");
  if (!/[0-9]/.test(pw)) errors.push("Debe incluir un número.");
  return errors;
}
