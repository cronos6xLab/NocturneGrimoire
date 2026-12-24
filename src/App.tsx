import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Image as ImageIcon,
  Link2,
  Plus,
  Search,
  Send,
} from 'lucide-react';
import {
  BloodDripDivider,
  CathedralBackdrop,
  CategorySigilIcon,
  CrescentBrandMark,
  GothicCornerFiligree,
} from './components/GothicArt';
import { ParchmentDossier } from './components/ParchmentDossier';
import { TaskModal } from './components/TaskModal';
import { CategoriesView } from './components/CategoriesView';
import { TelegramView } from './components/TelegramView';
import { CalendarView } from './components/CalendarView';
import { ProfileView } from './components/ProfileView';
import { useGrimoireStore } from './hooks/useGrimoireStore';
import type {
  ActiveTab,
  TaskItem,
  TaskPriority,
  TelegramDispatchEvent,
  TelegramServerStatus,
} from './types/grimoire';
import {
  buildCastleMapNodes,
  computeHudStats,
  filterAndSortTasks,
  formatRelativeCountdown,
  formatTelegramTaskReminder,
  isTaskOverdue,
  PRIORITY_LABELS,
} from './utils/grimoireLogic';

const EMPTY_TELEGRAM_STATUS: TelegramServerStatus = {
  configured: false,
  source: 'none',
  botUsername: null,
  botFirstName: null,
  hasDefaultChatId: false,
  defaultChatIdMasked: null,
  scheduledCount: 0,
};

