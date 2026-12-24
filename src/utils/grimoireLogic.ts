import type {
  CastleRoomNode,
  CategorySigil,
  HudStats,
  TaskCategory,
  TaskItem,
  TaskPriority,
} from '../types/grimoire';

// Validation constants synchronized verbatim with firebase-blueprint.json
export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  CHAT_ID_PATTERN: /^-?[0-9]{5,20}$/,
  TELEGRAM_TOKEN_PATTERN: /^\d{6,15}:[A-Za-z0-9_-]{20,64}$/,
  TASK_TITLE_MAX: 120,
  TASK_NOTES_MAX: 1000,
  CATEGORY_NAME_MAX: 48,
  CATEGORY_DESC_MAX: 200,
  WING_CODE_MAX: 24,
  DISPLAY_NAME_MAX: 80,
  MAX_LINKS: 10,
  MAX_IMAGES: 4,
  LINK_TITLE_MAX: 80,
  LINK_URL_MAX: 500,
  IMAGE_URL_MAX: 90000,
} as const;

export const ALLOWED_SIGILS: readonly CategorySigil[] = [
  'crest',
  'grimoire',
  'chalice',
  'blade',
  'lantern',
  'crown',
  'raven',
  'hourglass',
] as const;

export const PRIORITY_XP: Record<TaskPriority, number> = {
  baja: 35,
  media: 65,
  alta: 110,
  critica: 180,
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
};

export function getXpForPriority(priority: TaskPriority): number {
  return PRIORITY_XP[priority] ?? 65;
}

export function calculateLevelFromXp(xp: number): {
  level: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpSpanForLevel: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let threshold = 0;
  let span = 150;

  while (safeXp >= threshold + span && level < 99) {
    threshold += span;
    level += 1;
    span = 150 + (level - 1) * 75;
  }

  return {
    level,
    nextLevelXp: threshold + span - safeXp,
    xpIntoLevel: safeXp - threshold,
    xpSpanForLevel: span,
  };
}

export function isTaskOverdue(task: Pick<TaskItem, 'status' | 'dueAt'>, nowMs: number = Date.now()): boolean {
  if (task.status === 'completada' || !task.dueAt) return false;
  const parsed = Date.parse(task.dueAt);
  if (Number.isNaN(parsed)) return false;
  return parsed < nowMs;
}

export function isTaskDueSoon(
  task: Pick<TaskItem, 'status' | 'dueAt'>,
  windowMinutes: number,
  nowMs: number = Date.now()
): boolean {
  if (task.status === 'completada' || !task.dueAt) return false;
  const parsed = Date.parse(task.dueAt);
  if (Number.isNaN(parsed)) return false;
  const diffMs = parsed - nowMs;
  return diffMs > 0 && diffMs <= windowMinutes * 60_000;
}

export function computeHudStats(
  tasks: TaskItem[],
  bonusXp: number = 0,
  telegramConnected: boolean = false,
  nowMs: number = Date.now()
): HudStats {
  const completedTasks = tasks.filter((t) => t.status === 'completada');
  const pendingTasks = tasks.filter((t) => t.status === 'pendiente');
  const overdueTasks = pendingTasks.filter((t) => isTaskOverdue(t, nowMs));

  const earnedXp = completedTasks.reduce((sum, t) => sum + (t.xpReward || getXpForPriority(t.priority)), 0) + bonusXp;
  const levelInfo = calculateLevelFromXp(earnedXp);

  const hpMax = 280 + levelInfo.level * 20;
  const overduePenalty = overdueTasks.length * 42;
  const hpCurrent = Math.max(20, hpMax - overduePenalty);

  const mpMax = 100 + levelInfo.level * 10;
  const reminderArmedCount = pendingTasks.filter((t) => t.reminderEnabled).length;
  const mpBase = telegramConnected ? mpMax : Math.round(mpMax * 0.65);
  const mpCurrent = Math.min(mpMax, Math.max(15, mpBase - Math.max(0, overdueTasks.length * 8) + reminderArmedCount * 4));

  const totalTasks = tasks.length;
  const completionRate = totalTasks === 0 ? 0 : Math.round((completedTasks.length / totalTasks) * 100);

  let statusLabel: HudStats['statusLabel'] = 'BUENO';
  if (totalTasks > 0 && pendingTasks.length === 0) {
    statusLabel = 'VICTORIA';
  } else if (overdueTasks.length >= 2) {
    statusLabel = 'ASEDIO';
  } else if (overdueTasks.length === 1) {
    statusLabel = 'ALERTA';
  }

  return {
    level: levelInfo.level,
    xp: earnedXp,
    nextLevelXp: levelInfo.nextLevelXp,
    xpIntoLevel: levelInfo.xpIntoLevel,
    xpSpanForLevel: levelInfo.xpSpanForLevel,
    hpCurrent,
    hpMax,
    mpCurrent,
    mpMax,
    totalTasks,
    pendingCount: pendingTasks.length,
    completedCount: completedTasks.length,
    overdueCount: overdueTasks.length,
    completionRate,
    statusLabel,
  };
}

