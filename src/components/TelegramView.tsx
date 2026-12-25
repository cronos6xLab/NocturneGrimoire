import { useEffect, useState, type FormEvent } from 'react';
import { Bell, CheckCircle2, KeyRound, RefreshCw, Search, Send, Unlink } from 'lucide-react';
import type {
  NotificationLog,
  TelegramServerStatus,
  UserProfile,
} from '../types/grimoire';
import {
  formatSpanishDateTime,
  validateTelegramBotToken,
  validateTelegramChatId,
} from '../utils/grimoireLogic';
import { telegramApiFetch } from '../utils/telegramApi';
import { GothicCornerFiligree } from './GothicArt';

interface TelegramViewProps {
  profile: UserProfile;
  serverStatus: TelegramServerStatus;
  statusError?: string | null;
  logs: NotificationLog[];
  pendingCount: number;
  onRefreshStatus: () => Promise<void>;
  onSavePreferences: (prefs: {
    telegramChatId: string;
    reminderMinutesBefore: number;
    autoNotifyEnabled: boolean;
  }) => Promise<void> | void;
  onSendTestMessage: (chatId: string) => Promise<void>;
  onSendDailyDigest: (chatId: string) => Promise<void>;
}

interface DetectedChat {
  chatId: string;
  label: string;
  type: string;
}

type TelegramSection = 'conexion' | 'destinatario' | 'historial';

