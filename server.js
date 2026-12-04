// Production entrypoint for npm start, Docker and Node/fullstack hosts.
// Dynamic import lets us report configuration/import/migration failures without
// printing provider error payloads, connection strings or credentials.
// Local development uses npm run server; this entrypoint is always production.
process.env.NODE_ENV = "production";
console.log(
  `[startup] BEE startup v3; Node ${process.versions.node}. Loading HTTP service.`,
);

const startupTimeout = setTimeout(() => {
  console.error(
    "[startup] STARTUP_TIMEOUT: HTTP listener did not start within 60 seconds. Check runtime dependencies and the assigned port. Database initialization runs separately after HTTP startup.",
  );
  process.exit(1);
}, 60_000);

try {
  await import("./server/index.js");
  clearTimeout(startupTimeout);
} catch (error) {
  clearTimeout(startupTimeout);
  if (error?.name === "ConfigurationError") {
    // These messages are authored by the application, never by a remote API.
    console.error(`[startup] INVALID_CONFIGURATION: ${error.message}`);
  } else {
    const code = /^[A-Z][A-Z0-9_]{0,79}$/.test(String(error?.code))
      ? error.code
      : "STARTUP_FAILED";
    console.error(
      `[startup] ${code}: backend failed to initialize. Check the last startup stage, database credentials/connectivity, existing panel_* schema and installed runtime dependencies.`,
    );
  }
  process.exit(1);
}
