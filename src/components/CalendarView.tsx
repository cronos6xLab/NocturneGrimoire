import { useMemo, useState } from 'react';
import {
  Bell,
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
  onCreateTaskForDate: (dateKey: string) => void;
}

const WEEKDAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

export function CalendarView({
  tasks,
  categories,
  onSelectTask,
  onCreateTaskForDate,
}: CalendarViewProps) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(toLocalDateKey(now));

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

  return (
    <div className="space-y-6">
      {/* Monthly Gothic Calendar Card */}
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
              Consulta tus fechas límite por día y pulsa cualquier tarea para abrir su pergamino de detalle.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Mes anterior"
              className="p-2 border border-[#6E5321]/75 bg-[#0C101A] hover:bg-[#192235] text-[#E6C67A] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="min-w-[155px] text-center font-gothic text-sm font-bold tracking-wider text-[#F5EAD6]">
              {monthTitle}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Mes siguiente"
              className="p-2 border border-[#6E5321]/75 bg-[#0C101A] hover:bg-[#192235] text-[#E6C67A] cursor-pointer"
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
                onClick={() => setSelectedDateKey(cell.dateKey)}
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

                {/* Desktop compact titles; mobile color bars */}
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

      {/* Selected Day Agenda Card */}
      <section
        aria-label={`Tareas del ${selectedDateLabel}`}
        className="gothic-stone-panel relative border border-[#6E5321]/80 p-4 sm:p-6 space-y-4"
      >
        <GothicCornerFiligree position="tl" tone="silver" />
        <GothicCornerFiligree position="tr" tone="silver" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#C8A253]/25">
          <div>
            <h2 className="font-gothic text-base sm:text-lg font-bold tracking-wider text-[#F2E6CE] capitalize">
              {selectedDateLabel}
            </h2>
            <p className="text-xs font-mono text-[#A99F8C] tabular-nums">
              {selectedTasks.length} tarea{selectedTasks.length === 1 ? '' : 's'} programada
              {selectedTasks.length === 1 ? '' : 's'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onCreateTaskForDate(selectedDateKey)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Programar en esta fecha
          </button>
        </div>

        {selectedTasks.length === 0 ? (
          <p className="text-sm text-[#A99F8C] py-3">
            No hay tareas registradas para este día. Puedes programar una nueva tarea con recordatorio automático en Telegram.
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedTasks.map((task) => {
              const cat = categoryMap.get(task.categoryId);
              const done = task.status === 'completada';
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask(task)}
                  className="w-full text-left grimoire-row border border-[#313B52] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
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
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
