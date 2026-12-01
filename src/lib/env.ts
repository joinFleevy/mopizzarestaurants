export function getServerEnv(name: string): string {
  const fromProcess =
    typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
  if (typeof fromProcess === 'string' && fromProcess.length > 0) {
    return fromProcess;
  }
  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  const fromMeta = metaEnv ? metaEnv[name] : undefined;
  return typeof fromMeta === 'string' ? fromMeta : '';
}
