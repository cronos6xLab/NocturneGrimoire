import { useState } from 'react';
import { Cloud, LogIn, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CastleRoomNode,
  HudStats,
  TaskCategory,
  TaskItem,
} from '../types/grimoire';
import { CastleMinimapPanel } from './CastleMinimapPanel';
import { ChronicleView } from './ChronicleView';
import { EcclesiaVitalityGauge, GothicCornerFiligree } from './GothicArt';

interface ProfileViewProps {
  user: User | null;
  authBusy: boolean;
  authError: string | null;
  stats: HudStats;
  rooms: CastleRoomNode[];
  tasks: TaskItem[];
  categories: TaskCategory[];
  telegramConnected: boolean;
  activeCategoryFilter: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onSelectCastleCategory: (categoryId: string) => void;
  onReopenTask: (task: TaskItem) => void;
  onDeleteTask: (task: TaskItem) => void;
}

type ProfileSection = 'vitalidad' | 'mapa' | 'cronica';

export function ProfileView({
  user,
  authBusy,
  authError,
  stats,
  rooms,
  tasks,
  categories,
  telegramConnected,
  activeCategoryFilter,
  onSignIn,
  onSignOut,
  onSelectCastleCategory,
  onReopenTask,
  onDeleteTask,
}: ProfileViewProps) {
  const [section, setSection] = useState<ProfileSection>('vitalidad');

  return (
    <div className="space-y-6">
      {/* Hunter Identity & Cloud Sync Header */}
      <section
        aria-label="Perfil del cazador y sincronización"
        className="gothic-stone-panel relative border border-[#6E5321]/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <GothicCornerFiligree position="tl" tone="gold" />
        <GothicCornerFiligree position="tr" tone="gold" />

        <div className="space-y-1">
          <h1 className="font-gothic text-xl sm:text-2xl font-bold tracking-[0.08em] text-[#F2E6CE]">
            Perfil del Cazador
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono text-[#A99F8C]">
            <span className="text-[#E6C67A] font-semibold">
              {user ? user.displayName || user.email : 'Modo local'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {user
                ? 'Sincronizado con Firebase en la nube'
                : 'Guardado localmente en este dispositivo'}
            </span>
          </div>
          {authError && (
            <p role="alert" className="text-xs font-mono text-[#F05A66] pt-1">
              {authError}
            </p>
          )}
        </div>

        <div className="shrink-0">
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono border border-[#6E5321] bg-[#141A28] hover:bg-[#1E263B] text-[#EDE3CE] cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Cerrar sesión
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono border border-[#C8A253] bg-[#121723] hover:bg-[#1E273B] text-[#E6C67A] cursor-pointer whitespace-nowrap"
            >
              <Cloud className="w-3.5 h-3.5" />
              <LogIn className="w-3.5 h-3.5" />
              {authBusy ? 'Conectando...' : 'Sincronizar con Google'}
            </button>
          )}
        </div>
      </section>

      {/* Clean Segmented Switcher so each Profile card gets its own focused view */}
      <div
        role="tablist"
        aria-label="Secciones de perfil"
        className="inline-flex flex-nowrap items-center gap-1 bg-[#090C14] p-1 border border-[#6E5321]/65 overflow-x-auto max-w-full"
      >
        {(
          [
            { id: 'vitalidad', label: 'Estado HP / MP' },
            { id: 'mapa', label: 'Mapa del Castillo' },
            { id: 'cronica', label: 'Crónica' },
          ] as const
        ).map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 text-xs font-gothic font-semibold tracking-wider uppercase cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#8A1620] text-[#F7EFE0]'
                  : 'text-[#A99F8C] hover:text-[#EDE3CE]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Separated Card Views inside Profile */}
      {section === 'vitalidad' && (
        <div className="space-y-5">
          <EcclesiaVitalityGauge
            stats={stats}
            telegramConnected={telegramConnected}
          />

          <section
            aria-label="Resumen de atributos del perfil"
            className="gothic-stone-panel relative border border-[#6E5321]/75 p-5 sm:p-6"
          >
            <GothicCornerFiligree position="tl" tone="silver" />
            <GothicCornerFiligree position="tr" tone="silver" />
            <h2 className="font-gothic text-base font-bold tracking-[0.1em] text-[#F2E6CE] uppercase pb-3 border-b border-[#C8A253]/25">
              Resumen de Progreso
            </h2>
            <dl className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono tabular-nums">
              <div className="p-3.5 bg-[#0C101A] border border-[#2B344A]">
                <dt className="text-[11px] text-[#A99F8C] uppercase">Pendientes</dt>
                <dd className="mt-1 text-xl font-bold text-[#F5EAD6]">{stats.pendingCount}</dd>
              </div>
              <div className="p-3.5 bg-[#0C101A] border border-[#2B344A]">
                <dt className="text-[11px] text-[#A99F8C] uppercase">Completadas</dt>
                <dd className="mt-1 text-xl font-bold text-[#7CC8FF]">{stats.completedCount}</dd>
              </div>
              <div className="p-3.5 bg-[#0C101A] border border-[#2B344A]">
                <dt className="text-[11px] text-[#A99F8C] uppercase">Vencidas</dt>
                <dd
                  className={`mt-1 text-xl font-bold ${
                    stats.overdueCount > 0 ? 'text-[#F05A66]' : 'text-[#EDE3CE]'
                  }`}
                >
                  {stats.overdueCount}
                </dd>
              </div>
              <div className="p-3.5 bg-[#0C101A] border border-[#2B344A]">
                <dt className="text-[11px] text-[#A99F8C] uppercase">Categorías</dt>
                <dd className="mt-1 text-xl font-bold text-[#E6C67A]">{categories.length}</dd>
              </div>
            </dl>
          </section>
        </div>
      )}

      {section === 'mapa' && (
        <div className="max-w-3xl mx-auto">
          <CastleMinimapPanel
            rooms={rooms}
            stats={stats}
            activeCategoryId={activeCategoryFilter}
            onSelectCategory={onSelectCastleCategory}
          />
          <p className="mt-3 text-center text-xs font-mono text-[#A99F8C]">
            Pulsa cualquier cámara del castillo para abrir la pantalla de Tareas filtrada por esa categoría.
          </p>
        </div>
      )}

      {section === 'cronica' && (
        <ChronicleView
          tasks={tasks}
          categories={categories}
          onReopenTask={onReopenTask}
          onDeleteTask={onDeleteTask}
        />
      )}
    </div>
  );
}
