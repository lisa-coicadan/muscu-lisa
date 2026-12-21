/** Une requête restée sans réponse (réseau changé, app mise en veille) ne doit jamais bloquer les suivantes. */
export const NETWORK_TIMEOUT_MS = 20_000;
export function withTimeout<T>(work: Promise<T>, ms = NETWORK_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), ms); })])
    .finally(() => clearTimeout(timer));
}
