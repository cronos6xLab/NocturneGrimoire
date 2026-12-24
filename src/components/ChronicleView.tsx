import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { TaskCategory, TaskItem } from '../types/grimoire';
import { formatSpanishDateTime } from '../utils/grimoireLogic';
import { CategorySigilIcon, GothicCornerFiligree } from './GothicArt';

interface ChronicleViewProps {
  tasks: TaskItem[];
  categories: TaskCategory[];
  onReopenTask: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
}

export function ChronicleView({
  tasks,
  categories,
  onReopenTask,
  onDeleteTask,
}: ChronicleViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const completedTasks = tasks
    .filter((t) => t.status === 'completada')
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Aged Parchment Chronicle */}
      <section
        aria-label="Crónica de tareas completadas"
        className="lg:col-span-8 aged-parchment relative border-2 border-[#C8A253]"
      >
        <GothicCornerFiligree position="tl" tone="crimson" />
        <GothicCornerFiligree position="tr" tone="crimson" />
        <GothicCornerFiligree position="bl" tone="crimson" />
        <GothicCornerFiligree position="br" tone="crimson" />

        <div className="px-6 py-4 bg-[#111521] border-b border-[#C8A253]/70 flex items-center justify-between gap-4">
          <h2 className="font-gothic text-base sm:text-lg font-bold tracking-[0.12em] text-[#F2E6CE] uppercase">
            Crónica de Tareas Completadas
          </h2>
          <span className="font-mono tabular-nums text-xs text-[#E6C67A]">
            {completedTasks.length} selladas
          </span>
        </div>

        <div className="p-6">
          {completedTasks.length === 0 ? (
            <p className="text-base italic text-[#5B4024]">
              Aún no has completado ninguna tarea. Cuando marques tus pendientes como completadas, quedarán registradas aquí con su experiencia ganada.
            </p>
          ) : (
            <div className="divide-y divide-[#7A5932]/30">
              {completedTasks.map((task) => {
                const cat = categoryMap.get(task.categoryId);
                return (
                  <article
                    key={task.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 shrink-0 bg-[#151A26] border border-[#C8A253] flex items-center justify-center">
                        <CategorySigilIcon
                          sigil={cat?.sigil || 'crest'}
                          color={cat?.color || '#C8A253'}
                          size={20}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#5B4024]">
                          <span>NO .{String(task.entryNumber).padStart(3, '0')}</span>
                          <span aria-hidden="true">·</span>
                          <span>{cat?.name || 'General'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">+{task.xpReward} EXP</span>
                        </div>
                        <h3 className="mt-0.5 font-gothic text-base font-bold text-[#1F150E]">
                          {task.title}
                        </h3>
                        <p className="text-xs font-mono text-[#694B2D] tabular-nums">
                          Completada el {formatSpanishDateTime(task.updatedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {confirmDeleteId === task.id ? (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 border border-[#8A1620] bg-[#EED9C2]">
                          <span className="text-xs font-mono text-[#7D141D]">¿Eliminar?</span>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs font-mono border border-[#7A5932] bg-[#F5ECD7] text-[#23170F] cursor-pointer"
                          >
                            No
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteId(null);
                              onDeleteTask(task);
                            }}
                            className="px-2 py-1 text-xs font-mono font-bold border border-[#7D141D] bg-[#8A1620] text-[#F7EFE0] cursor-pointer"
                          >
                            Sí
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onReopenTask(task)}
                            aria-label={`Reabrir tarea ${task.title}`}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-[#7A5932] bg-[#F5ECD7] hover:bg-[#E7D5AE] text-[#23170F] cursor-pointer whitespace-nowrap"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Reabrir
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(task.id)}
                            aria-label={`Eliminar tarea ${task.title}`}
                            className="p-2.5 border border-[#8A1620]/60 bg-[#F5ECD7] hover:bg-[#E5C6C2] text-[#8A1620] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Right: Category Mastery Breakdown */}
      <aside
        aria-label="Avance por categoría"
        className="lg:col-span-4 gothic-stone-panel relative border border-[#6E5321]/80 p-5 space-y-4"
      >
        <GothicCornerFiligree position="tl" tone="gold" />
        <GothicCornerFiligree position="tr" tone="gold" />

        <h3 className="font-gothic text-sm font-bold tracking-[0.12em] text-[#F2E6CE] uppercase pb-3 border-b border-[#C8A253]/25">
          Dominio por Categoría
        </h3>

        <div className="space-y-4">
          {categories.map((cat) => {
            const catTasks = tasks.filter((t) => t.categoryId === cat.id);
            const done = catTasks.filter((t) => t.status === 'completada').length;
            const pct = catTasks.length === 0 ? 0 : Math.round((done / catTasks.length) * 100);
            return (
              <div key={cat.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-gothic font-semibold text-[#EDE3CE]">{cat.name}</span>
                  <span className="font-mono tabular-nums text-[#A99F8C]">
                    {done}/{catTasks.length} ({pct}%)
                  </span>
                </div>
                <div className="h-2 bg-[#090C14] border border-[#6E5321]/60 overflow-hidden">
                  <div
                    className="h-full origin-left transition-transform duration-300"
                    style={{
                      transform: `scaleX(${Math.max(0, pct / 100)})`,
                      backgroundColor: cat.color,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
