import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Image as ImageIcon, Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import type {
  TaskCategory,
  TaskImage,
  TaskItem,
  TaskLink,
  TaskPriority,
} from '../types/grimoire';
import {
  BLUEPRINT_LIMITS,
  generateSafeId,
  isSafeImageSource,
  normalizeHttpUrl,
  validateTaskInput,
  validateTaskLinkInput,
} from '../utils/grimoireLogic';
import { GothicCornerFiligree } from './GothicArt';

interface TaskModalProps {
  isOpen: boolean;
  editingTask: TaskItem | null;
  categories: TaskCategory[];
  defaultCategoryId?: string;
  initialDateKey?: string | null;
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    title: string;
    notes: string;
    categoryId: string;
    priority: TaskPriority;
    dueAt: string;
    reminderEnabled: boolean;
    links: TaskLink[];
    images: TaskImage[];
  }) => Promise<void> | void;
}

function toDatetimeLocalValue(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('El archivo seleccionado no es una imagen válida.'));
      img.onload = () => {
        const maxSide = 480;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxSide || height > maxSide) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxSide) / width));
            width = maxSide;
          } else {
            width = Math.max(1, Math.round((width * maxSide) / height));
            height = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen en el navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        if (dataUrl.length > BLUEPRINT_LIMITS.IMAGE_URL_MAX) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.45);
        }
        if (dataUrl.length > BLUEPRINT_LIMITS.IMAGE_URL_MAX) {
          reject(new Error('La imagen sigue siendo demasiado grande; elige una más ligera.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function TaskModal({
  isOpen,
  editingTask,
  categories,
  defaultCategoryId,
  initialDateKey,
  onClose,
  onSave,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('media');
  const [dueLocal, setDueLocal] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(true);

  const [links, setLinks] = useState<TaskLink[]>([]);
  const [linkTitleInput, setLinkTitleInput] = useState('');
  const [linkUrlInput, setLinkUrlInput] = useState('');

  const [images, setImages] = useState<TaskImage[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());
  const [uploadingImage, setUploadingImage] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (editingTask) {
      setTitle(editingTask.title);
      setNotes(editingTask.notes);
      setCategoryId(editingTask.categoryId);
      setPriority(editingTask.priority);
      setDueLocal(toDatetimeLocalValue(editingTask.dueAt));
      setReminderEnabled(editingTask.reminderEnabled);
      setLinks(Array.isArray(editingTask.links) ? editingTask.links : []);
      setImages(Array.isArray(editingTask.images) ? editingTask.images : []);
    } else {
      setTitle('');
      setNotes('');
      const initialCat =
        (defaultCategoryId && defaultCategoryId !== 'todas' ? defaultCategoryId : '') ||
        categories[0]?.id ||
        '';
      setCategoryId(initialCat);
      setPriority('media');
      if (initialDateKey) {
        setDueLocal(`${initialDateKey}T09:00`);
        setReminderEnabled(true);
      } else {
        const soon = new Date(Date.now() + 4 * 3600_000);
        setDueLocal(toDatetimeLocalValue(soon.toISOString()));
        setReminderEnabled(true);
      }
      setLinks([]);
      setImages([]);
    }
    setLinkTitleInput('');
    setLinkUrlInput('');
    setImageUrlInput('');
    setFailedImageIds(new Set());
    setError(null);
  }, [isOpen, editingTask, categories, defaultCategoryId, initialDateKey]);

  if (!isOpen) return null;

  function handleDueChange(nextVal: string) {
    setDueLocal(nextVal);
    // Automatically enable Telegram notification whenever a date/time is assigned
    if (nextVal.trim()) {
      setReminderEnabled(true);
    }
  }

  function handleAddLink() {
    if (links.length >= BLUEPRINT_LIMITS.MAX_LINKS) {
      setError(`Puedes guardar un máximo de ${BLUEPRINT_LIMITS.MAX_LINKS} enlaces por tarea.`);
      return;
    }
    const validationErr = validateTaskLinkInput(linkUrlInput, linkTitleInput);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    const normalizedUrl = normalizeHttpUrl(linkUrlInput);
    const derivedTitle =
      linkTitleInput.trim() ||
      normalizedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 48);

    setLinks((prev) => [
      ...prev,
      {
        id: generateSafeId('lnk'),
        title: derivedTitle,
        url: normalizedUrl,
      },
    ]);
    setLinkTitleInput('');
    setLinkUrlInput('');
    setError(null);
  }

  function handleRemoveLink(id: string) {
    setLinks((prev) => prev.filter((item) => item.id !== id));
  }

  function handleAddImageUrl() {
    if (images.length >= BLUEPRINT_LIMITS.MAX_IMAGES) {
      setError(`Puedes adjuntar un máximo de ${BLUEPRINT_LIMITS.MAX_IMAGES} imágenes por tarea.`);
      return;
    }
    const normalized = normalizeHttpUrl(imageUrlInput);
    if (!isSafeImageSource(normalized)) {
      setError('Ingresa una URL de imagen válida que comience con https:// o http://.');
      return;
    }
    setImages((prev) => [
      ...prev,
      {
        id: generateSafeId('img'),
        name: `Imagen ${prev.length + 1}`,
        url: normalized,
      },
    ]);
    setImageUrlInput('');
    setError(null);
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (images.length >= BLUEPRINT_LIMITS.MAX_IMAGES) {
      setError(`Puedes adjuntar un máximo de ${BLUEPRINT_LIMITS.MAX_IMAGES} imágenes por tarea.`);
      return;
    }
    if (!file.type.startsWith('image/')) {
      setError('Solo se permiten archivos de imagen (JPG, PNG, WEBP).');
      return;
    }
    setUploadingImage(true);
    setError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setImages((prev) => [
        ...prev,
        {
          id: generateSafeId('img'),
          name: file.name.slice(0, 48),
          url: dataUrl,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo adjuntar la imagen.');
    } finally {
      setUploadingImage(false);
    }
  }

  function handleRemoveImage(id: string) {
    setImages((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    // Auto-include a pending typed link if the user typed one without clicking "Añadir enlace"
    let finalLinks = links;
    if (linkUrlInput.trim()) {
      const linkErr = validateTaskLinkInput(linkUrlInput, linkTitleInput);
      if (linkErr) {
        setError(linkErr);
        return;
      }
      if (finalLinks.length < BLUEPRINT_LIMITS.MAX_LINKS) {
        const normalizedUrl = normalizeHttpUrl(linkUrlInput);
        finalLinks = [
          ...finalLinks,
          {
            id: generateSafeId('lnk'),
            title:
              linkTitleInput.trim() ||
              normalizedUrl.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 48),
            url: normalizedUrl,
          },
        ];
      }
    }

    // Auto-include a pending typed image URL if the user pasted one without clicking "+ URL"
    let finalImages = images;
    if (imageUrlInput.trim()) {
      if (finalImages.length >= BLUEPRINT_LIMITS.MAX_IMAGES) {
        setError(`Puedes adjuntar un máximo de ${BLUEPRINT_LIMITS.MAX_IMAGES} imágenes por tarea.`);
        return;
      }
      const normalizedImageUrl = normalizeHttpUrl(imageUrlInput);
      if (!isSafeImageSource(normalizedImageUrl)) {
        setError('Ingresa una URL de imagen válida que comience con https:// o http://.');
        return;
      }
      finalImages = [
        ...finalImages,
        {
          id: generateSafeId('img'),
          name: `Imagen ${finalImages.length + 1}`,
          url: normalizedImageUrl,
        },
      ];
    }

    const dueAtIso = dueLocal ? new Date(dueLocal).toISOString() : '';
    const validationError = validateTaskInput({
      title,
      notes,
      categoryId,
      dueAt: dueAtIso,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSave({
        id: editingTask?.id,
        title: title.trim(),
        notes: notes.trim(),
        categoryId,
        priority,
        dueAt: dueAtIso,
        reminderEnabled: Boolean(dueAtIso) ? reminderEnabled : false,
        links: finalLinks,
        images: finalImages,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tarea.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="relative w-full max-w-2xl aged-parchment border-2 border-[#C8A253] animate-unfurl my-auto max-h-[92vh] flex flex-col">
        <GothicCornerFiligree position="tl" tone="crimson" />
        <GothicCornerFiligree position="tr" tone="crimson" />
        <GothicCornerFiligree position="bl" tone="crimson" />
        <GothicCornerFiligree position="br" tone="crimson" />

        <div className="flex items-center justify-between px-5 sm:px-6 py-4 bg-[#111521] border-b border-[#C8A253]/70 shrink-0">
          <h2
            id="task-modal-title"
            className="font-gothic text-base sm:text-lg font-bold tracking-[0.12em] text-[#F2E6CE] uppercase"
          >
            {editingTask ? 'Editar tarea' : 'Nueva tarea'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de tarea"
            className="p-2.5 text-[#A99F8C] hover:text-[#F2E6CE] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="p-3 bg-[#7D141D] text-[#F7EFE0] text-sm font-mono border border-[#4A0B11]"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="task-title-input"
              className="block font-gothic text-xs font-bold tracking-wider uppercase text-[#3A2513] mb-1.5"
            >
              Título de la tarea *
            </label>
            <input
              id="task-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.TASK_TITLE_MAX}
              placeholder="Ej. Revisar enlace de proyecto o comprar suministros"
              className="w-full px-3.5 py-2.5 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-category-select"
                className="block font-gothic text-xs font-bold tracking-wider uppercase text-[#3A2513] mb-1.5"
              >
                Categoría *
              </label>
              <select
                id="task-category-select"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] text-base focus:outline-none focus:border-[#8A1620]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-priority-select"
                className="block font-gothic text-xs font-bold tracking-wider uppercase text-[#3A2513] mb-1.5"
              >
                Prioridad
              </label>
              <select
                id="task-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2.5 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] text-base focus:outline-none focus:border-[#8A1620]"
              >
                <option value="baja">Baja (+35 EXP)</option>
                <option value="media">Media (+65 EXP)</option>
                <option value="alta">Alta (+110 EXP)</option>
                <option value="critica">Crítica (+180 EXP)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label
                htmlFor="task-due-input"
                className="block font-gothic text-xs font-bold tracking-wider uppercase text-[#3A2513] mb-1.5"
              >
                Fecha y hora del recordatorio
              </label>
              <input
                id="task-due-input"
                type="datetime-local"
                value={dueLocal}
                onChange={(e) => handleDueChange(e.target.value)}
                className="w-full px-3 py-2.5 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] font-mono text-base focus:outline-none focus:border-[#8A1620]"
              />
            </div>

            <label className="flex items-start gap-2.5 py-2.5 px-3 bg-[#D8C59E]/80 border border-[#8E6C42]/60 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="w-4 h-4 mt-1 accent-[#8A1620]"
              />
              <span className="text-sm leading-snug text-[#23170F]">
                <strong className="block font-semibold">Notificar automáticamente en Telegram</strong>
                <span className="text-xs text-[#5B4024]">
                  Se activa al asignar fecha y hora.
                </span>
              </span>
            </label>
          </div>

          <div>
            <label
              htmlFor="task-notes-input"
              className="block font-gothic text-xs font-bold tracking-wider uppercase text-[#3A2513] mb-1.5"
            >
              Notas y detalles
            </label>
            <textarea
              id="task-notes-input"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.TASK_NOTES_MAX}
              placeholder="Agrega pasos o recordatorios importantes..."
              className="w-full px-3.5 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620] resize-none"
            />
          </div>

          {/* Saved Links Section */}
          <div className="pt-3 border-t border-[#7A5932]/35 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513]">
                <Link2 className="w-3.5 h-3.5" />
                Enlaces para revisar después ({links.length}/{BLUEPRINT_LIMITS.MAX_LINKS})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                aria-label="Título del enlace"
                value={linkTitleInput}
                onChange={(e) => setLinkTitleInput(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.LINK_TITLE_MAX}
                placeholder="Título (opcional)"
                className="sm:col-span-4 px-3 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620]"
              />
              <input
                type="url"
                aria-label="URL del enlace"
                value={linkUrlInput}
                onChange={(e) => setLinkUrlInput(e.target.value)}
                placeholder="https://ejemplo.com/articulo"
                className="sm:col-span-6 px-3 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620]"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-mono font-semibold border border-[#7A5932] bg-[#D6C198] hover:bg-[#CBB385] text-[#23170F] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Añadir
              </button>
            </div>

            {links.length > 0 && (
              <ul className="space-y-1.5">
                {links.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#F5ECD7]/90 border border-[#8E6C42]/60 text-xs font-mono"
                  >
                    <div className="min-w-0 truncate text-[#1F150E]">
                      <strong>{item.title}</strong>{' '}
                      <span className="text-[#694B2D]">({item.url})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLink(item.id)}
                      aria-label={`Quitar enlace ${item.title}`}
                      className="p-1 text-[#8A1620] hover:bg-[#E5C6C2] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Attached Images Section */}
          <div className="pt-3 border-t border-[#7A5932]/35 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513]">
                <ImageIcon className="w-3.5 h-3.5" />
                Imágenes adjuntas ({images.length}/{BLUEPRINT_LIMITS.MAX_IMAGES})
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-mono font-semibold border border-[#7A5932] bg-[#151B28] hover:bg-[#222B3F] text-[#F2E6CE] cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImage ? 'Procesando...' : 'Subir imagen'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleFileUpload(e)}
                  className="sr-only"
                />
              </label>

              <input
                type="url"
                aria-label="URL de imagen"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="O pega URL de imagen (https://...)"
                className="flex-1 px-3 py-2 bg-[#F5ECD7] border border-[#7A5932] text-[#1F150E] placeholder:text-[#7D664B] text-base focus:outline-none focus:border-[#8A1620]"
              />

              <button
                type="button"
                onClick={handleAddImageUrl}
                className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-mono font-semibold border border-[#7A5932] bg-[#D6C198] hover:bg-[#CBB385] text-[#23170F] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                {images.map((img) => {
                  const hasFailed = failedImageIds.has(img.id);
                  return (
                    <div
                      key={img.id}
                      className="relative group border border-[#7A5932] bg-[#141925] overflow-hidden"
                    >
                      {hasFailed ? (
                        <div className="w-full h-20 flex flex-col items-center justify-center gap-1 px-2 text-center bg-[#101521] text-[#A99F8C]">
                          <ImageIcon className="w-4 h-4 text-[#C8A253]" />
                          <span className="text-[10px] font-mono leading-tight">
                            No disponible
                          </span>
                        </div>
                      ) : (
                        <img
                          src={img.url}
                          alt={img.name}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImageIds((prev) => new Set(prev).add(img.id))
                          }
                          className="w-full h-20 object-cover"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label={`Quitar imagen ${img.name}`}
                        className="absolute top-1 right-1 p-1.5 bg-[#7D141D] text-[#F7EFE0] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#7A5932]/35 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-mono font-semibold uppercase tracking-wider border border-[#7A5932] text-[#3A2513] hover:bg-[#D2BE95] cursor-pointer whitespace-nowrap"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || uploadingImage}
              className="px-5 py-2 text-xs font-gothic font-bold uppercase tracking-wider border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {submitting ? 'Guardando...' : editingTask ? 'Guardar cambios' : 'Crear tarea'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
