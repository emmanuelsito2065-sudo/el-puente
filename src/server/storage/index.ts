/**
 * Almacenamiento privado de archivos.
 *   STORAGE_DRIVER=local -> directorio fuera de /public (nunca servido estáticamente)
 *   STORAGE_DRIVER=s3    -> bucket privado S3 compatible (AWS, MinIO, R2...)
 * Los archivos solo se entregan a través de /api/files/[versionId] tras validar permisos.
 */
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";

export interface StorageDriver {
  name: string;
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  healthcheck(): Promise<{ ok: boolean; detail: string }>;
}

class LocalDriver implements StorageDriver {
  name = "local";
  constructor(private root: string) {}
  private resolve(key: string) {
    if (key.includes("..") || path.isAbsolute(key)) throw new Error("Clave de almacenamiento inválida");
    return path.join(this.root, key);
  }
  async put(key: string, data: Buffer) {
    const p = this.resolve(key);
    await fs.mkdir(path.dirname(p), { recursive: true, mode: 0o750 });
    await fs.writeFile(p, data, { mode: 0o640, flag: "wx" });
  }
  async get(key: string) {
    return fs.readFile(this.resolve(key));
  }
  async healthcheck() {
    try {
      await fs.mkdir(this.root, { recursive: true });
      await fs.access(this.root, fs.constants.W_OK);
      return { ok: true, detail: `Directorio privado: ${path.resolve(this.root)}` };
    } catch (e) {
      return { ok: false, detail: `Sin acceso de escritura a ${this.root}: ${(e as Error).message}` };
    }
  }
}

class S3Driver implements StorageDriver {
  name = "s3";
  private client: S3Client;
  constructor(private bucket: string) {
    this.client = new S3Client({
      region: process.env.S3_REGION || "us-east-1",
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: process.env.S3_ACCESS_KEY_ID
        ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" }
        : undefined,
    });
  }
  async put(key: string, data: Buffer, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: contentType, ServerSideEncryption: "AES256" }));
  }
  async get(key: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const bytes = await r.Body!.transformToByteArray();
    return Buffer.from(bytes);
  }
  async healthcheck() {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
      return { ok: true, detail: `Bucket privado: ${this.bucket}` };
    } catch (e) {
      return { ok: false, detail: `No se pudo acceder al bucket ${this.bucket}: ${(e as Error).message}` };
    }
  }
}

let driver: StorageDriver | null = null;

export function storage(): StorageDriver {
  if (driver) return driver;
  if (process.env.STORAGE_DRIVER === "s3") {
    if (!process.env.S3_BUCKET) throw new Error("STORAGE_DRIVER=s3 requiere S3_BUCKET");
    driver = new S3Driver(process.env.S3_BUCKET);
  } else {
    driver = new LocalDriver(process.env.STORAGE_LOCAL_DIR || "./storage");
  }
  return driver;
}

export function newStorageKey(prefix: string, ext: string) {
  const d = new Date();
  return `${prefix}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}${ext ? `.${ext}` : ""}`;
}

export function sha256(buf: Buffer) {
  return createHash("sha256").update(buf).digest("hex");
}
