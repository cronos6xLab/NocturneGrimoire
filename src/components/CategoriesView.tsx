import { useState, type FormEvent } from 'react';
import { ArrowRight, Edit3, Plus, Trash2 } from 'lucide-react';
import type { CategorySigil, TaskCategory, TaskItem } from '../types/grimoire';
import {
  ALLOWED_SIGILS,
  BLUEPRINT_LIMITS,
  validateCategoryInput,
} from '../utils/grimoireLogic';
import { CategorySigilIcon, GothicCornerFiligree } from './GothicArt';

interface CategoriesViewProps {
  categories: TaskCategory[];
  tasks: TaskItem[];
  onSaveCategory: (payload: {
    id?: string;
    name: string;
    description: string;
    sigil: CategorySigil;
    color: string;
    wingCode: string;
  }) => Promise<void> | void;
  onDeleteCategory: (category: TaskCategory) => Promise<void> | void;
  onFilterByCategory: (categoryId: string) => void;
}

const SIGIL_LABELS: Record<CategorySigil, string> = {
  crest: 'Escudo',
  grimoire: 'Grimorio',
  chalice: 'Cáliz',
  blade: 'Espada',
  lantern: 'Linterna',
  crown: 'Corona',
  raven: 'Cuervo',
  hourglass: 'Reloj',
};

const PALETTE_SWATCHES = [
  { hex: '#9E1B24', label: 'Carmesí' },
  { hex: '#3B82C4', label: 'Azul Nocturno' },
  { hex: '#C8A253', label: 'Oro Antiguo' },
  { hex: '#7E3AF2', label: 'Amatista' },
  { hex: '#B45309', label: 'Ámbar' },
  { hex: '#2E7D5B', label: 'Esmeralda' },
];