// Deterministic Castlevania DS-inspired castle wing coordinates on a 14x9 grid
const CASTLE_LAYOUT_SLOTS: Array<{ x: number; y: number; w: number; h: number }> = [
  { x: 2, y: 6, w: 3, h: 1 }, // Entry Corridor
  { x: 5, y: 5, w: 2, h: 2 }, // Grand Library
  { x: 7, y: 5, w: 3, h: 1 }, // Chapel Wing
  { x: 6, y: 3, w: 2, h: 2 }, // Clock Tower
  { x: 8, y: 3, w: 3, h: 1 }, // Alchemy Lab
  { x: 4, y: 3, w: 2, h: 1 }, // Armory
  { x: 7, y: 1, w: 2, h: 2 }, // Keep Spire
  { x: 3, y: 1, w: 3, h: 1 }, // Observatory
  { x: 10, y: 5, w: 2, h: 2 }, // Crypt
  { x: 1, y: 4, w: 3, h: 1 }, // Gatehouse
];

export function buildCastleMapNodes(
  categories: TaskCategory[],
  tasks: TaskItem[],
  nowMs: number = Date.now()
): CastleRoomNode[] {
  return categories.map((cat, idx) => {
    const slot = CASTLE_LAYOUT_SLOTS[idx % CASTLE_LAYOUT_SLOTS.length];
    const catTasks = tasks.filter((t) => t.categoryId === cat.id);
    const completed = catTasks.filter((t) => t.status === 'completada').length;
    const overdue = catTasks.filter((t) => isTaskOverdue(t, nowMs)).length;

    return {
      id: `room-${cat.id}`,
      categoryId: cat.id,
      categoryName: cat.name,
      wingCode: cat.wingCode,
      color: cat.color,
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      totalTasks: catTasks.length,
      completedTasks: completed,
      overdueTasks: overdue,
      explored: catTasks.length > 0,
      cleared: catTasks.length > 0 && completed === catTasks.length,
    };
  });
}

export interface TaskFilterOptions {
  statusFilter: 'todas' | 'pendientes' | 'completadas' | 'proximas';
  categoryId: string; // 'todas' or category.id
  searchQuery: string;
  priorityFilter: 'todas' | TaskPriority;
}

export function filterAndSortTasks(
  tasks: TaskItem[],
  options: TaskFilterOptions,
  nowMs: number = Date.now()
): TaskItem[] {
  const q = options.searchQuery.trim().toLowerCase();

  const filtered = tasks.filter((task) => {
    if (options.categoryId !== 'todas' && task.categoryId !== options.categoryId) {
      return false;
    }
    if (options.priorityFilter !== 'todas' && task.priority !== options.priorityFilter) {
      return false;
    }
    if (options.statusFilter === 'pendientes' && task.status !== 'pendiente') {
      return false;
    }
    if (options.statusFilter === 'completadas' && task.status !== 'completada') {
      return false;
    }
    if (options.statusFilter === 'proximas') {
      if (task.status !== 'pendiente' || !task.dueAt) return false;
      const dueMs = Date.parse(task.dueAt);
      if (Number.isNaN(dueMs)) return false;
      // Within next 72 hours or overdue
      if (dueMs - nowMs > 72 * 3600_000) return false;
    }
    if (q) {
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchNotes = task.notes.toLowerCase().includes(q);
      if (!matchTitle && !matchNotes) return false;
    }
    return true;
  });

  const priorityRank: Record<TaskPriority, number> = {
    critica: 4,
    alta: 3,
    media: 2,
    baja: 1,
  };

  return [...filtered].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'pendiente' ? -1 : 1;
    }
    // Overdue first
    const aOver = isTaskOverdue(a, nowMs) ? 1 : 0;
    const bOver = isTaskOverdue(b, nowMs) ? 1 : 0;
    if (aOver !== bOver) return bOver - aOver;

    // Earlier deadline next
    const aDue = a.dueAt ? Date.parse(a.dueAt) : Number.MAX_SAFE_INTEGER;
    const bDue = b.dueAt ? Date.parse(b.dueAt) : Number.MAX_SAFE_INTEGER;
    if (aDue !== bDue) return aDue - bDue;

    // Higher priority next
    if (priorityRank[a.priority] !== priorityRank[b.priority]) {
      return priorityRank[b.priority] - priorityRank[a.priority];
    }

    return b.entryNumber - a.entryNumber;
  });
}

