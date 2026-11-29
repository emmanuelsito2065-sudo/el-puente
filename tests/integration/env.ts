import "dotenv/config";
import { inject } from "vitest";

process.env.DATABASE_URL = inject("dbUrl");
process.env.APP_ENV = "test";
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR = "./storage-test";