export function CategoriesView({
  categories,
  tasks,
  onSaveCategory,
  onDeleteCategory,
  onFilterByCategory,
}: CategoriesViewProps) {
  const [subView, setSubView] = useState<'lista' | 'formulario'>('lista');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [wingCode, setWingCode] = useState('');
  const [sigil, setSigil] = useState<CategorySigil>('crest');
  const [color, setColor] = useState('#9E1B24');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function startCreate() {
    setEditingId(null);
    setName('');
    setDescription('');
    setWingCode('');
    setSigil('crest');
    setColor('#9E1B24');
    setError(null);
    setSubView('formulario');
  }

  function startEdit(cat: TaskCategory) {
    setEditingId(cat.id);
    setName(cat.name);
    setDescription(cat.description);
    setWingCode(cat.wingCode);
    setSigil(cat.sigil);
    setColor(cat.color);
    setError(null);
    setSubView('formulario');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const resolvedWing =
      wingCode.trim() || `ALA ${categories.length + 1} · ${name.trim().slice(0, 12).toUpperCase()}`;

    const validationError = validateCategoryInput({
      name,
      description,
      color,
      sigil,
      wingCode: resolvedWing,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSaveCategory({
        id: editingId ?? undefined,
        name: name.trim(),
        description: description.trim(),
        sigil,
        color,
        wingCode: resolvedWing,
      });
      setSubView('lista');
      setEditingId(null);
      setName('');
      setDescription('');
      setWingCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la categoría.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Clean sub-tab switcher so list card and form card are separated */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Vistas de categorías"
          className="inline-flex items-center gap-1 bg-[#090C14] p-1 border border-[#6E5321]/65"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'lista'}
            onClick={() => setSubView('lista')}
            className={`px-3.5 py-1.5 text-xs font-gothic font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap ${
              subView === 'lista'
                ? 'bg-[#8A1620] text-[#F7EFE0]'
                : 'text-[#A99F8C] hover:text-[#EDE3CE]'
            }`}
          >
            Mis categorías ({categories.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'formulario'}
            onClick={startCreate}
            className={`px-3.5 py-1.5 text-xs font-gothic font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap ${
              subView === 'formulario'
                ? 'bg-[#8A1620] text-[#F7EFE0]'
                : 'text-[#A99F8C] hover:text-[#EDE3CE]'
            }`}
          >
            {editingId ? 'Editar categoría' : 'Nueva categoría'}
          </button>
        </div>
      </div>

      {subView === 'lista' ? (
        <section
          aria-label="Categorías configuradas"
          className="gothic-stone-panel relative border border-[#6E5321]/80 p-5 sm:p-6"
        >
          <GothicCornerFiligree position="tl" tone="gold" />
          <GothicCornerFiligree position="tr" tone="gold" />
          <GothicCornerFiligree position="bl" tone="gold" />
          <GothicCornerFiligree position="br" tone="gold" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#C8A253]/25">
            <div>
              <h1 className="font-gothic text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#F2E6CE]">
                Categorías del Grimorio
              </h1>
              <p className="mt-1 text-sm text-[#A99F8C]">
                Cada categoría organiza tus tareas y corresponde a una cámara del mapa en tu Perfil.
              </p>
            </div>
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva categoría
            </button>
          </div>

          <div className="mt-4 divide-y divide-[#C8A253]/15">
            {categories.map((cat) => {
              const catTasks = tasks.filter((t) => t.categoryId === cat.id);
              const completed = catTasks.filter((t) => t.status === 'completada').length;
              const pending = catTasks.length - completed;

              return (
                <article
                  key={cat.id}
                  className="py-4 first:pt-2 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="w-12 h-12 shrink-0 bg-[#0B0E17] border border-[#C8A253]/70 flex items-center justify-center"
                      style={{ boxShadow: `inset 0 0 14px ${cat.color}33` }}
                    >
                      <CategorySigilIcon sigil={cat.sigil} color={cat.color} size={24} />
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#A99F8C]">
                        <span className="text-[#E6C67A]">{cat.wingCode}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{pending} pendientes</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{completed} completadas</span>
                      </div>
                      <h2 className="mt-0.5 font-gothic text-base font-bold text-[#EDE3CE]">
                        {cat.name}
                      </h2>
                      {cat.description && (
                        <p className="mt-0.5 text-sm text-[#A99F8C]">
                          {cat.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {confirmDeleteId === cat.id ? (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 border border-[#9E1B24] bg-[#280D13]">
                        <span className="text-xs font-mono text-[#F8C6CB]">¿Eliminar?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 text-xs font-mono border border-[#6E5321] bg-[#141A28] text-[#EDE3CE] cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteCategory(cat);
                          }}
                          className="px-2.5 py-1 text-xs font-mono font-bold border border-[#C82333] bg-[#9E1B24] hover:bg-[#B81D29] text-[#F7EFE0] cursor-pointer"
                        >
                          Confirmar
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => onFilterByCategory(cat.id)}
                          aria-label={`Ver tareas de ${cat.name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-[#6E5321] bg-[#141A28] hover:bg-[#1E263B] text-[#EDE3CE] cursor-pointer whitespace-nowrap"
                        >
                          Ver tareas
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          aria-label={`Editar categoría ${cat.name}`}
                          className="p-2.5 border border-[#6E5321]/70 bg-[#121723] hover:bg-[#1D2538] text-[#E6C67A] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(cat.id)}
                          disabled={categories.length <= 1}
                          aria-label={`Eliminar categoría ${cat.name}`}
                          className="p-2.5 border border-[#7D141D]/80 bg-[#1E1015] hover:bg-[#3A141D] text-[#F4B6BC] disabled:opacity-40 cursor-pointer"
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
        </section>
      ) : (
        <section
          aria-label={editingId ? 'Editar categoría' : 'Crear nueva categoría'}
          className="max-w-2xl mx-auto aged-parchment relative border-2 border-[#C8A253]"
        >
          <GothicCornerFiligree position="tl" tone="crimson" />
          <GothicCornerFiligree position="tr" tone="crimson" />
          <GothicCornerFiligree position="bl" tone="crimson" />
          <GothicCornerFiligree position="br" tone="crimson" />

          <div className="px-5 py-3.5 bg-[#111521] border-b border-[#C8A253]/70 flex items-center justify-between">
            <h1 className="font-gothic text-sm font-bold tracking-[0.12em] text-[#F2E6CE] uppercase">
              {editingId ? 'Editar categoría' : 'Nueva categoría'}
            </h1>
            <button
              type="button"
              onClick={() => setSubView('lista')}
              className="text-xs font-mono text-[#E6C67A] hover:underline cursor-pointer"
            >
              Volver a la lista
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
            {error && (
              <div role="alert" className="p-3 bg-[#7D141D] text-[#F7EFE0] text-xs font-mono">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="cat-name-input"
                className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-1.5"
              >
                Nombre de la categoría *
              </label>
              <input
                id="cat-name-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                placeholder="Ej. Universidad, Hogar, Clientes..."
                className="w-full px-3.5 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620]"
              />
            </div>

            <div>
              <label
                htmlFor="cat-wing-input"
                className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-1.5"
              >
                Etiqueta de ala (opcional)
              </label>
              <input
                id="cat-wing-input"
                type="text"
                value={wingCode}
                onChange={(e) => setWingCode(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.WING_CODE_MAX}
                placeholder="Ej. ALA VI · TORRE"
                className="w-full px-3.5 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] font-mono text-base focus:outline-none focus:border-[#8A1620]"
              />
            </div>

            <div>
              <label
                htmlFor="cat-desc-input"
                className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-1.5"
              >
                Descripción
              </label>
              <textarea
                id="cat-desc-input"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.CATEGORY_DESC_MAX}
                placeholder="Define qué tipo de tareas pertenecen aquí..."
                className="w-full px-3.5 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620] resize-none"
              />
            </div>

            <div>
              <span className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-2">
                Emblema heráldico
              </span>
              <div className="grid grid-cols-4 gap-2">
                {ALLOWED_SIGILS.map((item) => {
                  const active = sigil === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setSigil(item)}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1 py-2 px-1 border text-[11px] font-mono cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#151B28] text-[#F2E6CE] border-[#8A1620]'
                          : 'bg-[#F5ECD7] text-[#3A2513] border-[#8E6C42]/60 hover:bg-[#EADBB8]'
                      }`}
                    >
                      <CategorySigilIcon sigil={item} color={active ? color : '#5B4024'} size={18} />
                      <span>{SIGIL_LABELS[item]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513] mb-2">
                Color del sello
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {PALETTE_SWATCHES.map((sw) => {
                  const active = color.toLowerCase() === sw.hex.toLowerCase();
                  return (
                    <button
                      key={sw.hex}
                      type="button"
                      onClick={() => setColor(sw.hex)}
                      aria-label={`Color ${sw.label}`}
                      aria-pressed={active}
                      className={`w-8 h-8 border-2 cursor-pointer transition-transform ${
                        active ? 'scale-110 border-[#1F150E] ring-2 ring-[#C8A253]' : 'border-[#7A5932]/70'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    />
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {saving ? 'Guardando...' : editingId ? 'Guardar categoría' : 'Crear categoría'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
