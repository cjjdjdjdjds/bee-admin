// Pure configuration parsing: never log environment values or credentials.
export class ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ConfigurationError";
    this.code = "INVALID_CONFIGURATION";
  }
}

export function readConfig(env) {
  const demoValue = env.DEMO_MODE?.trim().toLowerCase() || "false";
  if (!["true", "false"].includes(demoValue)) {
    throw new ConfigurationError("DEMO_MODE must be true or false.");
  }
  // Never expose demo authentication in production, even if the host retained
  // the old demo flag. Force LIVE mode instead of crashing on that flag alone.
  const productionDemoIgnored =
    demoValue === "true" && env.NODE_ENV === "production";
  const demo = demoValue === "true" && !productionDemoIgnored;

  // Accept both the panel names and the original layero.json.env names.
  // Explicit new names take precedence; an empty value falls back to the legacy alias.
  const databaseUrl = env.DATABASE_URL?.trim() || env.URL?.trim();
  const databaseAuthToken =
    env.DATABASE_AUTH_TOKEN?.trim() || env.TOKEN?.trim();
  const vkToken = env.VK_TOKEN?.trim();
  const vkGroupId = env.VK_GROUP_ID?.trim() || env.VK_ID?.trim() || "";
  if (!demo && !databaseUrl) {
    throw new ConfigurationError(
      "DATABASE_URL (or legacy URL) is required in the backend runtime environment, not only during the frontend build.",
    );
  }
  if (!demo && !/^(libsql|https?|wss?|file):/.test(databaseUrl)) {
    throw new ConfigurationError("DATABASE_URL has an unsupported protocol.");
  }
  if (!demo && !databaseUrl.startsWith("file:") && !databaseAuthToken) {
    throw new ConfigurationError(
      "DATABASE_AUTH_TOKEN (or legacy TOKEN) is required for the remote database.",
    );
  }
  if (!demo && !vkToken) {
    throw new ConfigurationError(
      "VK_TOKEN is required in the backend runtime environment.",
    );
  }
  const port = Number(env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ConfigurationError("PORT must be an integer from 1 to 65535.");
  }
  const proxyHops = Number(env.TRUST_PROXY_HOPS || 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 5) {
    throw new ConfigurationError(
      "TRUST_PROXY_HOPS must be an integer from 0 to 5.",
    );
  }
  return {
    demo,
    productionDemoIgnored,
    databaseUrl,
    databaseAuthToken,
    vkToken,
    vkGroupId,
    port,
    proxyHops,
  };
}
