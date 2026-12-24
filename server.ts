import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TELEGRAM_TOKEN_REGEX = /^\d{6,15}:[A-Za-z0-9_-]{20,64}$/;
const TELEGRAM_CHAT_ID_REGEX = /^-?[0-9]{5,20}$/;
const TASK_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

interface BotIdentity {
  username: string | null;
  firstName: string | null;
}

interface ScheduledReminder {
  taskId: string;
  chatId: string;
  triggerAtMs: number;
  message: string;
  sent: boolean;
}

// Server-side in-memory session token and scheduled reminders (never echoed to clients)
let sessionBotToken: string | null = null;
let cachedIdentity: { tokenFingerprint: string; identity: BotIdentity } | null = null;
const scheduledReminders = new Map<string, ScheduledReminder>();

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
    const data = (await res.json()) as { ok?: boolean; result?: T; description?: string };
    return {
      ok: Boolean(data.ok),
      result: data.result,
      description: typeof data.description === 'string' ? data.description : undefined,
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
    const result = await callTelegramApi<{ message_id?: number }>(token, 'sendMessage', {
      chat_id: item.chatId,
      text: item.message,
      disable_web_page_preview: true,
    });

    if (result.ok) {
      scheduledReminders.delete(taskId);
    } else {
      // Retry next cycle if transient failure; drop if permanently invalid after keeping once
      item.sent = false;
      item.triggerAtMs = now + 120_000;
    }
  }
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use(express.json({ limit: '64kb' }));

  // Background automatic reminder loop (runs every 15s on the server)
  setInterval(() => {
    void processDueScheduledReminders();
  }, 15_000);

  app.get('/api/telegram/status', async (_req: Request, res: Response) => {
    const { token, source } = getActiveBotToken();
    const defaultChat = process.env.TELEGRAM_CHAT_ID?.trim() || '';
    const hasDefaultChatId = TELEGRAM_CHAT_ID_REGEX.test(defaultChat);
    const activeScheduled = Array.from(scheduledReminders.values()).filter((r) => !r.sent).length;

    if (!token) {
      res.json({
        configured: false,
        source: 'none',
        botUsername: null,
        botFirstName: null,
        hasDefaultChatId,
        defaultChatIdMasked: hasDefaultChatId ? maskChatId(defaultChat) : null,
        scheduledCount: activeScheduled,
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
    });
  });

  app.post('/api/telegram/session-bot', async (req: Request, res: Response) => {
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

  app.delete('/api/telegram/session-bot', (_req: Request, res: Response) => {
    sessionBotToken = null;
    cachedIdentity = null;
    scheduledReminders.clear();
    res.json({ ok: true });
  });

  app.post('/api/telegram/schedule', (req: Request, res: Response) => {
    const items = Array.isArray(req.body?.reminders) ? req.body.reminders : [];
    const fallbackChatId = process.env.TELEGRAM_CHAT_ID?.trim() || '';

    const activeIds = new Set<string>();
    let accepted = 0;

    for (const raw of items.slice(0, 100)) {
      if (!raw || typeof raw !== 'object') continue;
      const taskId = typeof raw.taskId === 'string' ? raw.taskId.trim() : '';
      const rawChat = typeof raw.chatId === 'string' ? raw.chatId.trim() : '';
      const chatId = rawChat || fallbackChatId;
      const message = typeof raw.message === 'string' ? raw.message.trim() : '';
      const triggerAtMs = typeof raw.triggerAtMs === 'number' ? raw.triggerAtMs : NaN;

      if (
        !TASK_ID_REGEX.test(taskId) ||
        !TELEGRAM_CHAT_ID_REGEX.test(chatId) ||
        !message ||
        message.length > 2000 ||
        !Number.isFinite(triggerAtMs)
      ) {
        continue;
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
        chatId,
        triggerAtMs,
        message,
        sent: false,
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
    res.json({ ok: true, scheduledCount: accepted });
  });

  app.delete('/api/telegram/schedule/:taskId', (req: Request, res: Response) => {
    const taskId = String(req.params.taskId || '').trim();
    if (TASK_ID_REGEX.test(taskId)) {
      scheduledReminders.delete(taskId);
    }
    res.json({ ok: true });
  });

  app.post('/api/telegram/detect-chat', async (_req: Request, res: Response) => {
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

  app.post('/api/telegram/send', async (req: Request, res: Response) => {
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

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
