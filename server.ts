import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TELEGRAM_TOKEN_REGEX = /^\d{5,16}:[A-Za-z0-9_-]{20,80}$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?[0-9]{5,20}$/;
const TASK_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface BotIdentity {
  username: string | null;
  firstName: string | null;
}

interface ScheduledReminder {
  taskId: string;
  taskTitle: string;
  chatId: string;
  triggerAtMs: number;
  message: string;
  sent: boolean;
  attempts: number;
}

interface DispatchedReminder {
  taskId: string;
  taskTitle: string;
  chatId: string;
  triggerAtMs: number;
  messageId: number | null;
  sentAt: string;
  deliveryStatus: 'enviada' | 'error';
  detail: string;
}

// Server-side in-memory session token and scheduled reminders (never echoed to clients)
let sessionBotToken: string | null = null;
let cachedIdentity: { tokenFingerprint: string; identity: BotIdentity } | null = null;
const scheduledReminders = new Map<string, ScheduledReminder>();
const dispatchedReminders = new Map<string, DispatchedReminder>();
const acknowledgedTriggers = new Map<string, number>();

function pruneDispatchCaches() {
  const cutoff = Date.now() - 24 * 3600_000;
  for (const [id, entry] of dispatchedReminders.entries()) {
    if (Date.parse(entry.sentAt) < cutoff) {
      dispatchedReminders.delete(id);
    }
  }
  while (dispatchedReminders.size > 200) {
    const oldestKey = dispatchedReminders.keys().next().value;
    if (!oldestKey) break;
    dispatchedReminders.delete(oldestKey);
  }
  while (acknowledgedTriggers.size > 500) {
    const oldestKey = acknowledgedTriggers.keys().next().value;
    if (!oldestKey) break;
    acknowledgedTriggers.delete(oldestKey);
  }
}

function getRecentDispatches(): DispatchedReminder[] {
  pruneDispatchCaches();
  return Array.from(dispatchedReminders.values());
}

function getActiveBotToken(): { token: string | null; source: 'env' | 'session' | 'none' } {
  const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  if (envToken && TELEGRAM_TOKEN_REGEX.test(envToken)) {
    return { token: envToken, source: 'env' };
  }
  if (sessionBotToken && TELEGRAM_TOKEN_REGEX.test(sessionBotToken)) {
    return { token: sessionBotToken, source: 'session' };
  }
  return { token: null, source: 'none' };
}

function maskChatId(chatId: string): string {
  if (chatId.length <= 4) return '••••';
  return `${'•'.repeat(Math.max(2, chatId.length - 4))}${chatId.slice(-4)}`;
}

