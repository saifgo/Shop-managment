export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store' },
  });
}

export async function readJson(request: Request): Promise<Record<string, any> | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) return null;
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

/**
 * The visitor's address for the ERP's rate limits. Behind Traefik (Coolify) the socket address is the proxy,
 * so take the last X-Forwarded-For entry: the one the proxy itself appended, which the visitor cannot forge.
 */
export function clientIp(request: Request, fallback: string): string {
  const chain = (request.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return chain.at(-1) ?? fallback;
}
