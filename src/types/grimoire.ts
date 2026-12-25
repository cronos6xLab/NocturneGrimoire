export type TaskPriority = 'baja' | 'media' | 'alta' | 'critica';
export type TaskStatus = 'pendiente' | 'completada';
export type CategorySigil =
  | 'crest'
  | 'grimoire'
  | 'chalice'
  | 'blade'
  | 'lantern'
  | 'crown'
  | 'raven'
  | 'hourglass';

export type ActiveTab = 'tareas' | 'calendario' | 'categorias' | 'perfil' | 'telegram';

export interface TaskLink {
  id: string;
  title: string;
  url: string;
}

export interface TaskImage {
  id: string;
  name: string;
  url: string; // https:// URL or compact compressed data:image/(jpeg|png|webp);base64,...
}

export interface TaskCategory {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  sigil: CategorySigil;
  color: string;
  wingCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  ownerId: string;
  entryNumber: number;
  title: string;
  notes: string;
  categoryId: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueAt: string; // ISO string or empty string if no deadline
  reminderEnabled: boolean;
  notified: boolean;
  xpReward: number;
  links: TaskLink[];
  images: TaskImage[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationLog {
  id: string;
  ownerId: string;
  taskId: string;
  taskTitle: string;
  chatId: string;
  deliveryStatus: 'enviada' | 'error';
  detail: string;
  createdAt: string;
}

export interface UserProfile {
  ownerId: string;
  displayName: string;
  xp: number;
  level: number;
  telegramChatId: string;
  reminderMinutesBefore: number;
  autoNotifyEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TelegramDispatchEvent {
  taskId: string;
  taskTitle: string;
  chatId: string;
  triggerAtMs: number;
  messageId: number | null;
  sentAt: string;
  deliveryStatus: 'enviada' | 'error';
  detail: string;
}

export interface TelegramServerStatus {
  configured: boolean;
  source: 'env' | 'session' | 'none';
  botUsername: string | null;
  botFirstName: string | null;
  hasDefaultChatId: boolean;
  defaultChatIdMasked: string | null;
  scheduledCount?: number;
  recentDispatches?: TelegramDispatchEvent[];
  configHint?: string | null;
}

export interface HudStats {
  level: number;
  xp: number;
  nextLevelXp: number;
  xpIntoLevel: number;
  xpSpanForLevel: number;
  hpCurrent: number;
  hpMax: number;
  mpCurrent: number;
  mpMax: number;
  totalTasks: number;
  pendingCount: number;
  completedCount: number;
  overdueCount: number;
  completionRate: number;
  statusLabel: 'BUENO' | 'ALERTA' | 'ASEDIO' | 'VICTORIA';
}

export interface CastleRoomNode {
  id: string;
  categoryId: string;
  categoryName: string;
  wingCode: string;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  explored: boolean;
  cleared: boolean;
}
