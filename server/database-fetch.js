// libSQL may otherwise wait for an upstream connection long enough to exceed
// a hosting startup window. Apply a timeout to EACH network request; a retry
// starts only after the previous migration attempt has actually settled.
export function databaseFetch(input, options = {}) {
  const timeout = AbortSignal.timeout(8000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  return globalThis.fetch(input, { ...options, signal });
}