export function TelegramView({
  profile,
  serverStatus,
  statusError,
  logs,
  pendingCount,
  onRefreshStatus,
  onSavePreferences,
  onSendTestMessage,
  onSendDailyDigest,
}: TelegramViewProps) {
  const [activeSection, setActiveSection] = useState<TelegramSection>('conexion');
  const [chatIdInput, setChatIdInput] = useState(profile.telegramChatId);
  const [minutesBefore, setMinutesBefore] = useState(profile.reminderMinutesBefore);
  const [autoNotify, setAutoNotify] = useState(profile.autoNotifyEnabled);
  const [sessionToken, setSessionToken] = useState('');

  const [tokenFeedback, setTokenFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [chatFeedback, setChatFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [detectedChats, setDetectedChats] = useState<DetectedChat[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Sync form inputs whenever profile hydrates from Firestore (e.g., after Google sign-in)
  useEffect(() => {
    setChatIdInput(profile.telegramChatId);
    setMinutesBefore(profile.reminderMinutesBefore);
    setAutoNotify(profile.autoNotifyEnabled);
  }, [
    profile.ownerId,
    profile.telegramChatId,
    profile.reminderMinutesBefore,
    profile.autoNotifyEnabled,
  ]);

  async function handleLinkSessionBot(e: FormEvent) {
    e.preventDefault();
    const err = validateTelegramBotToken(sessionToken);
    if (err) {
      setTokenFeedback({ type: 'err', text: err });
      return;
    }

    setBusyAction('link-token');
    setTokenFeedback(null);
    try {
      const result = await telegramApiFetch<{
        ok?: boolean;
        botUsername?: string;
        botFirstName?: string;
        error?: string;
      }>('/api/telegram/session-bot', {
        method: 'POST',
        body: { botToken: sessionToken.trim() },
      });
      if (!result.ok || !result.data?.ok) {
        setTokenFeedback({
          type: 'err',
          text:
            result.error ||
            result.data?.error ||
            'No se pudo verificar el token con Telegram.',
        });
        return;
      }
      setSessionToken('');
      await onRefreshStatus();
      setTokenFeedback({
        type: 'ok',
        text: `Bot vinculado en el servidor: @${result.data.botUsername || result.data.botFirstName || 'TelegramBot'}.`,
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleUnlinkSessionBot() {
    setBusyAction('unlink-token');
    try {
      const result = await telegramApiFetch<{ ok?: boolean; error?: string }>(
        '/api/telegram/session-bot',
        { method: 'DELETE' }
      );
      if (!result.ok) {
        setTokenFeedback({
          type: 'err',
          text: result.error || 'No se pudo desconectar el token de sesión.',
        });
        return;
      }
      await onRefreshStatus();
      setTokenFeedback({ type: 'ok', text: 'Token de sesión desconectado del servidor.' });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDetectChat() {
    setBusyAction('detect-chat');
    setChatFeedback(null);
    try {
      const result = await telegramApiFetch<{
        ok?: boolean;
        chats?: DetectedChat[];
        error?: string;
      }>('/api/telegram/detect-chat', { method: 'POST' });
      if (!result.ok || !result.data?.ok) {
        setChatFeedback({
          type: 'err',
          text:
            result.error ||
            result.data?.error ||
            'No se pudieron detectar chats recientes.',
        });
        return;
      }
      const found = result.data.chats ?? [];
      setDetectedChats(found);
      if (found.length === 0) {
        setChatFeedback({
          type: 'err',
          text: 'No hay mensajes recientes. Abre tu bot en Telegram, envía /start y vuelve a detectar.',
        });
      } else {
        setChatIdInput(found[0].chatId);
        setChatFeedback({
          type: 'ok',
          text: `Se detectó el chat "${found[0].label}" (${found[0].chatId}). Guarda los cambios para aplicarlo.`,
        });
      }
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSavePrefs(e: FormEvent) {
    e.preventDefault();
    if (chatIdInput.trim()) {
      const err = validateTelegramChatId(chatIdInput);
      if (err) {
        setChatFeedback({ type: 'err', text: err });
        return;
      }
    }
    setBusyAction('save-prefs');
    setChatFeedback(null);
    try {
      await onSavePreferences({
        telegramChatId: chatIdInput.trim(),
        reminderMinutesBefore: minutesBefore,
        autoNotifyEnabled: autoNotify,
      });
      setChatFeedback({ type: 'ok', text: 'Preferencias de Telegram guardadas correctamente.' });
    } catch (err) {
      setChatFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'No se pudieron guardar las preferencias.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleTestSend() {
    const targetChat = chatIdInput.trim();
    if (targetChat) {
      const err = validateTelegramChatId(targetChat);
      if (err) {
        setChatFeedback({ type: 'err', text: err });
        return;
      }
    } else if (!serverStatus.hasDefaultChatId) {
      setChatFeedback({
        type: 'err',
        text: 'Ingresa tu Chat ID antes de enviar un mensaje de prueba.',
      });
      return;
    }

    setBusyAction('test-send');
    setChatFeedback(null);
    try {
      await onSendTestMessage(targetChat);
      setChatFeedback({ type: 'ok', text: 'Mensaje de prueba enviado a Telegram.' });
    } catch (err) {
      setChatFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al enviar el mensaje de prueba.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDigestSend() {
    const targetChat = chatIdInput.trim();
    if (targetChat) {
      const err = validateTelegramChatId(targetChat);
      if (err) {
        setChatFeedback({ type: 'err', text: err });
        return;
      }
    } else if (!serverStatus.hasDefaultChatId) {
      setChatFeedback({
        type: 'err',
        text: 'Ingresa tu Chat ID antes de enviar el resumen.',
      });
      return;
    }

    setBusyAction('digest-send');
    setChatFeedback(null);
    try {
      await onSendDailyDigest(targetChat);
      setChatFeedback({ type: 'ok', text: 'Resumen de tareas pendientes enviado a Telegram.' });
    } catch (err) {
      setChatFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error al enviar el resumen.',
      });
    } finally {
      setBusyAction(null);
    }
  }

  const tabs: { id: TelegramSection; label: string }[] = [
    { id: 'conexion', label: 'Conexión del bot' },
    { id: 'destinatario', label: 'Destinatario y avisos' },
    { id: 'historial', label: `Historial (${logs.length})` },
  ];

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Sub-navigation unified with Profile & Categories crimson/gold segmented tabs */}
      <div
        role="tablist"
        aria-label="Secciones de Telegram"
        className="inline-flex flex-nowrap items-center gap-1 bg-[#090C14] p-1 border border-[#6E5321]/65 overflow-x-auto max-w-full"
      >
        {tabs.map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveSection(tab.id)}
              className={`px-3.5 py-2 text-xs font-gothic font-semibold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#8A1620] text-[#F7EFE0]'
                  : 'text-[#A99F8C] hover:text-[#EDE3CE]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeSection === 'conexion' && (
        <section
          aria-label="Conexión con bot de Telegram"
          className="gothic-stone-panel relative border border-[#3B82C4]/65 p-5 sm:p-6 space-y-5"
        >
          <GothicCornerFiligree position="tl" tone="silver" />
          <GothicCornerFiligree position="tr" tone="silver" />
          <GothicCornerFiligree position="bl" tone="silver" />
          <GothicCornerFiligree position="br" tone="silver" />

          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#3B82C4]/25">
            <div>
              <h2 className="font-gothic text-lg font-bold tracking-[0.1em] text-[#F2E6CE] uppercase">
                Bot de Telegram
              </h2>
              <p className="mt-1 text-sm text-[#A99F8C]">
                Conecta tu bot de <span className="font-mono text-[#D8ECFF]">@BotFather</span> mediante el servidor seguro para recibir recordatorios automáticos reales.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onRefreshStatus()}
              aria-label="Actualizar estado del bot"
              className="p-2.5 border border-[#3B82C4]/50 bg-[#122847]/60 hover:bg-[#19365E] text-[#D8ECFF] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {/* Real Connection State */}
          <div className="p-4 bg-[#0B0F1A] border border-[#3B82C4]/40 space-y-2 font-mono text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A99F8C]">Estado del bot</span>
              <span
                className={
                  serverStatus.configured
                    ? 'text-[#7CC8FF] font-semibold inline-flex items-center gap-1.5'
                    : 'text-[#E6C67A] font-semibold'
                }
              >
                {serverStatus.configured ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Conectado (@{serverStatus.botUsername || serverStatus.botFirstName})
                  </>
                ) : (
                  'Pendiente de vincular'
                )}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A99F8C]">Origen del token</span>
              <span className="text-[#EDE3CE]">
                {serverStatus.source === 'env'
                  ? 'Variable TELEGRAM_BOT_TOKEN (Secrets)'
                  : serverStatus.source === 'session'
                    ? 'Sesión activa en servidor'
                    : 'Ninguno'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#A99F8C]">Recordatorios automáticos en servidor</span>
              <span className="tabular-nums text-[#7CC8FF] font-semibold">
                {serverStatus.scheduledCount ?? 0} programado{(serverStatus.scheduledCount ?? 0) === 1 ? '' : 's'}
              </span>
            </div>
            {serverStatus.hasDefaultChatId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#A99F8C]">Chat ID por defecto</span>
                <span className="text-[#EDE3CE]">{serverStatus.defaultChatIdMasked}</span>
              </div>
            )}
          </div>

          {statusError && (
            <div
              role="alert"
              className="p-3.5 bg-[#3A1118] border border-[#9E1B24] text-[#F8C6CB] text-xs font-mono space-y-2.5"
            >
              <p>{statusError}</p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void onRefreshStatus()}
                  className="px-3 py-1.5 border border-[#C8A253]/70 bg-[#5C1219] hover:bg-[#7A1821] text-[#F7EFE0] cursor-pointer"
                >
                  Reintentar conexión
                </button>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3 py-1.5 border border-[#F8C6CB]/45 bg-transparent hover:bg-[#4D151D] text-[#F8C6CB] cursor-pointer"
                >
                  Recargar página
                </button>
              </div>
            </div>
          )}

          {!statusError && !serverStatus.configured && serverStatus.configHint && (
            <div
              role="status"
              className="p-3.5 bg-[#2A1F0E] border border-[#C8A253]/70 text-[#F2E0B6] text-xs font-mono leading-relaxed"
            >
              {serverStatus.configHint}
            </div>
          )}

          {/* Step-by-step instructions */}
          <ol className="space-y-2 text-sm text-[#C7BDA9] list-decimal list-inside">
            <li>
              Abre <span className="font-mono text-[#E6C67A]">@BotFather</span> en Telegram y ejecuta{' '}
              <span className="font-mono text-[#D8ECFF]">/newbot</span> para obtener tu token.
            </li>
            <li>
              Para conexión permanente, guarda <span className="font-mono text-[#E6C67A]">TELEGRAM_BOT_TOKEN</span> en los Secrets del servidor, o vincúlalo temporalmente abajo para probar al instante.
            </li>
            <li>
              Envía <span className="font-mono text-[#D8ECFF]">/start</span> a tu bot en Telegram y configura tu destinatario en la pestaña <strong className="text-[#EDE3CE]">Destinatario y avisos</strong>.
            </li>
          </ol>

          {/* Session token linker (hidden when server already uses permanent Secrets token) */}
          {serverStatus.configured && serverStatus.source === 'env' ? (
            <div className="pt-3 border-t border-[#3B82C4]/25">
              <p className="p-3 bg-[#102A3A] border border-[#3B82C4]/60 text-xs font-mono text-[#CBE7FF]">
                El bot @{serverStatus.botUsername || serverStatus.botFirstName} ya está conectado de forma permanente mediante Secrets del servidor. No necesitas volver a pegar el token aquí.
              </p>
            </div>
          ) : (
            <form onSubmit={handleLinkSessionBot} className="pt-3 border-t border-[#3B82C4]/25 space-y-3">
              <label
                htmlFor="telegram-session-token"
                className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#D8ECFF]"
              >
                Vincular token en sesión del servidor
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="telegram-session-token"
                  type="password"
                  autoComplete="off"
                  value={sessionToken}
                  onChange={(e) => setSessionToken(e.target.value)}
                  placeholder="123456789:AAHdqTcvCH1vGWJxf..."
                  className="flex-1 px-3 py-2 bg-[#090D16] border border-[#3B82C4]/50 text-[#EDE3CE] placeholder:text-[#68738A] font-mono text-base focus:outline-none focus:border-[#67B8F7]"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'link-token'}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-mono font-semibold border border-[#67B8F7]/70 bg-[#122847] hover:bg-[#1B3B66] text-[#D8ECFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  {busyAction === 'link-token' ? 'Validando...' : 'Conectar bot'}
                </button>
              </div>
              <p className="text-xs text-[#8E8677]">
                El token se valida y mantiene únicamente en memoria del servidor; nunca se guarda en el navegador ni en la base de datos.
              </p>

              {serverStatus.source === 'session' && (
                <button
                  type="button"
                  onClick={() => void handleUnlinkSessionBot()}
                  disabled={busyAction === 'unlink-token'}
                  className="inline-flex items-center gap-1.5 text-xs font-mono text-[#F4B6BC] hover:underline cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Desconectar token de sesión
                </button>
              )}

              {tokenFeedback && (
                <p
                  role="status"
                  className={`p-2.5 text-xs font-mono border ${
                    tokenFeedback.type === 'ok'
                      ? 'bg-[#102A3A] border-[#3B82C4] text-[#CBE7FF]'
                      : 'bg-[#3A1118] border-[#9E1B24] text-[#F8C6CB]'
                  }`}
                >
                  {tokenFeedback.text}
                </p>
              )}
            </form>
          )}
        </section>
      )}

      {activeSection === 'destinatario' && (
        <section
          aria-label="Destinatario y programación de alertas"
          className="aged-parchment relative border-2 border-[#C8A253]"
        >
          <GothicCornerFiligree position="tl" tone="crimson" />
          <GothicCornerFiligree position="tr" tone="crimson" />
          <GothicCornerFiligree position="bl" tone="crimson" />
          <GothicCornerFiligree position="br" tone="crimson" />

          <div className="px-5 py-3.5 bg-[#111521] border-b border-[#C8A253]/70">
            <h2 className="font-gothic text-sm font-bold tracking-[0.12em] text-[#F2E6CE] uppercase">
              Destinatario y Recordatorios Automáticos
            </h2>
          </div>

          <form onSubmit={handleSavePrefs} className="p-5 sm:p-6 space-y-4">
            {chatFeedback && (
              <div
                role="status"
                className={`p-3 text-xs font-mono border ${
                  chatFeedback.type === 'ok'
                    ? 'bg-[#173A2B] border-[#2E7D5B] text-[#E6F8EE]'
                    : 'bg-[#7D141D] border-[#4A0B11] text-[#F7EFE0]'
                }`}
              >
                {chatFeedback.text}
              </div>
            )}

            <p className="text-sm text-[#3A2513]">
              Cada vez que asignes fecha y hora a una tarea, el bot programará automáticamente la notificación en Telegram con la anticipación elegida aquí.
            </p>

            <div>
              <label
                htmlFor="telegram-chat-id"
                className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-1.5"
              >
                Tu Chat ID de Telegram
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="telegram-chat-id"
                  type="text"
                  value={chatIdInput}
                  onChange={(e) => setChatIdInput(e.target.value)}
                  placeholder="Ej. 512345678 o -1001234567890"
                  className="flex-1 px-3 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] font-mono text-base focus:outline-none focus:border-[#8A1620]"
                />
                <button
                  type="button"
                  onClick={() => void handleDetectChat()}
                  disabled={busyAction === 'detect-chat'}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono font-semibold border border-[#7A5932] bg-[#D6C198] hover:bg-[#CBB385] text-[#23170F] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-3.5 h-3.5" />
                  {busyAction === 'detect-chat' ? 'Buscando...' : 'Detectar Chat ID'}
                </button>
              </div>
            </div>

            {detectedChats.length > 0 && (
              <div className="space-y-1.5">
                <span className="block text-xs font-mono text-[#5B4024]">
                  Chats detectados recientemente:
                </span>
                <div className="flex flex-wrap gap-2">
                  {detectedChats.map((c) => (
                    <button
                      key={c.chatId}
                      type="button"
                      onClick={() => setChatIdInput(c.chatId)}
                      className="px-2.5 py-1 text-xs font-mono border border-[#7A5932] bg-[#F5ECD7] hover:bg-[#E7D5AE] text-[#1F150E] cursor-pointer"
                    >
                      {c.label} ({c.chatId})
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label
                  htmlFor="reminder-minutes-select"
                  className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-1.5"
                >
                  Anticipación del aviso
                </label>
                <select
                  id="reminder-minutes-select"
                  value={minutesBefore}
                  onChange={(e) => setMinutesBefore(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] text-base focus:outline-none focus:border-[#8A1620]"
                >
                  <option value={0}>A la hora exacta</option>
                  <option value={15}>15 minutos antes</option>
                  <option value={30}>30 minutos antes</option>
                  <option value={60}>1 hora antes</option>
                  <option value={120}>2 horas antes</option>
                  <option value={1440}>1 día antes</option>
                </select>
              </div>

              <label className="flex items-center gap-2.5 py-2.5 px-3 bg-[#D8C59E]/80 border border-[#8E6C42]/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoNotify}
                  onChange={(e) => setAutoNotify(e.target.checked)}
                  className="w-4 h-4 accent-[#8A1620]"
                />
                <span className="text-sm font-semibold text-[#23170F]">
                  Avisos automáticos activos
                </span>
              </label>
            </div>

            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={busyAction === 'save-prefs'}
                className="flex-1 min-w-[140px] px-4 py-2.5 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {busyAction === 'save-prefs' ? 'Guardando...' : 'Guardar ajustes'}
              </button>

              <button
                type="button"
                onClick={() => void handleTestSend()}
                disabled={busyAction === 'test-send'}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-mono font-semibold border border-[#1B3B66] bg-[#122847] hover:bg-[#1B3B66] text-[#D8ECFF] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {busyAction === 'test-send' ? 'Enviando...' : 'Probar envío'}
              </button>

              <button
                type="button"
                onClick={() => void handleDigestSend()}
                disabled={busyAction === 'digest-send' || pendingCount === 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-mono font-semibold border border-[#7A5932] bg-[#F5ECD7] hover:bg-[#E7D5AE] text-[#23170F] disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Bell className="w-3.5 h-3.5" />
                Enviar resumen ({pendingCount})
              </button>
            </div>
          </form>
        </section>
      )}

      {activeSection === 'historial' && (
        <section
          aria-label="Historial de notificaciones enviadas"
          className="gothic-stone-panel relative border border-[#6E5321]/75 p-5 sm:p-6"
        >
          <GothicCornerFiligree position="tl" tone="gold" />
          <GothicCornerFiligree position="tr" tone="gold" />
          <GothicCornerFiligree position="bl" tone="gold" />
          <GothicCornerFiligree position="br" tone="gold" />

          <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#C8A253]/25">
            <h3 className="font-gothic text-base font-bold tracking-[0.1em] text-[#F2E6CE] uppercase">
              Registro de Envíos por Telegram
            </h3>
            <span className="font-mono tabular-nums text-xs text-[#A99F8C]">
              {logs.length} evento{logs.length === 1 ? '' : 's'}
            </span>
          </div>

          {logs.length === 0 ? (
            <p className="mt-4 text-sm text-[#A99F8C]">
              Todavía no se han enviado alertas por Telegram. Cuando envíes una prueba o un recordatorio automático de tarea, aparecerá aquí con su hora y resultado.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#C8A253]/20 text-[11px] font-mono uppercase tracking-wider text-[#A99F8C]">
                    <th className="py-2 pr-4">Fecha</th>
                    <th className="py-2 pr-4">Tarea / Mensaje</th>
                    <th className="py-2 pr-4">Estado</th>
                    <th className="py-2">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#C8A253]/12 text-sm">
                  {logs.map((entry) => (
                    <tr key={entry.id} className="hover:bg-[#192030]/60">
                      <td className="py-2.5 pr-4 font-mono tabular-nums text-xs text-[#A99F8C] whitespace-nowrap">
                        {formatSpanishDateTime(entry.createdAt)}
                      </td>
                      <td className="py-2.5 pr-4 text-[#EDE3CE] font-medium">
                        {entry.taskTitle}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-xs whitespace-nowrap">
                        <span
                          className={
                            entry.deliveryStatus === 'enviada'
                              ? 'text-[#7CC8FF] font-semibold'
                              : 'text-[#F05A66] font-semibold'
                          }
                        >
                          {entry.deliveryStatus === 'enviada' ? 'Enviada' : 'Error'}
                        </span>
                      </td>
                      <td className="py-2.5 text-xs font-mono text-[#A99F8C]">
                        {entry.detail}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
