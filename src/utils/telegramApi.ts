export interface ApiParsedResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  kind: 'ok' | 'api_error' | 'auth_redirect' | 'server_unavailable' | 'non_json' | 'network';
}

export interface SafeResponseLike {
  ok: boolean;
  status: number;
  redirected?: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}

/**
 * Safely parses a fetch Response from /api/* without ever calling raw res.json()
 * on HTML or empty bodies (which throws Safari's "The string did not match the expected pattern.").
 */
export async function parseApiResponse<T extends object>(
  res: SafeResponseLike
): Promise<ApiParsedResult<T>> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: 'No se pudo leer la respuesta del servidor. Recarga la página e inténtalo de nuevo.',
      kind: 'network',
    };
  }

  const trimmed = rawText.trim();
  const looksLikeHtml =
    contentType.includes('text/html') ||
    trimmed.startsWith('<!') ||
    trimmed.startsWith('<html') ||
    trimmed.startsWith('<HTML');

  if (res.status === 502 || res.status === 503 || res.status === 504) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: 'El servidor está reiniciando o temporalmente ocupado. Espera unos segundos e inténtalo de nuevo.',
      kind: 'server_unavailable',
    };
  }

  if (res.status === 401 || (res.redirected && looksLikeHtml)) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: 'La sesión del navegador caducó al contactar al servidor. Recarga la página e inténtalo de nuevo.',
      kind: 'auth_redirect',
    };
  }

  if (looksLikeHtml || !trimmed) {
    return {
      ok: false,
      status: res.status,
      data: null,
      error:
        'El servidor del bot no devolvió una respuesta válida (posible sesión caducada o vista previa sin servidor activo). Recarga la página e inténtalo de nuevo.',
      kind: 'non_json',
    };
  }

  try {
    const parsed = JSON.parse(trimmed) as T;
    if (!res.ok) {
      const maybeError =
        parsed && typeof parsed === 'object' && 'error' in parsed
          ? (parsed as { error?: unknown }).error
          : undefined;
      const serverMsg =
        typeof maybeError === 'string' && maybeError.trim()
          ? maybeError.trim()
          : `El servidor respondió con error (${res.status}).`;
      return {
        ok: false,
        status: res.status,
        data: parsed,
        error: serverMsg,
        kind: 'api_error',
      };
    }
    return {
      ok: true,
      status: res.status,
      data: parsed,
      error: null,
      kind: 'ok',
    };
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      error: 'Respuesta inesperada del servidor al consultar el bot. Recarga la página e inténtalo de nuevo.',
      kind: 'non_json',
    };
  }
}

export async function telegramApiFetch<T extends object>(
  path: string,
  options?: {
    method?: 'GET' | 'POST' | 'DELETE';
    body?: unknown;
  }
): Promise<ApiParsedResult<T>> {
  const method = options?.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (method !== 'GET') {
    headers['X-Requested-With'] = 'NocturneGrimoire';
  }
  if (options?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      cache: 'no-store',
      body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    return await parseApiResponse<T>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error:
        'No se pudo conectar con el servidor del bot. Verifica tu conexión o recarga la página para renovar la sesión.',
      kind: 'network',
    };
  }
}
