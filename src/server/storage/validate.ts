/**
 * Validación de archivos cargados: extensión permitida + tipo MIME detectado por
 * contenido (magic bytes) + tamaño. No se confía en el MIME declarado por el navegador.
 */
import { fileTypeFromBuffer } from "file-type";
import { AppError } from "@/server/errors";

export const ALLOWED: Record<string, string[]> = {
  pdf: ["application/pdf"],
  png: ["image/png"],
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  webp: ["image/webp"],
  docx: ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/zip"],
  xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/zip"],
  pptx: ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "application/zip"],
  txt: ["text/plain"],
  csv: ["text/csv"],
  // Videos cortos de capacitación (los largos se agregan como enlace de YouTube/Drive).
  mp4: ["video/mp4"],
  webm: ["video/webm"],
  mov: ["video/quicktime"],
};

export const IMAGE_EXT = ["png", "jpg", "jpeg", "webp"];

export interface ValidatedFile {
  buffer: Buffer;
  ext: string;
  mimeType: string;
  fileName: string;
  size: number;
}

function safeName(name: string) {
  return name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 150) || "archivo";
}

export async function validateUpload(file: File, opts: { maxMb: number; allowedExt?: string[] }): Promise<ValidatedFile> {
  if (!file || typeof file.arrayBuffer !== "function") throw new AppError("No se recibió ningún archivo.");
  if (file.size === 0) throw new AppError("El archivo está vacío.");
  if (file.size > opts.maxMb * 1024 * 1024) throw new AppError(`El archivo excede el tamaño máximo de ${opts.maxMb} MB.`);
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  const allowedExt = opts.allowedExt ?? Object.keys(ALLOWED);
  if (!allowedExt.includes(ext) || !ALLOWED[ext]) throw new AppError(`Tipo de archivo no permitido (.${ext}). Permitidos: ${allowedExt.join(", ")}.`);

  const buffer = Buffer.from(await file.arrayBuffer());
  const detected = await fileTypeFromBuffer(buffer);
  let mimeType: string;
  if (ext === "txt" || ext === "csv") {
    if (detected) throw new AppError("El contenido del archivo no corresponde a texto plano.");
    if (buffer.includes(0)) throw new AppError("El archivo de texto contiene bytes inválidos.");
    mimeType = ALLOWED[ext]![0]!;
  } else {
    if (!detected || !ALLOWED[ext]!.includes(detected.mime)) throw new AppError("El contenido del archivo no coincide con su extensión.");
    mimeType = detected.mime === "application/zip" ? ALLOWED[ext]![0]! : detected.mime;
  }
  return { buffer, ext, mimeType, fileName: safeName(file.name), size: file.size };
}
