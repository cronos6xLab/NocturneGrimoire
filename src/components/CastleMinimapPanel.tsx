import type { CastleRoomNode, HudStats } from '../types/grimoire';
import { GothicCornerFiligree } from './GothicArt';

interface CastleMinimapPanelProps {
  rooms: CastleRoomNode[];
  stats: HudStats;
  activeCategoryId: string;
  onSelectCategory: (categoryId: string) => void;
}

export function CastleMinimapPanel({
  rooms,
  stats,
  activeCategoryId,
  onSelectCategory,
}: CastleMinimapPanelProps) {
  return (
    <aside
      aria-label="Mapa del castillo y estadísticas"
      className="relative ecclesia-hud-slate border border-[#6E5321]/85 overflow-hidden"
    >
      {/* Top Map Section with silver gothic filigree matching Order of Ecclesia */}
      <div className="relative bg-[#131823] p-4 border-b border-[#C8A253]/35">
        <GothicCornerFiligree position="tl" tone="silver" />
        <GothicCornerFiligree position="tr" tone="silver" />
        <GothicCornerFiligree position="bl" tone="silver" />
        <GothicCornerFiligree position="br" tone="silver" />

        <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
          <h2 className="font-gothic text-xs font-bold tracking-[0.16em] text-[#D7DFEE] uppercase">
            Mapa del Castillo
          </h2>
          <span className="font-mono tabular-nums text-[11px] text-[#A99F8C]">
            {stats.completionRate}% explorado
          </span>
        </div>

        {/* Interactive Castlevania DS Grid Minimap */}
        <div
          className="relative w-full aspect-[16/10] bg-[#1D2330] border border-[#5B6780]/55 overflow-hidden"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
            backgroundSize: 'calc(100% / 14) calc(100% / 9)',
          }}
        >
          {/* Decorative connecting corridors */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            viewBox="0 0 140 90"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M35 65 H60 V55 H85 M70 55 V40 H95 M70 40 H50 M80 35 V20 H55"
              stroke="rgba(182, 198, 224, 0.28)"
              strokeWidth="1.2"
              fill="none"
            />
          </svg>

          {/* Interactive category rooms */}
          {rooms.map((room) => {
            const isSelected = activeCategoryId === room.categoryId;
            const fillColor = room.cleared
              ? 'rgba(59, 130, 196, 0.72)'
              : room.overdueTasks > 0
                ? 'rgba(184, 29, 41, 0.76)'
                : room.explored
                  ? 'rgba(138, 35, 92, 0.65)'
                  : 'rgba(42, 52, 74, 0.55)';
            const borderColor = isSelected
              ? '#E6C67A'
              : room.cleared
                ? '#7CC8FF'
                : room.overdueTasks > 0
                  ? '#FF7682'
                  : '#D5DDF0';

            return (
              <button
                key={room.id}
                type="button"
                onClick={() =>
                  onSelectCategory(isSelected ? 'todas' : room.categoryId)
                }
                aria-label={`Filtrar por categoría ${room.categoryName} (${room.completedTasks} de ${room.totalTasks} completadas)`}
                aria-pressed={isSelected}
                title={`${room.categoryName}: ${room.completedTasks}/${room.totalTasks}`}
                className="absolute cursor-pointer transition-transform duration-150 hover:scale-[1.06] focus-visible:outline-2 focus-visible:outline-[#E6C67A]"
                style={{
                  left: `${(room.x / 14) * 100}%`,
                  top: `${(room.y / 9) * 100}%`,
                  width: `${(room.w / 14) * 100}%`,
                  height: `${(room.h / 9) * 100}%`,
                  backgroundColor: fillColor,
                  border: `1.5px solid ${borderColor}`,
                  boxShadow: isSelected
                    ? '0 0 12px rgba(230, 198, 122, 0.7)'
                    : 'inset 0 0 6px rgba(0,0,0,0.45)',
                }}
              >
                <span className="sr-only">{room.categoryName}</span>
                {room.overdueTasks > 0 && (
                  <span
                    aria-hidden="true"
                    className="block w-1.5 h-1.5 mx-auto bg-[#F5EAD6]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Legend (clean unboxed text with subtle swatches) */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#A99F8C] px-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-[#8A235C] border border-[#D5DDF0]" />
            Activa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-[#3B82C4] border border-[#7CC8FF]" />
            Completada
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block w-2.5 h-2.5 bg-[#B81D29] border border-[#FF7682]" />
            Vencida
          </span>
        </div>
      </div>

      {/* Bottom Order of Ecclesia speckled stats readout */}
      <div className="px-4 py-3 grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono tabular-nums text-xs bg-[#141925]/95">
        <div className="flex items-center justify-between text-[#A99F8C]">
          <span>PENDIENTES</span>
          <span className="text-[#EDE3CE] font-semibold">{stats.pendingCount}</span>
        </div>
        <div className="flex items-center justify-between text-[#A99F8C]">
          <span>COMPLETADAS</span>
          <span className="text-[#7CC8FF] font-semibold">{stats.completedCount}</span>
        </div>
        <div className="flex items-center justify-between text-[#A99F8C]">
          <span>VENCIDAS</span>
          <span className={stats.overdueCount > 0 ? 'text-[#F05A66] font-semibold' : 'text-[#EDE3CE]'}>
            {stats.overdueCount}
          </span>
        </div>
        <div className="flex items-center justify-between text-[#A99F8C]">
          <span>ALAS</span>
          <span className="text-[#E6C67A] font-semibold">{rooms.length}</span>
        </div>
      </div>
    </aside>
  );
}