export function validateTaskInput(input: {
  title: string;
  notes: string;
  categoryId: string;
  dueAt: string;
}): string | null {
  const title = input.title.trim();
  if (!title) {
    return 'El título de la tarea es obligatorio.';
  }
  if (title.length > BLUEPRINT_LIMITS.TASK_TITLE_MAX) {
    return `El título no puede superar los ${BLUEPRINT_LIMITS.TASK_TITLE_MAX} caracteres.`;
  }
  if (input.notes.trim().length > BLUEPRINT_LIMITS.TASK_NOTES_MAX) {
    return `Las notas no pueden superar los ${BLUEPRINT_LIMITS.TASK_NOTES_MAX} caracteres.`;
  }
  if (!input.categoryId || !BLUEPRINT_LIMITS.ID_PATTERN.test(input.categoryId)) {
    return 'Debes elegir una categoría válida.';
  }
  if (input.dueAt) {
    const parsed = Date.parse(input.dueAt);
    if (Number.isNaN(parsed)) {
      return 'La fecha límite ingresada no es válida.';
    }
  }
  return null;
}

export function validateCategoryInput(input: {
  name: string;
  description: string;
  color: string;
  sigil: CategorySigil;
  wingCode: string;
}): string | null {
  const name = input.name.trim();
  if (!name) {
    return 'El nombre de la categoría es obligatorio.';
  }
  if (name.length > BLUEPRINT_LIMITS.CATEGORY_NAME_MAX) {
    return `El nombre no puede superar los ${BLUEPRINT_LIMITS.CATEGORY_NAME_MAX} caracteres.`;
  }
  if (input.description.trim().length > BLUEPRINT_LIMITS.CATEGORY_DESC_MAX) {
    return `La descripción no puede superar los ${BLUEPRINT_LIMITS.CATEGORY_DESC_MAX} caracteres.`;
  }
  if (!BLUEPRINT_LIMITS.COLOR_PATTERN.test(input.color)) {
    return 'Selecciona un color hexadecimal válido (ej. #9E1B24).';
  }
  if (!ALLOWED_SIGILS.includes(input.sigil)) {
    return 'Selecciona un emblema válido.';
  }
  const wing = input.wingCode.trim();
  if (!wing || wing.length > BLUEPRINT_LIMITS.WING_CODE_MAX) {
    return 'El código de ala debe tener entre 1 y 24 caracteres.';
  }
  return null;
}

export function validateTelegramChatId(chatId: string): string | null {
  const trimmed = chatId.trim();
  if (!trimmed) {
    return 'Ingresa un Chat ID de Telegram válido (número positivo o negativo).';
  }
  if (!BLUEPRINT_LIMITS.CHAT_ID_PATTERN.test(trimmed)) {
    return 'El Chat ID debe contener solo dígitos (entre 5 y 20 números, opcionalmente con signo - para grupos).';
  }
  return null;
}

export function validateTelegramBotToken(token: string): string | null {
  const trimmed = token.trim();
  if (!trimmed) {
    return 'Ingresa el token que te entregó @BotFather.';
  }
  if (!BLUEPRINT_LIMITS.TELEGRAM_TOKEN_PATTERN.test(trimmed)) {
    return 'Formato de token inválido. Debe parecerse a 123456789:ABCdefGHIjklMNO...';
  }
  return null;
}

export function isSafeHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.LINK_URL_MAX) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function isSafeImageSource(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.IMAGE_URL_MAX) return false;
  if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  return isSafeHttpUrl(trimmed);
}

export function validateTaskLinkInput(rawUrl: string, rawTitle: string): string | null {
  const normalized = normalizeHttpUrl(rawUrl);
  if (!normalized || !isSafeHttpUrl(normalized)) {
    return 'Ingresa un enlace válido que comience con https:// o http://.';
  }
  if (rawTitle.trim().length > BLUEPRINT_LIMITS.LINK_TITLE_MAX) {
    return `El título del enlace no puede superar los ${BLUEPRINT_LIMITS.LINK_TITLE_MAX} caracteres.`;
  }
  return null;
}