export default function App() {
  const store = useGrimoireStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('tareas');
  const [statusFilter, setStatusFilter] = useState<'todas' | 'pendientes' | 'proximas' | 'completadas'>('todas');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [priorityFilter, setPriorityFilter] = useState<'todas' | TaskPriority>('todas');
  const [searchQuery, setSearchQuery] = useState('');

  // On-demand detail view: null by default, opens ONLY when user selects a task
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [initialDateKey, setInitialDateKey] = useState<string | null>(null);

  const { markTaskNotified, recordNotificationLog, toggleTaskComplete, deleteTask } = store;

  const [telegramStatus, setTelegramStatus] = useState<TelegramServerStatus>(EMPTY_TELEGRAM_STATUS);
  const [sendingTelegramTaskId, setSendingTelegramTaskId] = useState<string | null>(null);
  const [bannerFeedback, setBannerFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const reconciledDispatchesRef = useRef<Set<string>>(new Set());
  const lastSchedulePayloadRef = useRef<string>('');
  const tasksRef = useRef(store.tasks);
  tasksRef.current = store.tasks;

  const reconcileServerDispatches = useCallback(
    async (dispatches?: TelegramDispatchEvent[]) => {
      if (!dispatches || dispatches.length === 0) return;

      const toAck: Array<{ taskId: string; triggerAtMs: number }> = [];
      for (const item of dispatches) {
        const key = `${item.taskId}:${item.sentAt}`;
        if (reconciledDispatchesRef.current.has(key)) continue;
        reconciledDispatchesRef.current.add(key);

        try {
          if (item.deliveryStatus === 'enviada') {
            const matchedTask = tasksRef.current.find((t) => t.id === item.taskId);
            if (matchedTask && !matchedTask.notified) {
              await markTaskNotified(matchedTask);
            }
          }
          await recordNotificationLog({
            taskId: item.taskId,
            taskTitle: item.taskTitle,
            chatId: item.chatId || '00000',
            deliveryStatus: item.deliveryStatus,
            detail: item.detail,
          });
          toAck.push({ taskId: item.taskId, triggerAtMs: item.triggerAtMs });
        } catch {
          reconciledDispatchesRef.current.delete(key);
        }
      }

      if (toAck.length > 0) {
        fetch('/api/telegram/dispatches/ack', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'NocturneGrimoire',
          },
          body: JSON.stringify({ items: toAck }),
        }).catch(() => {
          // Ignore transient ack failures
        });
      }
    },
    [markTaskNotified, recordNotificationLog]
  );

  const refreshTelegramStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/telegram/status');
      if (!res.ok) return;
      const data = (await res.json()) as TelegramServerStatus;
      setTelegramStatus(data);
      if (data.recentDispatches && data.recentDispatches.length > 0) {
        void reconcileServerDispatches(data.recentDispatches);
      }
    } catch {
      setTelegramStatus(EMPTY_TELEGRAM_STATUS);
    }
  }, [reconcileServerDispatches]);

  useEffect(() => {
    void refreshTelegramStatus();
  }, [refreshTelegramStatus]);

  useEffect(() => {
    if (!bannerFeedback) return;
    const t = setTimeout(() => setBannerFeedback(null), 5500);
    return () => clearTimeout(t);
  }, [bannerFeedback]);

  const categoryMap = useMemo(
    () => new Map(store.categories.map((c) => [c.id, c])),
    [store.categories]
  );

  const hudStats = useMemo(
    () => computeHudStats(store.tasks, 0, telegramStatus.configured),
    [store.tasks, telegramStatus.configured]
  );

  const castleRooms = useMemo(
    () => buildCastleMapNodes(store.categories, store.tasks),
    [store.categories, store.tasks]
  );

  const visibleTasks = useMemo(
    () =>
      filterAndSortTasks(store.tasks, {
        statusFilter,
        categoryId: categoryFilter,
        searchQuery,
        priorityFilter,
      }),
    [store.tasks, statusFilter, categoryFilter, searchQuery, priorityFilter]
  );

  // Detail modal opens strictly when selectedTaskId points to an existing task
  const selectedTask = useMemo(() => {
    if (!selectedTaskId) return null;
    return store.tasks.find((t) => t.id === selectedTaskId) ?? null;
  }, [selectedTaskId, store.tasks]);

  const sendTelegramText = useCallback(
    async (
      chatId: string,
      text: string,
      meta: { taskId: string; taskTitle: string }
    ): Promise<void> => {
      const effectiveChatId = chatId.trim();
      const res = await fetch('/api/telegram/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'NocturneGrimoire',
        },
        body: JSON.stringify({
          chatId: effectiveChatId,
          text,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; messageId?: number; error?: string };
      if (!res.ok || !data.ok) {
        const errMsg = data.error || 'No se pudo entregar el mensaje por Telegram.';
        await recordNotificationLog({
          taskId: meta.taskId,
          taskTitle: meta.taskTitle,
          chatId: effectiveChatId || '00000',
          deliveryStatus: 'error',
          detail: errMsg,
        });
        throw new Error(errMsg);
      }

      await recordNotificationLog({
        taskId: meta.taskId,
        taskTitle: meta.taskTitle,
        chatId: effectiveChatId || '00000',
        deliveryStatus: 'enviada',
        detail: data.messageId ? `Entregado (ID #${data.messageId})` : 'Entregado por Telegram',
      });
    },
    [recordNotificationLog]
  );

  const handleSendTaskTelegram = useCallback(
    async (task: TaskItem) => {
      const targetChat = store.profile.telegramChatId.trim();
      if (!telegramStatus.configured) {
        setBannerFeedback({
          type: 'err',
          text: 'Conecta primero tu bot en la sección Telegram para enviar recordatorios.',
        });
        setSelectedTaskId(null);
        setActiveTab('telegram');
        return;
      }
      if (!targetChat && !telegramStatus.hasDefaultChatId) {
        setBannerFeedback({
          type: 'err',
          text: 'Configura tu Chat ID en la sección Telegram para recibir mensajes.',
        });
        setSelectedTaskId(null);
        setActiveTab('telegram');
        return;
      }

      setSendingTelegramTaskId(task.id);
      try {
        const catName = categoryMap.get(task.categoryId)?.name || 'General';
        const message = formatTelegramTaskReminder(task, catName);
        await sendTelegramText(targetChat, message, {
          taskId: task.id,
          taskTitle: task.title,
        });
        await markTaskNotified(task);
        setBannerFeedback({
          type: 'ok',
          text: `Recordatorio enviado por Telegram: "${task.title}".`,
        });
      } catch (err) {
        setBannerFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Error al enviar el recordatorio.',
        });
      } finally {
        setSendingTelegramTaskId(null);
      }
    },
    [
      telegramStatus.configured,
      telegramStatus.hasDefaultChatId,
      store.profile.telegramChatId,
      categoryMap,
      sendTelegramText,
      markTaskNotified,
    ]
  );

  // Sync pending dated tasks to the single server-authoritative automatic Telegram scheduler
  useEffect(() => {
    if (!telegramStatus.configured || !store.profile.autoNotifyEnabled) return;
    const targetChat = store.profile.telegramChatId.trim();
    if (!targetChat && !telegramStatus.hasDefaultChatId) return;

    const reminders = store.tasks
      .filter((t) => t.status === 'pendiente' && t.reminderEnabled && !t.notified && Boolean(t.dueAt))
      .map((t) => {
        const dueMs = Date.parse(t.dueAt);
        const triggerAtMs = dueMs - store.profile.reminderMinutesBefore * 60_000;
        const catName = categoryMap.get(t.categoryId)?.name || 'General';
        return {
          taskId: t.id,
          taskTitle: t.title,
          chatId: targetChat,
          triggerAtMs,
          message: formatTelegramTaskReminder(t, catName),
        };
      })
      .filter((r) => Number.isFinite(r.triggerAtMs));

    const payloadJson = JSON.stringify({ reminders });
    if (lastSchedulePayloadRef.current === payloadJson) return;
    lastSchedulePayloadRef.current = payloadJson;

    fetch('/api/telegram/schedule', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'NocturneGrimoire',
      },
      body: payloadJson,
    })
      .then((res) => {
        if (!res.ok) {
          lastSchedulePayloadRef.current = '';
          return null;
        }
        return res.json();
      })
      .then(
        (
          data: {
            scheduledCount?: number;
            recentDispatches?: TelegramDispatchEvent[];
          } | null
        ) => {
          if (!data) return;
          if (typeof data.scheduledCount === 'number') {
            setTelegramStatus((prev) =>
              prev.scheduledCount === data.scheduledCount
                ? prev
                : { ...prev, scheduledCount: data.scheduledCount }
            );
          }
          if (data.recentDispatches && data.recentDispatches.length > 0) {
            void reconcileServerDispatches(data.recentDispatches);
          }
        }
      )
      .catch(() => {
        lastSchedulePayloadRef.current = '';
      });
  }, [
    telegramStatus.configured,
    telegramStatus.hasDefaultChatId,
    store.tasks,
    store.profile.autoNotifyEnabled,
    store.profile.telegramChatId,
    store.profile.reminderMinutesBefore,
    categoryMap,
    reconcileServerDispatches,
  ]);

  // Poll server dispatch state every 20s to mark server-sent reminders as notified & logged (no duplicate sends)
  useEffect(() => {
    if (!telegramStatus.configured || !store.profile.autoNotifyEnabled) return;
    const timer = setInterval(() => {
      void refreshTelegramStatus();
    }, 20_000);
    return () => clearInterval(timer);
  }, [telegramStatus.configured, store.profile.autoNotifyEnabled, refreshTelegramStatus]);

  const handleToggleTaskComplete = useCallback(
    async (task: TaskItem) => {
      try {
        await toggleTaskComplete(task);
      } catch (err) {
        setBannerFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'No se pudo actualizar el estado de la tarea.',
        });
      }
    },
    [toggleTaskComplete]
  );

  const handleDeleteTask = useCallback(
    async (task: TaskItem) => {
      try {
        await deleteTask(task);
        setSelectedTaskId((curr) => (curr === task.id ? null : curr));
        setBannerFeedback({
          type: 'ok',
          text: `Tarea "${task.title}" eliminada del grimorio.`,
        });
      } catch (err) {
        setBannerFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'No se pudo eliminar la tarea.',
        });
      }
    },
    [deleteTask]
  );

  const handleSendTestMessage = useCallback(
    async (chatId: string) => {
      const text = [
        'NOCTURNE GRIMOIRE — PRUEBA DE CONEXIÓN',
        '────────────────────────',
        'Tu bot de Telegram está enlazado correctamente y listo para enviarte recordatorios automáticos.',
      ].join('\n');
      await sendTelegramText(chatId, text, {
        taskId: '',
        taskTitle: 'Prueba de conexión del bot',
      });
    },
    [sendTelegramText]
  );

  const handleSendDailyDigest = useCallback(
    async (chatId: string) => {
      const pending = filterAndSortTasks(store.tasks, {
        statusFilter: 'pendientes',
        categoryId: 'todas',
        searchQuery: '',
        priorityFilter: 'todas',
      });
      const lines = pending.slice(0, 12).map((t) => {
        const cat = categoryMap.get(t.categoryId)?.name || 'General';
        return `• [${cat}] ${t.title} (${formatRelativeCountdown(t.dueAt)})`;
      });
      const text = [
        `NOCTURNE GRIMOIRE — RESUMEN DE PENDIENTES (${pending.length})`,
        '────────────────────────',
        ...lines,
      ].join('\n');
      await sendTelegramText(chatId, text, {
        taskId: '',
        taskTitle: `Resumen de pendientes (${pending.length})`,
      });
    },
    [store.tasks, categoryMap, sendTelegramText]
  );

  function openNewTaskModal(dateKey?: string) {
    setEditingTask(null);
    setInitialDateKey(dateKey ?? null);
    setIsTaskModalOpen(true);
  }

  function openEditTaskModal(task: TaskItem) {
    setSelectedTaskId(null);
    setEditingTask(task);
    setInitialDateKey(null);
    setIsTaskModalOpen(true);
  }

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'tareas', label: 'Tareas' },
    { id: 'calendario', label: 'Calendario' },
    { id: 'categorias', label: 'Categorías' },
    { id: 'perfil', label: 'Perfil' },
    { id: 'telegram', label: 'Telegram' },
  ];

  return (
    <div className="relative min-h-screen flex flex-col text-[#EDE3CE]">
      <CathedralBackdrop />

      {/* Strict 3-Zone Top Bar Contract: [Brand] — [5 Nav Links] — [1 Primary CTA] */}
      <header className="relative z-20 border-b border-[#6E5321]/75 bg-[#090C14]/92 backdrop-blur-sm">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('tareas')}
            className="cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
          >
            <CrescentBrandMark />
          </button>

          {/* Zone 2: 5 clean single-line navigation links (desktop) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative py-2 font-gothic text-sm font-semibold tracking-[0.1em] uppercase transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E6C67A] ${
                    active
                      ? 'text-[#F5EAD6]'
                      : 'text-[#A99F8C] hover:text-[#E6C67A]'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[1px] h-[2px] bg-gradient-to-r from-transparent via-[#C82333] to-transparent"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => openNewTaskModal()}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-gothic font-bold tracking-[0.08em] sm:tracking-[0.1em] uppercase border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] cursor-pointer transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
            >
              <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              Nueva tarea
            </button>
          </div>
        </div>

        {/* Mobile navigation row — proportional flex spacing so all 5 labels breathe at 390px */}
        <nav
          aria-label="Navegación móvil"
          className="md:hidden border-t border-[#6E5321]/45 px-2.5 py-1.5 flex items-center justify-between gap-1 bg-[#0B0E17]"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-1 py-2 text-center font-gothic text-[10px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-[#F5EAD6] border-b-2 border-[#C82333]'
                    : 'text-[#A99F8C]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Dedicated Screen Viewport */}
      <main className="relative z-10 flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {/* Cloud Sync Error Alert (dismissible, only appears on real cloud sync errors) */}
        {store.cloudError && (
          <div
            role="alert"
            className="px-4 py-3 text-sm font-mono border bg-[#361017] border-[#9E1B24] text-[#F8C6CB] flex items-center justify-between gap-4"
          >
            <span>{store.cloudError}</span>
            <button
              type="button"
              onClick={store.clearCloudError}
              className="text-xs underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Inline Feedback Alert */}
        {bannerFeedback && (
          <div
            role="status"
            className={`px-4 py-3 text-sm font-mono border flex items-center justify-between gap-4 ${
              bannerFeedback.type === 'ok'
                ? 'bg-[#102536] border-[#3B82C4] text-[#D8ECFF]'
                : 'bg-[#361017] border-[#9E1B24] text-[#F8C6CB]'
            }`}
          >
            <span>{bannerFeedback.text}</span>
            <button
              type="button"
              onClick={() => setBannerFeedback(null)}
              className="text-xs underline cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        <BloodDripDivider />

        {/* SCREEN 1: TAREAS (Full-width dedicated Grimoire Task List — detail opens ONLY on click) */}
        {activeTab === 'tareas' && (
          <section
            aria-label="Lista de tareas"
            className="gothic-stone-panel relative border border-[#6E5321]/80 p-4 sm:p-6 space-y-5"
          >
            <GothicCornerFiligree position="tl" tone="gold" />
            <GothicCornerFiligree position="tr" tone="gold" />
            <GothicCornerFiligree position="bl" tone="gold" />
            <GothicCornerFiligree position="br" tone="gold" />

            {/* Section Header + Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-gothic text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#F2E6CE]">
                  Grimorio de Tareas
                </h1>
                <p className="text-sm text-[#A99F8C]">
                  Pulsa cualquier tarea para abrir su pergamino con notas, imágenes y enlaces guardados.
                </p>
              </div>

              <div className="relative w-full sm:w-72 shrink-0">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-[#A99F8C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Buscar tareas"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar tarea..."
                  className="w-full pl-9 pr-3 py-2 bg-[#090C14] border border-[#6E5321]/75 text-sm text-[#EDE3CE] placeholder:text-[#777165] focus:outline-none focus:border-[#E6C67A]"
                />
              </div>
            </div>

            {/* Status Segmented Tabs + Priority Select */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#C8A253]/20">
              <div
                role="tablist"
                aria-label="Filtrar por estado"
                className="flex items-center justify-between w-full sm:inline-flex sm:w-auto gap-0.5 sm:gap-1 bg-[#090C14] p-1 border border-[#6E5321]/55"
              >
                {(
                  [
                    { id: 'todas', label: 'Todas' },
                    { id: 'pendientes', label: 'Pendientes' },
                    { id: 'proximas', label: 'Próximas' },
                    { id: 'completadas', label: 'Completadas' },
                  ] as const
                ).map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-2 sm:px-3 py-2 sm:py-1.5 text-[11px] sm:text-xs font-mono text-center cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#8A1620] text-[#F7EFE0] font-semibold'
                          : 'text-[#A99F8C] hover:text-[#EDE3CE]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between sm:justify-start gap-2">
                <label htmlFor="priority-filter" className="text-xs font-mono text-[#A99F8C]">
                  Prioridad
                </label>
                <select
                  id="priority-filter"
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value as 'todas' | TaskPriority)
                  }
                  className="px-2.5 py-1.5 bg-[#090C14] border border-[#6E5321]/70 text-xs font-mono text-[#EDE3CE] focus:outline-none focus:border-[#E6C67A]"
                >
                  <option value="todas">Todas</option>
                  <option value="critica">Crítica</option>
                  <option value="alta">Alta</option>
                  <option value="media">Media</option>
                  <option value="baja">Baja</option>
                </select>
              </div>
            </div>

            {/* Interactive Category Filter Bar */}
            <div
              aria-label="Filtrar por categoría"
              className="flex items-center gap-2 overflow-x-auto pb-1"
            >
              <button
                type="button"
                onClick={() => setCategoryFilter('todas')}
                aria-pressed={categoryFilter === 'todas'}
                className={`px-3 py-1.5 text-xs font-mono border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  categoryFilter === 'todas'
                    ? 'border-[#E6C67A] bg-[#201A14] text-[#F5EAD6]'
                    : 'border-[#2E374D] bg-[#0C101A] text-[#A99F8C] hover:text-[#EDE3CE]'
                }`}
              >
                Todas ({store.tasks.length})
              </button>
              {store.categories.map((cat) => {
                const active = categoryFilter === cat.id;
                const count = store.tasks.filter((t) => t.categoryId === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(active ? 'todas' : cat.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono border cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'border-[#E6C67A] bg-[#1D1821] text-[#F5EAD6]'
                        : 'border-[#2E374D] bg-[#0C101A] text-[#A99F8C] hover:text-[#EDE3CE]'
                    }`}
                  >
                    <CategorySigilIcon sigil={cat.sigil} color={cat.color} size={14} />
                    <span>{cat.name}</span>
                    <span className="tabular-nums text-[#8E8677]">{count}</span>
                  </button>
                );
              })}
            </div>

            {/* Loading State */}
            {store.loadingCloud ? (
              <div className="space-y-3" aria-busy="true">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-20 bg-[#141A28] border border-[#2C354A] opacity-60"
                  />
                ))}
              </div>
            ) : visibleTasks.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-[#6E5321]/60 bg-[#0B0E17]/70 space-y-3">
                <p className="font-gothic text-base font-bold text-[#E6C67A]">
                  No hay tareas en esta vista
                </p>
                <p className="text-sm text-[#A99F8C] max-w-md mx-auto">
                  {searchQuery || categoryFilter !== 'todas' || statusFilter !== 'todas'
                    ? 'Prueba limpiando los filtros actuales o agrega una nueva tarea en esta categoría.'
                    : 'Registra tu primera tarea con enlaces, imágenes y recordatorio automático por Telegram.'}
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  {(searchQuery || categoryFilter !== 'todas' || statusFilter !== 'todas') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCategoryFilter('todas');
                        setStatusFilter('todas');
                        setPriorityFilter('todas');
                      }}
                      className="px-4 py-2 text-xs font-mono border border-[#6E5321] text-[#EDE3CE] hover:bg-[#171E2E] cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNewTaskModal()}
                    className="px-4 py-2 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] cursor-pointer"
                  >
                    Crear tarea
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="task-list">
                {visibleTasks.map((task) => {
                  const cat = categoryMap.get(task.categoryId);
                  const overdue = isTaskOverdue(task);
                  const done = task.status === 'completada';

                  return (
                    <div
                      key={task.id}
                      className="grimoire-row border border-[#313B52]/90 px-3.5 py-3 flex items-center gap-3.5"
                    >
                      {/* Complete Checkbox Button (40px touch target on mobile) */}
                      <button
                        type="button"
                        onClick={() => void handleToggleTaskComplete(task)}
                        aria-label={
                          done
                            ? `Marcar "${task.title}" como pendiente`
                            : `Marcar "${task.title}" como completada`
                        }
                        aria-pressed={done}
                        className={`w-10 h-10 sm:w-8 sm:h-8 shrink-0 border flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#E6C67A] ${
                          done
                            ? 'bg-[#2E6EA3] border-[#7CC8FF] text-[#F5EAD6]'
                            : 'bg-[#090C14] border-[#C8A253]/75 hover:border-[#E6C67A] text-transparent hover:text-[#C8A253]/60'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>

                      {/* Clickable Task Row — Opens On-Demand Parchment Detail */}
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
                      >
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[#A99F8C] tabular-nums">
                          <span className="text-[#E6C67A]">
                            NO .{String(task.entryNumber).padStart(3, '0')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#DDD2BC]">
                            <CategorySigilIcon
                              sigil={cat?.sigil || 'crest'}
                              color={cat?.color || '#C8A253'}
                              size={12}
                            />
                            {cat?.name || 'General'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              task.priority === 'critica'
                                ? 'text-[#F05A66] font-semibold'
                                : task.priority === 'alta'
                                  ? 'text-[#E6C67A]'
                                  : 'text-[#A99F8C]'
                            }
                          >
                            {PRIORITY_LABELS[task.priority]}
                          </span>
                          {task.reminderEnabled && task.dueAt && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#7CC8FF]">
                                <Bell className="w-3 h-3" />
                                {task.notified ? 'Notificada' : 'Auto Telegram'}
                              </span>
                            </>
                          )}
                          {task.links.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#E6C67A]">
                                <Link2 className="w-3 h-3" />
                                {task.links.length} enlace{task.links.length === 1 ? '' : 's'}
                              </span>
                            </>
                          )}
                          {task.images.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#D8ECFF]">
                                <ImageIcon className="w-3 h-3" />
                                {task.images.length} img
                              </span>
                            </>
                          )}
                        </div>

                        <div
                          className={`mt-0.5 font-gothic text-[15px] sm:text-base font-semibold leading-snug truncate ${
                            done
                              ? 'line-through text-[#857F73]'
                              : 'text-[#F2E6CE]'
                          }`}
                        >
                          {task.title}
                        </div>

                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs font-mono tabular-nums">
                          <span
                            className={
                              done
                                ? 'text-[#7CC8FF]'
                                : overdue
                                  ? 'text-[#F05A66] font-semibold'
                                  : 'text-[#A99F8C]'
                            }
                          >
                            {done ? 'Completada' : formatRelativeCountdown(task.dueAt)}
                          </span>
                          <span aria-hidden="true" className="text-[#565E70]">
                            ·
                          </span>
                          <span className="text-[#8E8677]">+{task.xpReward} EXP</span>
                        </div>
                      </button>

                      {/* Quick Telegram Send Button (40px touch target) */}
                      <button
                        type="button"
                        onClick={() => void handleSendTaskTelegram(task)}
                        disabled={sendingTelegramTaskId === task.id}
                        aria-label={`Enviar recordatorio de "${task.title}" a Telegram`}
                        title="Enviar recordatorio a Telegram"
                        className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 flex items-center justify-center border border-[#3B82C4]/55 bg-[#102038] hover:bg-[#19355C] text-[#9FD2FF] disabled:opacity-50 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#67B8F7]"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* SCREEN 2: CALENDARIO */}
        {activeTab === 'calendario' && (
          <CalendarView
            tasks={store.tasks}
            categories={store.categories}
            onSelectTask={(task) => setSelectedTaskId(task.id)}
            onToggleTaskComplete={(task) => void handleToggleTaskComplete(task)}
            onCreateTaskForDate={(dateKey) => openNewTaskModal(dateKey)}
          />
        )}

        {/* SCREEN 3: CATEGORÍAS */}
        {activeTab === 'categorias' && (
          <CategoriesView
            categories={store.categories}
            tasks={store.tasks}
            onSaveCategory={async (payload) => {
              await store.saveCategory(payload);
              setBannerFeedback({
                type: 'ok',
                text: `Categoría "${payload.name}" guardada en el grimorio.`,
              });
            }}
            onDeleteCategory={async (cat) => {
              try {
                await store.deleteCategory(cat);
                if (categoryFilter === cat.id) setCategoryFilter('todas');
                setBannerFeedback({
                  type: 'ok',
                  text: `Categoría "${cat.name}" eliminada.`,
                });
              } catch (err) {
                setBannerFeedback({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'No se pudo eliminar la categoría.',
                });
              }
            }}
            onFilterByCategory={(catId) => {
              setCategoryFilter(catId);
              setActiveTab('tareas');
            }}
          />
        )}

        {/* SCREEN 4: PERFIL (HP/MP Vitality HUD, Castle Minimap, Cloud Sync, Chronicle) */}
        {activeTab === 'perfil' && (
          <ProfileView
            user={store.user}
            authBusy={store.authBusy}
            authError={store.authError}
            stats={hudStats}
            rooms={castleRooms}
            tasks={store.tasks}
            categories={store.categories}
            telegramConnected={telegramStatus.configured}
            activeCategoryFilter={categoryFilter}
            onSignIn={() => void store.signInWithGoogle()}
            onSignOut={() => void store.signOutUser()}
            onSelectCastleCategory={(catId) => {
              setCategoryFilter(catId);
              setActiveTab('tareas');
            }}
            onReopenTask={(t) => void handleToggleTaskComplete(t)}
            onDeleteTask={(t) => void handleDeleteTask(t)}
          />
        )}

        {/* SCREEN 5: TELEGRAM */}
        {activeTab === 'telegram' && (
          <TelegramView
            profile={store.profile}
            serverStatus={telegramStatus}
            logs={store.logs}
            pendingCount={hudStats.pendingCount}
            onRefreshStatus={refreshTelegramStatus}
            onSavePreferences={async (prefs) => {
              await store.saveTelegramPreferences(prefs);
            }}
            onSendTestMessage={handleSendTestMessage}
            onSendDailyDigest={handleSendDailyDigest}
          />
        )}
      </main>

      {/* ON-DEMAND PARCHMENT DETAIL OVERLAY (Visible ONLY when a task is clicked) */}
      <ParchmentDossier
        task={selectedTask}
        category={selectedTask ? categoryMap.get(selectedTask.categoryId) : undefined}
        sendingTelegram={
          Boolean(selectedTask) && sendingTelegramTaskId === selectedTask?.id
        }
        onClose={() => setSelectedTaskId(null)}
        onToggleComplete={(t) => void handleToggleTaskComplete(t)}
        onEdit={openEditTaskModal}
        onDelete={(t) => void handleDeleteTask(t)}
        onSendTelegram={(t) => void handleSendTaskTelegram(t)}
      />

      {/* CREATE / EDIT TASK PARCHMENT MODAL */}
      <TaskModal
        isOpen={isTaskModalOpen}
        editingTask={editingTask}
        categories={store.categories}
        defaultCategoryId={categoryFilter}
        initialDateKey={initialDateKey}
        onClose={() => {
          setIsTaskModalOpen(false);
          setEditingTask(null);
          setInitialDateKey(null);
        }}
        onSave={async (payload) => {
          const saved = await store.saveTask(payload);
          setBannerFeedback({
            type: 'ok',
            text: payload.id
              ? `Tarea "${saved.title}" actualizada.`
              : saved.dueAt && saved.reminderEnabled
                ? `Tarea "${saved.title}" creada con recordatorio automático en Telegram.`
                : `Tarea "${saved.title}" agregada al grimorio.`,
          });
        }}
      />
    </div>
  );
}
