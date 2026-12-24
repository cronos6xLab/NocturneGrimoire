import { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import type { TaskCategory, TaskItem } from '../types/grimoire';
import {
  PRIORITY_LABELS,
  formatRelativeCountdown,
  formatSpanishDateTime,
  isSafeHttpUrl,
  isSafeImageSource,
  isTaskOverdue,
} from '../utils/grimoireLogic';
import { CategorySigilIcon, GothicCornerFiligree, WaxSealStamp } from './GothicArt';

interface ParchmentDossierProps {
  task: TaskItem | null;
  category: TaskCategory | undefined;
  sendingTelegram: boolean;
  onClose: () => void;
  onToggleComplete: (task: TaskItem) => void;
  onEdit: (task: TaskItem) => void;
  onDelete: (task: TaskItem) => void;
  onSendTelegram: (task: TaskItem) => void;
}

export function ParchmentDossier({
  task,
  category,
  sendingTelegram,
  onClose,
  onToggleComplete,
  onEdit,
  onDelete,
  onSendTelegram,
}: ParchmentDossierProps) {
  const [lightboxImage, setLightboxImage] = useState<{ name: string; url: string } | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [brokenImageIds, setBrokenImageIds] = useState<Set<string>>(new Set());
  const [lightboxBroken, setLightboxBroken] = useState(false);

  useEffect(() => {
    setConfirmingDelete(false);
    setBrokenImageIds(new Set());
    setLightboxImage(null);
    setLightboxBroken(false);
  }, [task?.id]);

  useEffect(() => {
    if (!task) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else {
          onClose();
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [task, lightboxImage, onClose]);

  if (!task) return null;

  const overdue = isTaskOverdue(task);
  const entryNo = `NO .${String(task.entryNumber).padStart(3, '0')}`;
  const sigilColor = category?.color || '#C8A253';
  const safeLinks = (task.links ?? []).filter((l) => isSafeHttpUrl(l.url));
  const safeImages = (task.images ?? []).filter((img) => isSafeImageSource(img.url));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/82 backdrop-blur-[2px] overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalle de tarea ${task.title}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-xl overflow-hidden border-2 border-[#C8A253]/90 bg-[#0D111C] animate-unfurl my-auto max-h-[92vh] flex flex-col">
        {/* Top Order of Ecclesia Bestiary/Inventory dark navy header */}
        <div className="px-4 sm:px-5 py-3 bg-[#0C101A] border-b border-[#C8A253]/50 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
            <span className="font-bold tracking-[0.14em] text-[#E6C67A]">{entryNo}</span>
            <span aria-hidden="true" className="text-[#595347]">·</span>
            <span className="text-[#A99F8C]">+{task.xpReward} EXP</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle de tarea"
            className="p-2.5 text-[#A99F8C] hover:text-[#F2E6CE] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Aged Vellum Parchment Scroll Body */}
        <div className="aged-parchment relative p-5 sm:p-6 overflow-y-auto space-y-4">
          <GothicCornerFiligree position="tl" tone="crimson" />
          <GothicCornerFiligree position="tr" tone="crimson" />
          <GothicCornerFiligree position="bl" tone="crimson" />
          <GothicCornerFiligree position="br" tone="crimson" />

          {/* Gold-framed sigil portrait + Title */}
          <div className="flex items-start gap-4">
            <div
              className="w-16 h-16 shrink-0 bg-[#121622] border-2 border-[#C8A253] flex flex-col items-center justify-center shadow-[inset_0_0_16px_rgba(0,0,0,0.8)]"
              aria-hidden="true"
            >
              <CategorySigilIcon
                sigil={category?.sigil || 'crest'}
                color={sigilColor}
                size={30}
              />
              <span className="mt-1 font-mono text-[9px] tracking-wider text-[#C8A253] uppercase">
                {(category?.wingCode.split('·')[0] || 'ALA I').trim()}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-[#5B4024]">
                <span>{category?.name || 'General'}</span>
                <span aria-hidden="true">·</span>
                <span>{category?.wingCode || 'ALA PRINCIPAL'}</span>
              </div>
              <h3 className="mt-1 font-gothic text-lg sm:text-xl font-bold leading-snug text-[#1F150E]">
                {task.title}
              </h3>
            </div>
          </div>

          {/* Unboxed semantic metadata row with wax seal */}
          <div className="pt-3 border-t border-[#7A5932]/35 flex flex-wrap items-center justify-between gap-2 text-xs text-[#3B2614]">
            <WaxSealStamp
              label={`Prioridad ${PRIORITY_LABELS[task.priority]}`}
              tone={
                task.priority === 'critica'
                  ? 'crimson'
                  : task.priority === 'alta'
                    ? 'gold'
                    : 'azure'
              }
            />
            <span
              className={`font-mono tabular-nums font-semibold ${
                overdue ? 'text-[#8A1620]' : 'text-[#4A3219]'
              }`}
            >
              {task.status === 'completada'
                ? 'Completada'
                : formatRelativeCountdown(task.dueAt)}
            </span>
          </div>

          {/* Parchment notes */}
          <div className="text-[16px] leading-relaxed text-[#2A1C12]">
            {task.notes.trim() ? (
              <p className="whitespace-pre-line">{task.notes}</p>
            ) : (
              <p className="italic text-[#6C5236]">
                Sin anotaciones adicionales en este pergamino.
              </p>
            )}
          </div>

          {/* Saved Links */}
          {safeLinks.length > 0 && (
            <div className="pt-3 border-t border-[#7A5932]/35 space-y-2">
              <h4 className="inline-flex items-center gap-1.5 font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513]">
                <Link2 className="w-3.5 h-3.5" />
                Enlaces guardados ({safeLinks.length})
              </h4>
              <ul className="space-y-1.5">
                {safeLinks.map((lnk) => (
                  <li key={lnk.id}>
                    <a
                      href={lnk.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F5ECD7] border border-[#8E6C42] hover:border-[#8A1620] text-[#1F150E] text-xs font-mono transition-colors"
                    >
                      <span className="truncate">
                        <strong className="text-[#8A1620]">{lnk.title}</strong>{' '}
                        <span className="text-[#694B2D]">· {lnk.url}</span>
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#5B4024]" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Saved Images */}
          {safeImages.length > 0 && (
            <div className="pt-3 border-t border-[#7A5932]/35 space-y-2">
              <h4 className="inline-flex items-center gap-1.5 font-gothic text-xs font-bold uppercase tracking-wider text-[#3A2513]">
                <ImageIcon className="w-3.5 h-3.5" />
                Imágenes adjuntas ({safeImages.length})
              </h4>
              <div className="grid grid-cols-2 gap-2.5">
                {safeImages.map((img) => {
                  const isBroken = brokenImageIds.has(img.id);
                  if (isBroken) {
                    return (
                      <div
                        key={img.id}
                        className="h-28 border-2 border-[#7A5932]/80 bg-[#121622] flex flex-col items-center justify-center gap-1.5 px-3 text-center text-[#A99F8C]"
                      >
                        <ImageIcon className="w-5 h-5 text-[#C8A253]" />
                        <span className="text-[11px] font-mono leading-tight truncate max-w-full">
                          Imagen no disponible
                        </span>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => {
                        setLightboxBroken(false);
                        setLightboxImage({ name: img.name, url: img.url });
                      }}
                      aria-label={`Ampliar imagen ${img.name}`}
                      className="group relative border-2 border-[#7A5932] bg-[#121622] overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[#8A1620]"
                    >
                      <img
                        src={img.url}
                        alt={img.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImageIds((prev) => new Set(prev).add(img.id))
                        }
                        className="w-full h-28 object-cover group-hover:scale-[1.03] transition-transform"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Deadline & Telegram metadata */}
          <dl className="pt-3 border-t border-[#7A5932]/35 space-y-1.5 text-xs font-mono tabular-nums text-[#3E2A17]">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#694B2D]">Fecha y hora límite</dt>
              <dd className="font-semibold text-[#1F150E]">
                {formatSpanishDateTime(task.dueAt)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#694B2D] inline-flex items-center gap-1">
                <Bell className="w-3.5 h-3.5" />
                Aviso automático Telegram
              </dt>
              <dd className="font-semibold text-[#1F150E]">
                {task.notified
                  ? 'Enviado'
                  : task.reminderEnabled && task.dueAt
                    ? 'Programado automáticamente'
                    : 'Desactivado'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Action Footer */}
        <div className="p-3.5 bg-[#0C101A] border-t border-[#C8A253]/40 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onToggleComplete(task)}
            className="col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-gothic font-bold tracking-wider uppercase cursor-pointer transition-colors whitespace-nowrap border border-[#C8A253] bg-[#8A1620] hover:bg-[#A61C28] text-[#F7EFE0] focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
          >
            {task.status === 'completada' ? (
              <>
                <RotateCcw className="w-3.5 h-3.5" />
                Reabrir tarea
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5" />
                Marcar completada
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSendTelegram(task)}
            disabled={sendingTelegram}
            className="col-span-2 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-mono font-semibold cursor-pointer transition-colors whitespace-nowrap border border-[#3B82C4]/75 bg-[#122847] hover:bg-[#1B3B66] disabled:opacity-60 text-[#D8ECFF] focus-visible:outline-2 focus-visible:outline-[#67B8F7]"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingTelegram ? 'Enviando a Telegram...' : 'Enviar aviso a Telegram ahora'}
          </button>

          {confirmingDelete ? (
            <div className="col-span-2 flex items-center justify-between gap-2 px-3 py-2 border border-[#9E1B24] bg-[#280D13]">
              <span className="text-xs font-mono text-[#F8C6CB]">
                ¿Eliminar esta tarea?
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="px-3 py-1.5 text-xs font-mono border border-[#6E5321] bg-[#151B28] hover:bg-[#1F2739] text-[#EDE3CE] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(task)}
                  className="px-3 py-1.5 text-xs font-mono font-bold border border-[#C82333] bg-[#9E1B24] hover:bg-[#B81D29] text-[#F7EFE0] cursor-pointer"
                >
                  Confirmar
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(task)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-mono cursor-pointer transition-colors whitespace-nowrap border border-[#6E5321] bg-[#151B28] hover:bg-[#1F2739] text-[#EDE3CE] focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar
              </button>

              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-mono cursor-pointer transition-colors whitespace-nowrap border border-[#7D141D] bg-[#1E1015] hover:bg-[#3A141D] text-[#F4B6BC] focus-visible:outline-2 focus-visible:outline-[#C82333]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Eliminar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Image Lightbox Preview */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[60] bg-black/92 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-3xl max-h-[85vh] border-2 border-[#C8A253] bg-[#0B0E17] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Cerrar vista previa de imagen"
              className="absolute -top-3.5 -right-3.5 p-2 bg-[#8A1620] border border-[#C8A253] text-[#F7EFE0] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {lightboxBroken ? (
              <div className="w-72 h-48 flex flex-col items-center justify-center gap-2 text-[#A99F8C] p-6 text-center">
                <ImageIcon className="w-7 h-7 text-[#C8A253]" />
                <span className="text-xs font-mono">No se pudo cargar la imagen externa.</span>
              </div>
            ) : (
              <img
                src={lightboxImage.url}
                alt={lightboxImage.name}
                referrerPolicy="no-referrer"
                onError={() => setLightboxBroken(true)}
                className="max-h-[78vh] max-w-full object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