async function callTelegramApi<T>(
  token: string,
  method: 'getMe' | 'getUpdates' | 'sendMessage',
  body?: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string }> {
  if (!TELEGRAM_TOKEN_REGEX.test(token)) {
    return { ok: false, description: 'Formato de token de Telegram inválido.' };
  }

  // Strictly hardcoded Telegram API origin — prevents SSRF
  const url = `https://api.telegram.org/bot${encodeURIComponent(token)}/${method}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const res = await fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const rawText = await res.text();
    let data: { ok?: boolean; result?: T; description?: string } | null = null;
    try {
      data = rawText ? (JSON.parse(rawText) as { ok?: boolean; result?: T; description?: string }) : null;
    } catch {
      return {
        ok: false,
        description: 'Telegram devolvió una respuesta inesperada. Inténtalo de nuevo en unos segundos.',
      };
    }
    return {
      ok: Boolean(data?.ok),
      result: data?.result,
      description: typeof data?.description === 'string' ? data.description : undefined,
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      description: isAbort
        ? 'Tiempo de espera agotado al contactar a los servidores de Telegram.'
        : 'No se pudo establecer conexión con api.telegram.org.',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function resolveBotIdentity(token: string): Promise<BotIdentity | null> {
  const fingerprint = `${token.slice(0, 6)}:${token.length}`;
  if (cachedIdentity && cachedIdentity.tokenFingerprint === fingerprint) {
    return cachedIdentity.identity;
  }
  const resp = await callTelegramApi<{ username?: string; first_name?: string }>(token, 'getMe');
  if (!resp.ok || !resp.result) {
    return null;
  }
  const identity: BotIdentity = {
    username: resp.result.username ?? null,
    firstName: resp.result.first_name ?? null,
  };
  cachedIdentity = { tokenFingerprint: fingerprint, identity };
  return identity;
}

async function processDueScheduledReminders() {
  const { token } = getActiveBotToken();
  if (!token) return;

  const now = Date.now();
  for (const [taskId, item] of scheduledReminders.entries()) {
    if (item.sent) continue;
    if (now < item.triggerAtMs) continue;

    // Mark sent before network call to avoid duplicate sends on overlapping ticks
    item.sent = true;
    item.attempts += 1;
    const result = await callTelegramApi<{ message_id?: number }>(token, 'sendMessage', {
      chat_id: item.chatId,
      text: item.message,
      disable_web_page_preview: true,
    });

    if (result.ok) {
      const msgId = result.result?.message_id ?? null;
      dispatchedReminders.set(taskId, {
        taskId,
        taskTitle: item.taskTitle,
        chatId: item.chatId,
        triggerAtMs: item.triggerAtMs,
        messageId: msgId,
        sentAt: new Date().toISOString(),
        deliveryStatus: 'enviada',
        detail: msgId ? `Automático (ID #${msgId})` : 'Enviado automáticamente por Telegram',
      });
      scheduledReminders.delete(taskId);
      pruneDispatchCaches();
    } else if (item.attempts < 2) {
      // Retry once after 2 minutes for transient network glitches
      item.sent = false;
      item.triggerAtMs = now + 120_000;
    } else {
      dispatchedReminders.set(taskId, {
        taskId,
        taskTitle: item.taskTitle,
        chatId: item.chatId,
        triggerAtMs: item.triggerAtMs,
        messageId: null,
        sentAt: new Date().toISOString(),
        deliveryStatus: 'error',
        detail: (result.description || 'No se pudo entregar el recordatorio automático.').slice(0, 220),
      });
      scheduledReminders.delete(taskId);
      pruneDispatchCaches();
    }
  }
}

const MAX_REMINDERS_PER_QUEUE = 100;
const RATE_BUCKETS = new Map<string, { count: number; resetAt: number }>();

