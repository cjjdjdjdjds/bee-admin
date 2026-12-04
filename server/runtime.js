import "dotenv/config";
import { readConfig } from "./config.js";

// Environment variables supplied by the host take precedence over a local .env.
export const config = readConfig(process.env);
