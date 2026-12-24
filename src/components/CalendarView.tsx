import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Link2,
  Plus,
} from 'lucide-react';
import type { TaskCategory, TaskItem } from '../types/grimoire';
import {
  buildCalendarGrid,
  formatSpanishDateTime,
  isTaskOverdue,
  PRIORITY_LABELS,
  toLocalDateKey,
} from '../utils/grimoireLogic';
import { CategorySigilIcon, GothicCornerFiligree } from './GothicArt';

interface CalendarViewProps {
  tasks: TaskItem[];
  categories: TaskCategory[];
  onSelectTask: (task: TaskItem) => void;
  onToggleTaskComplete: (task: TaskItem) => void;
  onCreateTaskForDate: (dateKey: string) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarView({
  tasks,
  categories,
  onSelectTask,
  onToggleTaskComplete,
  onCreateTaskForDate,
}: CalendarViewProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(toLocalDateKey(now));
  const [viewMode, setViewMode] = useState<'mes' | 'dia'>('mes');

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const cells = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth, tasks),
    [viewYear, viewMonth, tasks]
  );

  const selectedCell = useMemo(
    () => cells.find((c) => c.dateKey === selectedDateKey) ?? null,
    [cells, selectedDateKey]
  );

  const selectedTasks = useMemo(() => {
    if (selectedCell) return selectedCell.tasks;
    return tasks.filter((t) => {
      if (!t.dueAt) return false;
      const d = new Date(t.dueAt);
      if (Number.isNaN(d.getTime())) return false;
      return toLocalDateKey(d) === selectedDateKey;
    });
  }, [selectedCell, tasks, selectedDateKey]);

  const undatedCount = useMemo(
    () => tasks.filter((t) => !t.dueAt && t.status === 'pendiente').length,
    [tasks]
  );

  const monthTitle = useMemo(() => {
    const label = new Intl.DateTimeFormat('es-ES', {
      month: 'long',
      year: 'numeric',
    }).format(new Date(viewYear, viewMonth, 1));
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [viewYear, viewMonth]);

  const selectedDateLabel = useMemo(() => {
    const [y, m, d] = selectedDateKey.split('-').map(Number);
    if (!y || !m || !d) return selectedDateKey;
    return new Intl.DateTimeFormat('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(y, m - 1, d));
  }, [selectedDateKey]);

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function goToday() {
    const today = new Date();
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDateKey(toLocalDateKey(today));
  }

  function openDayAgenda(dateKey: string) {
    setSelectedDateKey(dateKey);
    setViewMode('dia');
  }

  return (
    <div className="space-y-5">
      {/* Unified Castlevania Sub-Tab Switcher — separates Monthly Calendar and Day Agenda */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Vistas de calendario"
          className="inline-flex flex-nowrap items-center gap-1 bg-[#090C14] p-1 border border-[#6E5321]/65"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'mes'}
            onClick={() => setViewMode('mes')}
            className={`px-3.5 py-2 text-xs font-gothic font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap transition-colors ${
              viewMode === 'mes'
                ? 'bg-[#8A1620] text-[#F7EFE0]'
                : 'text-[#A99F8C] hover:text-[#EDE3CE]'
            }`}
          >
            Calendario del mes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'dia'}
            onClick={() => setViewMode('dia')}
            className={`px-3.5 py-2 text-xs font-gothic font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap transition-colors ${
              viewMode === 'dia'
                ? 'bg-[#8A1620] text-[#F7EFE0]'
                : 'text-[#A99F8C] hover:text-[#EDE3CE]'
            }`}
          >
            Agenda del día ({selectedTasks.length})
          </button>
        </div>

        {undatedCount > 0 && (
          <span className="text-xs font-mono text-[#A99F8C] tabular-nums">
            {undatedCount} pendiente{undatedCount === 1 ? '' : 's'} sin fecha asignada
          </span>
        )}
      </div>

      {viewMode === 'mes' ? (
        /* SCREEN A: Monthly Gothic Calendar Card */
        <section
          aria-label="Calendario mensual de tareas"
          className="gothic-stone-panel relative border border-[#6E5321]/80 p-4 sm:p-6 space-y-5"
        >
          <GothicCornerFiligree position="tl" tone="gold" />
          <GothicCornerFiligree position="tr" tone="gold" />
          <GothicCornerFiligree position="bl" tone="gold" />
          <GothicCornerFiligree position="br" tone="gold" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#C8A253]/25">
            <div>
              <h1 className="font-gothic text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#F2E6CE]">
                Calendario Nocturno
              </h1>
              <p className="mt-1 text-sm text-[#A99F8C]">
                Pulsa cualquier día del mes para abrir su agenda dedicada y programar recordatorios.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior"
                className="p-2.5 border border-[#6E5321]/75 bg-[#0C101A] hover:bg-[#192235] text-[#E6C67A] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="min-w-[148px] text-center font-gothic text-sm font-bold tracking-wider text-[#F5EAD6]">
                {monthTitle}
              </span>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente"
                className="p-2.5 border border-[#6E5321]/75 bg-[#0C101A] hover:bg-[#192235] text-[#E6C67A] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="ml-1 px-3 py-2 text-xs font-mono border border-[#6E5321]/75 bg-[#141A28] hover:bg-[#1F293F] text-[#EDE3CE] cursor-pointer whitespace-nowrap"
              >
                Hoy
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 text-center font-mono text-[11px] sm:text-xs uppercase tracking-wider text-[#C8A253]">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          {/* 42-Day Calendar Grid */}
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2" data-testid="calendar-grid">
            {cells.map((cell) => {
              const isSelected = cell.dateKey === selectedDateKey;
              const pendingCount = cell.tasks.filter((t) => t.status === 'pendiente').length;
              const overdueCount = cell.tasks.filter((t) => isTaskOverdue(t)).length;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => openDayAgenda(cell.dateKey)}
                  aria-label={`${cell.day} de ${monthTitle}, ${cell.tasks.length} tarea${cell.tasks.length === 1 ? '' : 's'}`}
                  aria-pressed={isSelected}
                  className={`min-h-[68px] sm:min-h-[96px] p-1.5 sm:p-2 border text-left flex flex-col justify-between cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#E6C67A] ${
                    isSelected
                      ? 'border-[#E6C67A] bg-[#24151B]'
                      : cell.isToday
                        ? 'border-[#C82333]/85 bg-[#1A1219]'
                        : cell.isCurrentMonth
                          ? 'border-[#2B344A] bg-[#0D121D] hover:border-[#6E5321]'
                          : 'border-[#1B2231] bg-[#080B12]/70 opacity-55 hover:opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`font-mono tabular-nums text-xs sm:text-sm font-semibold ${
                        cell.isToday
                          ? 'text-[#F05A66]'
                          : isSelected
                            ? 'text-[#F5EAD6]'
                            : 'text-[#C8C0AE]'
                      }`}
                    >
                      {cell.day}
                    </span>
                    {cell.tasks.length > 0 && (
                      <span
                        className={`font-mono tabular-nums text-[10px] sm:text-[11px] font-bold ${
                          overdueCount > 0
                            ? 'text-[#F05A66]'
                            : pendingCount > 0
                              ? 'text-[#E6C67A]'
                              : 'text-[#7CC8FF]'
                        }`}
                      >
                        {cell.tasks.length}
                      </span>
                    )}
                  </div>

                  {/* Desktop compact titles; mobile color markers */}
                  <div className="mt-1 space-y-1 overflow-hidden">
                    {cell.tasks.slice(0, 2).map((t) => {
                      const cat = categoryMap.get(t.categoryId);
                      return (
                        <div key={t.id} className="flex items-center gap-1 min-w-0">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 shrink-0"
                            style={{
                              backgroundColor:
                                t.status === 'completada'
                                  ? '#7CC8FF'
                                  : cat?.color || '#C8A253',
                            }}
                          />
                          <span
                            className={`hidden sm:inline truncate text-[11px] leading-tight ${
                              t.status === 'completada'
                                ? 'line-through text-[#857F73]'
                                : 'text-[#EDE3CE]'
                            }`}
                          >
                            {t.title}
                          </span>
                        </div>
                      );
                    })}
                    {cell.tasks.length > 2 && (
                      <span className="hidden sm:block text-[10px] font-mono text-[#A99F8C]">
                        +{cell.tasks.length - 2} más
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : (
        /* SCREEN B: Dedicated Selected-Day Agenda Card */
        <section
          aria-label={`Tareas del ${selectedDateLabel}`}
          className="gothic-stone-panel relative border border-[#6E5321]/80 p-4 sm:p-6 space-y-5"
        >
          <GothicCornerFiligree position="tl" tone="silver" />
          <GothicCornerFiligree position="tr" tone="silver" />
          <GothicCornerFiligree position="bl" tone="silver" />
          <GothicCornerFiligree position="br" tone="silver" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#C8A253]/25">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setViewMode('mes')}
                className="inline-flex items-center gap-1.5 text-xs font-mono text-[#E6C67A] hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Volver al calendario
              </button>
              <h1 className="font-gothic text-lg sm:text-xl font-bold tracking-wider text-[#F2E6CE] capitalize">
                {selectedDateLabel}
              </h1>
              <p className="text-xs font-mono text-[#A99F8C] tabular-nums">
                {selectedTasks.length} tarea{selectedTasks.length === 1 ? '' : 's'} programada
                {selectedTasks.length === 1 ? '' : 's'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onCreateTaskForDate(selectedDateKey)}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Programar en esta fecha
            </button>
          </div>

          {selectedTasks.length === 0 ? (
            <div className="py-10 px-4 text-center border border-dashed border-[#6E5321]/55 bg-[#0B0E17]/65 space-y-3">
              <p className="text-sm text-[#A99F8C] max-w-md mx-auto">
                No hay tareas registradas para este día. Puedes programar una nueva tarea con recordatorio automático en Telegram.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {selectedTasks.map((task) => {
                const cat = categoryMap.get(task.categoryId);
                const done = task.status === 'completada';
                return (
                  <div
                    key={task.id}
                    className="grimoire-row border border-[#313B52] px-3.5 py-3 flex items-center gap-3.5"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTaskComplete(task)}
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

                    <button
                      type="button"
                      onClick={() => onSelectTask(task)}
                      className="flex-1 min-w-0 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] font-mono text-[#A99F8C] tabular-nums">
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
                          <span>{PRIORITY_LABELS[task.priority]}</span>
                          {task.reminderEnabled && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#7CC8FF]">
                                <Bell className="w-3 h-3" />
                                Telegram
                              </span>
                            </>
                          )}
                          {task.links.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#E6C67A]">
                                <Link2 className="w-3 h-3" />
                                {task.links.length}
                              </span>
                            </>
                          )}
                          {task.images.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#D8ECFF]">
                                <ImageIcon className="w-3 h-3" />
                                {task.images.length}
                              </span>
                            </>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 font-gothic text-[15px] font-semibold truncate ${
                            done ? 'line-through text-[#857F73]' : 'text-[#F2E6CE]'
                          }`}
                        >
                          {task.title}
                        </div>
                      </div>

                      <span className="font-mono tabular-nums text-xs text-[#C8A253] shrink-0">
                        {formatSpanishDateTime(task.dueAt)}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