function createRateLimiter(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: () => void) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const bucket = RATE_BUCKETS.get(key);
    if (!bucket || now > bucket.resetAt) {
      RATE_BUCKETS.set(key, { count: 1, resetAt: now + windowMs });
      // Bound map growth under high cardinality
      if (RATE_BUCKETS.size > 2000) {
        for (const [k, v] of RATE_BUCKETS.entries()) {
          if (now > v.resetAt) RATE_BUCKETS.delete(k);
        }
      }
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({
        ok: false,
        error: 'Demasiadas solicitudes al bot de Telegram. Espera un minuto e inténtalo de nuevo.',
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function getAllowedRequestHosts(req: Request): Set<string> {
  const allowed = new Set<string>();
  const addHostHeader = (value?: string) => {
    if (!value) return;
    for (const part of value.split(',')) {
      const cleaned = part.trim().toLowerCase();
      if (cleaned) allowed.add(cleaned);
    }
  };
  addHostHeader(req.get('x-forwarded-host'));
  addHostHeader(req.get('host'));

  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).host.toLowerCase());
    } catch {
      // Ignore malformed APP_URL env var
    }
  }
  return allowed;
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction) {
  // Require custom header on mutating API calls to block cross-site form/CORS CSRF
  if (req.get('x-requested-with') !== 'NocturneGrimoire') {
    res.status(403).json({
      ok: false,
      error: 'Solicitud rechazada: falta la cabecera de verificación de aplicación.',
    });
    return;
  }

  const origin = req.get('origin');
  if (origin && origin !== 'null') {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const allowedHosts = getAllowedRequestHosts(req);
      if (allowedHosts.size > 0 && !allowedHosts.has(originHost)) {
        res.status(403).json({
          ok: false,
          error: 'Solicitud rechazada: origen no autorizado.',
        });
        return;
      }
    } catch {
      res.status(403).json({
        ok: false,
        error: 'Solicitud rechazada: cabecera Origin inválida.',
      });
      return;
    }
  }
  next();
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  const strictTelegramLimiter = createRateLimiter(20, 60_000);
  const scheduleLimiter = createRateLimiter(60, 60_000);

  // Background automatic reminder loop (runs every 15s on the server)
  setInterval(() => {
    void processDueScheduledReminders();
  }, 15_000);

  app.get('/api/telegram/status', async (_req: Request, res: Response) => {
    const { token, source } = getActiveBotToken();
    const defaultChat = process.env.TELEGRAM_CHAT_ID?.trim() || '';
    const hasDefaultChatId = TELEGRAM_CHAT_ID_REGEX.test(defaultChat);
    const activeScheduled = Array.from(scheduledReminders.values()).filter((r) => !r.sent).length;
    const recentDispatches = getRecentDispatches();

    if (!token) {
      res.json({
        configured: false,
        source: 'none',
        botUsername: null,
        botFirstName: null,
        hasDefaultChatId,
        defaultChatIdMasked: hasDefaultChatId ? maskChatId(defaultChat) : null,
        scheduledCount: activeScheduled,
        recentDispatches,
      });
      return;
    }

    const identity = await resolveBotIdentity(token);
    res.json({
      configured: Boolean(identity),
      source,
      botUsername: identity?.username ?? null,
      botFirstName: identity?.firstName ?? null,
      hasDefaultChatId,
      defaultChatIdMasked: hasDefaultChatId ? maskChatId(defaultChat) : null,
      scheduledCount: activeScheduled,
      recentDispatches,
    });
  });

  app.post('/api/telegram/session-bot', verifyMutationOrigin, strictTelegramLimiter, async (req: Request, res: Response) => {
    const active = getActiveBotToken();
    if (active.source === 'env') {
      res.status(409).json({
        ok: false,
        error: 'El servidor ya utiliza un bot configurado mediante Secrets (TELEGRAM_BOT_TOKEN).',
      });
      return;
    }

    const rawToken = typeof req.body?.botToken === 'string' ? req.body.botToken.trim() : '';
    if (!TELEGRAM_TOKEN_REGEX.test(rawToken)) {
      res.status(400).json({
        ok: false,
        error: 'El token no coincide con el formato de @BotFather (ej. 123456789:ABCdef...).',
      });
      return;
    }

    const check = await callTelegramApi<{ username?: string; first_name?: string }>(rawToken, 'getMe');
    if (!check.ok || !check.result) {
      res.status(400).json({
        ok: false,
        error: check.description || 'Telegram rechazó el token proporcionado.',
      });
      return;
    }

    sessionBotToken = rawToken;
    cachedIdentity = {
      tokenFingerprint: `${rawToken.slice(0, 6)}:${rawToken.length}`,
      identity: {
        username: check.result.username ?? null,
        firstName: check.result.first_name ?? null,
      },
    };

    res.json({
      ok: true,
      botUsername: check.result.username ?? null,
      botFirstName: check.result.first_name ?? null,
    });
  });

  app.delete('/api/telegram/session-bot', verifyMutationOrigin, strictTelegramLimiter, (_req: Request, res: Response) => {
    sessionBotToken = null;
    cachedIdentity = null;
    scheduledReminders.clear();
    dispatchedReminders.clear();
    acknowledgedTriggers.clear();
    res.json({ ok: true });
  });

  app.post('/api/telegram/schedule', verifyMutationOrigin, scheduleLimiter, (req: Request, res: Response) => {
    const items = Array.isArray(req.body?.reminders) ? req.body.reminders : [];
    const fallbackChatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';
    const now = Date.now();
    const minTriggerMs = now - 30 * 24 * 3600_000;
    const maxTriggerMs = now + 730 * 24 * 3600_000;

    const activeIds = new Set<string>();
    let accepted = 0;

    for (const raw of items.slice(0, MAX_REMINDERS_PER_QUEUE)) {
      if (!raw || typeof raw !== 'object') continue;
      const taskId = typeof raw.taskId === 'string' ? raw.taskId.trim() : '';
      const taskTitle =
        typeof raw.taskTitle === 'string' && raw.taskTitle.trim()
          ? raw.taskTitle.trim().slice(0, 120)
          : 'Recordatorio programado';
      const rawChat = typeof raw.chatId === 'string' ? raw.chatId.trim() : '';
      const chatId = rawChat || fallbackChatId;
      const message = typeof raw.message === 'string' ? raw.message.trim() : '';
      const triggerAtMs = typeof raw.triggerAtMs === 'number' ? raw.triggerAtMs : NaN;

      if (
        !TASK_ID_REGEX.test(taskId) ||
        !TELEGRAM_CHAT_ID_REGEX.test(chatId) ||
        !message ||
        message.length > 2000 ||
        !Number.isFinite(triggerAtMs) ||
        triggerAtMs < minTriggerMs ||
        triggerAtMs > maxTriggerMs
      ) {
        continue;
      }

      // Skip re-arming if this exact trigger was already dispatched or acknowledged
      const priorDispatch = dispatchedReminders.get(taskId);
      if (
        priorDispatch &&
        priorDispatch.deliveryStatus === 'enviada' &&
        priorDispatch.triggerAtMs === triggerAtMs
      ) {
        continue;
      }
      if (acknowledgedTriggers.get(taskId) === triggerAtMs) {
        continue;
      }
      // If user rescheduled to a new trigger time, clear stale dispatch records
      if (priorDispatch && priorDispatch.triggerAtMs !== triggerAtMs) {
        dispatchedReminders.delete(taskId);
      }
      if (acknowledgedTriggers.has(taskId) && acknowledgedTriggers.get(taskId) !== triggerAtMs) {
        acknowledgedTriggers.delete(taskId);
      }

      activeIds.add(taskId);
      const existing = scheduledReminders.get(taskId);
      if (
        existing &&
        existing.chatId === chatId &&
        existing.triggerAtMs === triggerAtMs &&
        existing.message === message
      ) {
        accepted++;
        continue;
      }

      scheduledReminders.set(taskId, {
        taskId,
        taskTitle,
        chatId,
        triggerAtMs,
        message,
        sent: false,
        attempts: 0,
      });
      accepted++;
    }

    // Remove reminders no longer active in client sync
    for (const existingId of Array.from(scheduledReminders.keys())) {
      if (!activeIds.has(existingId)) {
        scheduledReminders.delete(existingId);
      }
    }

    void processDueScheduledReminders();
    res.json({ ok: true, scheduledCount: accepted, recentDispatches: getRecentDispatches() });
  });

  app.post('/api/telegram/dispatches/ack', verifyMutationOrigin, scheduleLimiter, (req: Request, res: Response) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    for (const raw of items.slice(0, 100)) {
      if (!raw || typeof raw !== 'object') continue;
      const taskId = typeof raw.taskId === 'string' ? raw.taskId.trim() : '';
      const triggerAtMs = typeof raw.triggerAtMs === 'number' ? raw.triggerAtMs : NaN;
      if (!TASK_ID_REGEX.test(taskId)) continue;
      if (Number.isFinite(triggerAtMs)) {
        acknowledgedTriggers.set(taskId, triggerAtMs);
      }
      dispatchedReminders.delete(taskId);
    }
    pruneDispatchCaches();
    res.json({ ok: true });
  });

  app.delete('/api/telegram/schedule/:taskId', verifyMutationOrigin, scheduleLimiter, (req: Request, res: Response) => {
    const taskId = String(req.params.taskId || '').trim();
    if (TASK_ID_REGEX.test(taskId)) {
      scheduledReminders.delete(taskId);
    }
    res.json({ ok: true });
  });

  app.post('/api/telegram/detect-chat', verifyMutationOrigin, strictTelegramLimiter, async (_req: Request, res: Response) => {
    const { token } = getActiveBotToken();
    if (!token) {
      res.status(400).json({
        ok: false,
        error: 'Primero vincula un bot de Telegram en el servidor o en esta sesión.',
      });
      return;
    }

    type TgUpdate = {
      message?: {
        chat?: { id?: number; type?: string; title?: string; username?: string; first_name?: string };
      };
      channel_post?: {
        chat?: { id?: number; type?: string; title?: string; username?: string; first_name?: string };
      };
    };

    const resp = await callTelegramApi<TgUpdate[]>(token, 'getUpdates', { limit: 15 });
    if (!resp.ok || !Array.isArray(resp.result)) {
      res.status(400).json({
        ok: false,
        error: resp.description || 'No fue posible consultar mensajes recientes del bot.',
      });
      return;
    }

    const seen = new Map<string, { chatId: string; label: string; type: string }>();
    for (const upd of resp.result) {
      const chat = upd.message?.chat ?? upd.channel_post?.chat;
      if (!chat || typeof chat.id !== 'number') continue;
      const idStr = String(chat.id);
      if (!TELEGRAM_CHAT_ID_REGEX.test(idStr)) continue;
      const label =
        chat.title ||
        (chat.username ? `@${chat.username}` : '') ||
        chat.first_name ||
        `Chat ${idStr}`;
      seen.set(idStr, {
        chatId: idStr,
        label: label.slice(0, 80),
        type: typeof chat.type === 'string' ? chat.type : 'private',
      });
    }

    res.json({
      ok: true,
      chats: Array.from(seen.values()),
    });
  });

  app.post('/api/telegram/send', verifyMutationOrigin, strictTelegramLimiter, async (req: Request, res: Response) => {
    const { token } = getActiveBotToken();
    if (!token) {
      res.status(400).json({
        ok: false,
        error: 'Bot de Telegram no configurado. Configura TELEGRAM_BOT_TOKEN en Secrets o vincúlalo en la pestaña Telegram.',
      });
      return;
    }

    const requestedChatId = typeof req.body?.chatId === 'string' ? req.body.chatId.trim() : '';
    const fallbackChatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';
    const targetChatId = requestedChatId || fallbackChatId;

    if (!TELEGRAM_CHAT_ID_REGEX.test(targetChatId)) {
      res.status(400).json({
        ok: false,
        error: 'Chat ID inválido. Ingresa un Chat ID numérico válido de Telegram.',
      });
      return;
    }

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 2000) {
      res.status(400).json({
        ok: false,
        error: 'El mensaje debe contener entre 1 y 2000 caracteres.',
      });
      return;
    }

    const sent = await callTelegramApi<{ message_id?: number; date?: number }>(token, 'sendMessage', {
      chat_id: targetChatId,
      text: rawText,
      disable_web_page_preview: true,
    });

    if (!sent.ok) {
      res.status(400).json({
        ok: false,
        error: sent.description || 'Telegram no pudo entregar el mensaje.',
      });
      return;
    }

    res.json({
      ok: true,
      messageId: sent.result?.message_id ?? null,
      sentAt: new Date().toISOString(),
    });
  });

  // Ensure /api/* routes ALWAYS return JSON (never fall through to HTML or Express HTML error pages)
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      error: 'Ruta de API no encontrada.',
    });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      status === 413
        ? 'El cuerpo de la solicitud supera el límite permitido.'
        : status === 400
          ? 'Solicitud JSON inválida enviada al servidor.'
          : 'Error interno en el servidor de Telegram.';
    res.status(status).json({ ok: false, error: message });
  });

  if (!isProd) {
    // HMR is disabled in this environment; serve a zero-WebSocket Vite client shim
    // so /@vite/client never throws "WebSocket closed without opened." behind Cloud Run proxy.
    const NO_WS_VITE_CLIENT = `
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || !queryToInject) return url;
  return url.includes('?') ? url + '&' + queryToInject : url + '?' + queryToInject;
}
export class ErrorOverlay extends HTMLElement {}
`.trim();

    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(NO_WS_VITE_CLIENT);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: false,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Nocturne Grimoire server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
