// Keep provider messages, SQL parameters, URLs and credentials out of logs/API.
export function initializationFailure(error) {
  const codes = [];
  let current = error;
  for (let depth = 0; current && depth < 5; depth++, current = current.cause) {
    const code = String(current.code || current.name || "");
    if (/^[A-Z][A-Z0-9_]{1,79}$/.test(code) && !codes.includes(code))
      codes.push(code);
    if (
      ["TimeoutError", "AbortError"].includes(current.name) &&
      !codes.includes("DATABASE_TIMEOUT")
    )
      codes.push("DATABASE_TIMEOUT");
  }
  const code = codes[0] || "DATABASE_INITIALIZATION_FAILED";
  let hint =
    "Check database connectivity, credentials and the existing panel_* schema.";
  if (codes.some((c) => c.includes("SQLITE")))
    hint =
      "Check database write permissions and the existing panel_* schema; back up data before making manual schema changes.";
  if (codes.some((c) => /AUTH|UNAUTHORIZED|FORBIDDEN/.test(c)))
    hint = "Check the backend database token and its read/write permissions.";
  if (codes.some((c) => /TIMEOUT|ECONN|ENOTFOUND|EAI_AGAIN|FETCH/.test(c)))
    hint =
      "Check outbound database connectivity and DNS. Initialization will retry without blocking the HTTP listener.";
  return { code, codes, hint };
}

export function createInitialization({
  initialize,
  onReady = () => {},
  logger = console,
  retryDelayMs = 5000,
  maxRetryDelayMs = 30000,
}) {
  let state = { status: "initializing", attempt: 0, errorCode: null };
  let pending = null;
  let timer;
  let stopped = false;
  function snapshot() {
    return { ...state };
  }
  function start() {
    if (stopped || state.status === "ready")
      return Promise.resolve(state.status === "ready");
    if (pending) return pending;
    clearTimeout(timer);
    state = {
      status: "initializing",
      attempt: state.attempt + 1,
      errorCode: null,
    };
    logger.log(
      `[startup] Database initialization attempt ${state.attempt}. HTTP remains available.`,
    );
    pending = Promise.resolve()
      .then(initialize)
      .then(() => {
        state = { status: "ready", attempt: state.attempt, errorCode: null };
        logger.log("[startup] Database ready. Application API enabled.");
        onReady();
        return true;
      })
      .catch((error) => {
        const failure = initializationFailure(error);
        state = {
          status: "failed",
          attempt: state.attempt,
          errorCode: failure.code,
        };
        logger.error(
          `[startup] Database initialization failed: ${failure.codes.join(" -> ") || failure.code}. ${failure.hint}`,
        );
        if (!stopped && retryDelayMs > 0) {
          const delay = Math.min(
            maxRetryDelayMs,
            retryDelayMs * 2 ** Math.min(state.attempt - 1, 6),
          );
          logger.log(
            `[startup] Next database attempt in ${delay} ms. /api/health remains 503.`,
          );
          timer = setTimeout(start, delay);
          timer.unref?.();
        }
        return false;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }
  return {
    start,
    snapshot,
    get ready() {
      return state.status === "ready";
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