export interface CalendarDayCell {
  dateKey: string; // YYYY-MM-DD in local time
  year: number;
  month: number; // 0-indexed
  day: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  tasks: TaskItem[];
}

export function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function buildCalendarGrid(
  year: number,
  month: number,
  tasks: TaskItem[],
  nowDate: Date = new Date()
): CalendarDayCell[] {
  const todayKey = toLocalDateKey(nowDate);
  const firstOfMonth = new Date(year, month, 1);
  // Monday-first week offset (0 = Mon ... 6 = Sun)
  const startOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, month, 1 - startOffset);

  const tasksByDate = new Map<string, TaskItem[]>();
  for (const task of tasks) {
    if (!task.dueAt) continue;
    const d = new Date(task.dueAt);
    if (Number.isNaN(d.getTime())) continue;
    const key = toLocalDateKey(d);
    const list = tasksByDate.get(key) ?? [];
    list.push(task);
    tasksByDate.set(key, list);
  }

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate() + i
    );
    const dateKey = toLocalDateKey(cellDate);
    cells.push({
      dateKey,
      year: cellDate.getFullYear(),
      month: cellDate.getMonth(),
      day: cellDate.getDate(),
      isCurrentMonth: cellDate.getMonth() === month,
      isToday: dateKey === todayKey,
      tasks: tasksByDate.get(dateKey) ?? [],
    });
  }
  return cells;
}

export function formatTelegramTaskReminder(
  task: TaskItem,
  categoryName: string,
  nowMs: number = Date.now()
): string {
  const overdue = isTaskOverdue(task, nowMs);
  const header = overdue
    ? 'NOCTURNE GRIMOIRE — TAREA VENCIDA'
    : 'NOCTURNE GRIMOIRE — RECORDATORIO DE TAREA';
  const entry = `NO .${String(task.entryNumber).padStart(3, '0')}`;
  const dueLine = task.dueAt
    ? `Fecha límite: ${formatSpanishDateTime(task.dueAt)}`
    : 'Fecha límite: Sin vencimiento fijo';
  const notesLine = task.notes.trim() ? `\nNotas: ${task.notes.trim()}` : '';
  const linksLine =
    Array.isArray(task.links) && task.links.length > 0
      ? `\nEnlaces guardados:\n${task.links
          .slice(0, 5)
          .map((l) => `• ${l.title || l.url}: ${l.url}`)
          .join('\n')}`
      : '';

  return [
    header,
    '────────────────────────',
    `${entry} · ${task.title}`,
    `Categoría: ${categoryName}`,
    `Prioridad: ${PRIORITY_LABELS[task.priority]}`,
    dueLine + notesLine + linksLine,
  ].join('\n');
}

export function formatSpanishDateTime(isoString: string): string {
  if (!isoString) return 'Sin fecha';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return 'Fecha inválida';
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatRelativeCountdown(isoString: string, nowMs: number = Date.now()): string {
  if (!isoString) return 'Sin vencimiento';
  const target = Date.parse(isoString);
  if (Number.isNaN(target)) return 'Fecha inválida';
  const diffMin = Math.round((target - nowMs) / 60_000);

  if (diffMin < 0) {
    const absMin = Math.abs(diffMin);
    if (absMin < 60) return `Vencida hace ${absMin} min`;
    const hours = Math.floor(absMin / 60);
    if (hours < 24) return `Vencida hace ${hours} h`;
    const days = Math.floor(hours / 24);
    return `Vencida hace ${days} d`;
  }
  if (diffMin < 60) return `En ${Math.max(1, diffMin)} min`;
  const hours = Math.floor(diffMin / 60);
  if (hours < 24) return `En ${hours} h`;
  const days = Math.floor(hours / 24);
  return `En ${days} d`;
}

export function findDueReminderTasks(
  tasks: TaskItem[],
  minutesBefore: number,
  nowMs: number = Date.now()
): TaskItem[] {
  return tasks.filter((task) => {
    if (task.status !== 'pendiente' || !task.reminderEnabled || task.notified || !task.dueAt) {
      return false;
    }
    const dueMs = Date.parse(task.dueAt);
    if (Number.isNaN(dueMs)) return false;
    const triggerAt = dueMs - minutesBefore * 60_000;
    return nowMs >= triggerAt;
  });
}

export function generateSafeId(prefix: string): string {
  let rand = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 8);
  } else {
    rand = Math.random().toString(36).slice(2, 10);
  }
  const stamp = Date.now().toString(36);
  return `${prefix}_${stamp}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
