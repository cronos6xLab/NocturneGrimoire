import type { CategorySigil, HudStats } from '../types/grimoire';

export function CrescentBrandMark() {
  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="w-7 h-7 sm:w-[34px] sm:h-[34px] shrink-0 drop-shadow-[0_0_8px_rgba(200,35,51,0.45)]"
      >
        {/* Crescent moon C inspired by Castlevania Nocturne logo */}
        <path
          d="M27.5 6.5C18.8 5.2 10.6 10.7 8.4 19.3C6.2 27.9 11 36.4 19.6 37.9C23.5 38.6 27.2 37.6 30.2 35.4C24.5 36.1 18.8 32.8 16.7 26.8C14.6 20.6 17.5 13.7 23.3 10.9C25.2 10 27.3 9.6 29.4 9.7C28.8 8.4 28.2 7.3 27.5 6.5Z"
          fill="url(#crescentGrad)"
          stroke="#E6C67A"
          strokeWidth="0.9"
        />
        {/* Starburst glint on crescent outer arc */}
        <path
          d="M8.5 19.5L4 19.5M8.5 19.5L13 19.5M8.5 19.5L8.5 14.5M8.5 19.5L8.5 24.5"
          stroke="#F7EFE0"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        {/* Subtle Belmont cross inside moon cavity */}
        <path
          d="M25.5 14.5V27.5M21.5 19H29.5"
          stroke="#C8A253"
          strokeWidth="1.4"
          strokeLinecap="square"
        />
        <circle cx="25.5" cy="19" r="2.2" fill="#9E1B24" stroke="#E6C67A" strokeWidth="0.8" />
        <defs>
          <linearGradient id="crescentGrad" x1="8" y1="6" x2="29" y2="38" gradientUnits="userSpaceOnUse">
            <stop stopColor="#F5EAD6" />
            <stop offset="0.55" stopColor="#C8A253" />
            <stop offset="1" stopColor="#9E1B24" />
          </linearGradient>
        </defs>
      </svg>
      <span className="font-gothic text-[13px] sm:text-[18px] font-bold tracking-[0.08em] sm:tracking-[0.14em] text-[#F2E6CE] whitespace-nowrap">
        NOCTURNE GRIMOIRE
      </span>
    </span>
  );
}

export function GothicCornerFiligree({
  position,
  tone = 'gold',
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  tone?: 'gold' | 'silver' | 'crimson';
}) {
  const transforms: Record<typeof position, string> = {
    tl: '',
    tr: 'scale(-1, 1)',
    bl: 'scale(1, -1)',
    br: 'scale(-1, -1)',
  };
  const posClasses: Record<typeof position, string> = {
    tl: 'top-0 left-0',
    tr: 'top-0 right-0',
    bl: 'bottom-0 left-0',
    br: 'bottom-0 right-0',
  };
  const strokeColor =
    tone === 'silver' ? '#AEB9CE' : tone === 'crimson' ? '#B82532' : '#C8A253';

  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none absolute ${posClasses[position]} z-10`}
      style={{ transform: transforms[position] }}
    >
      <path
        d="M2 30V6C2 3.8 3.8 2 6 2H30"
        stroke={strokeColor}
        strokeWidth="1.4"
      />
      <path
        d="M6 24C6 16 10 10 17 7C12 9 9 12 7 17"
        stroke={strokeColor}
        strokeWidth="1"
        opacity="0.85"
      />
      <path
        d="M5 5L11 11M2 13C5 13 7 11 8 8"
        stroke={strokeColor}
        strokeWidth="0.9"
        opacity="0.7"
      />
      <circle cx="5.5" cy="5.5" r="1.6" fill={strokeColor} />
    </svg>
  );
}

export function BloodDripDivider() {
  return (
    <div className="relative w-full h-5 flex items-center select-none pointer-events-none" aria-hidden="true">
      <svg className="w-full h-5" viewBox="0 0 800 20" preserveAspectRatio="none" fill="none">
        <line x1="0" y1="5" x2="800" y2="5" stroke="url(#dividerGold)" strokeWidth="1" />
        <line x1="40" y1="8" x2="760" y2="8" stroke="rgba(158,27,36,0.45)" strokeWidth="0.8" />
        {/* Ornate diamond centerpiece */}
        <path d="M400 1L406 5L400 11L394 5Z" fill="#9E1B24" stroke="#E6C67A" strokeWidth="0.8" />
        {/* Delicate blood drops hanging beneath the wrought-iron bar */}
        <path
          d="M160 5C160 5 163 11 163 13.2C163 14.8 161.7 16 160 16C158.3 16 157 14.8 157 13.2C157 11 160 5 160 5Z"
          fill="#9E1B24"
          className="animate-blood-drip"
        />
        <path
          d="M625 5C625 5 627.5 10 627.5 12C627.5 13.4 626.4 14.5 625 14.5C623.6 14.5 622.5 13.4 622.5 12C622.5 10 625 5 625 5Z"
          fill="#7D141D"
          className="animate-blood-drip"
        />
        <defs>
          <linearGradient id="dividerGold" x1="0" y1="5" x2="800" y2="5" gradientUnits="userSpaceOnUse">
            <stop stopColor="rgba(200,162,83,0)" />
            <stop offset="0.2" stopColor="rgba(200,162,83,0.55)" />
            <stop offset="0.5" stopColor="rgba(230,198,122,0.9)" />
            <stop offset="0.8" stopColor="rgba(200,162,83,0.55)" />
            <stop offset="1" stopColor="rgba(200,162,83,0)" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
}

export function CathedralBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
      aria-hidden="true"
    >
      {/* Subtle Gothic pointed cathedral arches silhouette (Belmont's Curse reference) */}
      <svg
        className="absolute inset-x-0 top-0 w-full h-[520px] opacity-[0.24]"
        viewBox="0 0 1440 520"
        preserveAspectRatio="xMidYMin slice"
        fill="none"
      >
        {[120, 460, 800, 1140].map((x) => (
          <g key={x}>
            {/* Stone pillar */}
            <rect x={x - 28} y="0" width="56" height="520" fill="#182235" />
            <rect x={x - 36} y="150" width="72" height="18" fill="#23304A" />
            {/* Pointed gothic arch */}
            <path
              d={`M${x + 28} 165 Q${x + 170} 18 ${x + 312} 165`}
              stroke="#334566"
              strokeWidth="4"
              fill="none"
            />
            <path
              d={`M${x + 48} 165 Q${x + 170} 46 ${x + 292} 165`}
              stroke="#273550"
              strokeWidth="2"
              fill="none"
            />
            {/* Hanging wall sconce & golden candle halo */}
            <circle
              cx={x}
              cy="228"
              r="34"
              fill="url(#candleHalo)"
              className="animate-candle"
            />
            <path d={`M${x} 214 L${x + 3} 226 L${x - 3} 226 Z`} fill="#F4C768" />
            <rect x={x - 2} y="226" width="4" height="14" fill="#9A7E4B" />
          </g>
        ))}
        {/* Crimson eclipse moon behind center arch (Castlevania Nocturne S2 reference) */}
        <circle cx="720" cy="110" r="95" fill="url(#eclipseGlow)" />
        <circle cx="720" cy="110" r="64" fill="#07090F" opacity="0.72" />
        <defs>
          <radialGradient id="candleHalo" cx="0.5" cy="0.5" r="0.5">
            <stop stopColor="#F5B94E" stopOpacity="0.55" />
            <stop offset="0.6" stopColor="#C87A24" stopOpacity="0.18" />
            <stop offset="1" stopColor="#C87A24" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="eclipseGlow" cx="0.5" cy="0.5" r="0.5">
            <stop stopColor="#C82333" stopOpacity="0.45" />
            <stop offset="0.7" stopColor="#9E1B24" stopOpacity="0.16" />
            <stop offset="1" stopColor="#9E1B24" stopOpacity="0" />
          </radialGradient>
        </defs>
      </svg>

      {/* Subtle floating nocturnal embers/ash particles */}
      <div className="absolute bottom-12 left-[14%] w-1.5 h-1.5 rounded-full bg-[#E6C67A]/40 animate-ash-drift" />
      <div
        className="absolute bottom-24 left-[42%] w-1 h-2 rounded-full bg-[#C82333]/50 animate-ash-drift"
        style={{ animationDelay: '2.4s' }}
      />
      <div
        className="absolute bottom-8 right-[22%] w-1.5 h-1.5 rounded-full bg-[#67B8F7]/45 animate-ash-drift"
        style={{ animationDelay: '4.6s' }}
      />
    </div>
  );
}

export function CategorySigilIcon({
  sigil,
  color = '#C8A253',
  size = 20,
}: {
  sigil: CategorySigil;
  color?: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {sigil === 'crest' && (
        <>
          <path
            d="M12 2.5L19 5.5V12.5C19 17 15.8 20.4 12 21.8C8.2 20.4 5 17 5 12.5V5.5L12 2.5Z"
            stroke={color}
            strokeWidth="1.6"
            fill={`${color}22`}
          />
          <path d="M12 6.5V17M8.5 10.5H15.5" stroke={color} strokeWidth="1.6" />
        </>
      )}
      {sigil === 'grimoire' && (
        <>
          <path
            d="M5 4.5C5 3.7 5.7 3 6.5 3H18.5V19.5H6.5C5.7 19.5 5 20.2 5 21V4.5Z"
            stroke={color}
            strokeWidth="1.6"
            fill={`${color}22`}
          />
          <path d="M5 18.5C5 17.7 5.7 17 6.5 17H18.5" stroke={color} strokeWidth="1.4" />
          <path d="M12 6.5V13.5M9.5 9.5H14.5" stroke={color} strokeWidth="1.4" />
        </>
      )}
      {sigil === 'chalice' && (
        <>
          <path
            d="M7 4H17V9C17 12 14.8 14 12 14C9.2 14 7 12 7 9V4Z"
            stroke={color}
            strokeWidth="1.6"
            fill={`${color}22`}
          />
          <path d="M12 14V19.5M8.5 20H15.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {sigil === 'blade' && (
        <>
          <path
            d="M12 2.5L14.5 7V15.5H9.5V7L12 2.5Z"
            stroke={color}
            strokeWidth="1.5"
            fill={`${color}22`}
          />
          <path d="M7.5 15.5H16.5M12 15.5V21M10 21H14" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {sigil === 'lantern' && (
        <>
          <path d="M9 5H15L16.5 9V16.5L14.5 19H9.5L7.5 16.5V9L9 5Z" stroke={color} strokeWidth="1.6" fill={`${color}22`} />
          <path d="M12 9.5C13.2 11.2 13.5 12.6 12 14C10.5 12.6 10.8 11.2 12 9.5Z" fill={color} />
          <path d="M10 5V3.2H14V5" stroke={color} strokeWidth="1.4" />
        </>
      )}
      {sigil === 'crown' && (
        <path
          d="M4 17.5L5.5 7.5L9.5 11.5L12 5.5L14.5 11.5L18.5 7.5L20 17.5H4Z"
          stroke={color}
          strokeWidth="1.6"
          fill={`${color}22`}
          strokeLinejoin="round"
        />
      )}
      {sigil === 'raven' && (
        <>
          <path
            d="M4 16.5C7 15.5 9 13 10.5 9.5C11.5 7.2 13.5 5.5 16.5 5.5L20 7.5L17 9.5C17 14 13.5 18 7.5 19.5L4 16.5Z"
            stroke={color}
            strokeWidth="1.6"
            fill={`${color}22`}
            strokeLinejoin="round"
          />
          <circle cx="15" cy="8.2" r="1" fill={color} />
        </>
      )}
      {sigil === 'hourglass' && (
        <>
          <path d="M6.5 3.5H17.5M6.5 20.5H17.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
          <path
            d="M8 3.5V7.5L12 12L16 7.5V3.5M8 20.5V16.5L12 12L16 16.5V20.5"
            stroke={color}
            strokeWidth="1.5"
            fill={`${color}22`}
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

export function WaxSealStamp({ label, tone = 'crimson' }: { label: string; tone?: 'crimson' | 'gold' | 'azure' }) {
  const fill =
    tone === 'gold' ? '#8C6723' : tone === 'azure' ? '#1E4C7A' : '#8A1620';
  const rim =
    tone === 'gold' ? '#E6C67A' : tone === 'azure' ? '#67B8F7' : '#D9434F';

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold tracking-wider uppercase whitespace-nowrap">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <path
          d="M10 1.5C12.2 1.2 14.3 2.4 15.9 4C17.5 5.6 18.8 7.7 18.5 10C18.8 12.2 17.5 14.3 15.9 15.9C14.3 17.5 12.2 18.8 10 18.5C7.7 18.8 5.6 17.5 4 15.9C2.4 14.3 1.2 12.2 1.5 10C1.2 7.7 2.4 5.6 4 4C5.6 2.4 7.7 1.2 10 1.5Z"
          fill={fill}
          stroke={rim}
          strokeWidth="1.1"
        />
        <circle cx="10" cy="10" r="5" stroke={rim} strokeWidth="0.9" strokeDasharray="2 1.5" />
      </svg>
      <span>{label}</span>
    </span>
  );
}

/**
 * 1:1 Castlevania: Order of Ecclesia top-left HUD Vitality / Mana ornate filigree bar
 */
export function EcclesiaVitalityGauge({
  stats,
  telegramConnected,
}: {
  stats: HudStats;
  telegramConnected: boolean;
}) {
  const hpPct = Math.max(4, Math.min(100, Math.round((stats.hpCurrent / stats.hpMax) * 100)));
  const mpPct = Math.max(4, Math.min(100, Math.round((stats.mpCurrent / stats.mpMax) * 100)));
  const xpPct = Math.max(
    2,
    Math.min(100, Math.round((stats.xpIntoLevel / Math.max(1, stats.xpSpanForLevel)) * 100))
  );

  return (
    <section
      aria-label="Indicadores de estado del cazador"
      className="relative ecclesia-hud-slate border border-[#6E5321]/80 px-4 py-3.5"
    >
      <GothicCornerFiligree position="tl" tone="gold" />
      <GothicCornerFiligree position="tr" tone="gold" />
      <GothicCornerFiligree position="bl" tone="gold" />
      <GothicCornerFiligree position="br" tone="gold" />

      <div className="flex flex-col lg:flex-row lg:items-center gap-4 lg:gap-7">
        {/* Order of Ecclesia HP / MP ornate golden bars */}
        <div className="flex-1 min-w-0 space-y-2">
          {/* HP Bar */}
          <div className="flex items-center gap-3">
            <div className="w-[78px] shrink-0 flex items-center justify-between font-mono tabular-nums text-sm">
              <span className="text-[#E6C67A] text-xs font-semibold tracking-wider">HP</span>
              <span className="text-[#F5EAD6] font-bold">{stats.hpCurrent}</span>
            </div>
            <div className="relative flex-1 h-3.5 bg-[#090C14] border border-[#C8A253]/80 p-[2px]">
              <div
                className="h-full transition-transform duration-300 origin-left"
                style={{
                  transform: `scaleX(${hpPct / 100})`,
                  background:
                    stats.overdueCount > 0
                      ? 'linear-gradient(90deg, #5C0D14 0%, #B81D29 65%, #E65560 100%)'
                      : 'linear-gradient(90deg, #6E131B 0%, #C82333 65%, #E56A72 100%)',
                }}
              />
            </div>
            <span className="w-12 text-right font-mono tabular-nums text-xs text-[#A99F8C]">
              /{stats.hpMax}
            </span>
          </div>

          {/* MP / Soul Bar (Telegram & Focus) */}
          <div className="flex items-center gap-3">
            <div className="w-[78px] shrink-0 flex items-center justify-between font-mono tabular-nums text-sm">
              <span className="inline-flex items-center gap-1 text-[#67B8F7] text-xs font-semibold tracking-wider">
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                  <path
                    d="M8 14.2S2 10.2 2 5.8C2 3.6 3.7 2 5.6 2C6.8 2 7.6 2.6 8 3.4C8.4 2.6 9.2 2 10.4 2C12.3 2 14 3.6 14 5.8C14 10.2 8 14.2 8 14.2Z"
                    fill="#C82333"
                    stroke="#F5EAD6"
                    strokeWidth="1"
                  />
                </svg>
                MP
              </span>
              <span className="text-[#D8ECFF] font-bold">{stats.mpCurrent}</span>
            </div>
            <div className="relative flex-1 h-3 bg-[#090C14] border border-[#6E5321] p-[2px]">
              <div
                className="h-full transition-transform duration-300 origin-left"
                style={{
                  transform: `scaleX(${mpPct / 100})`,
                  background: telegramConnected
                    ? 'linear-gradient(90deg, #173D6B 0%, #3B82C4 65%, #7CC8FF 100%)'
                    : 'linear-gradient(90deg, #1F4E3C 0%, #3D8F63 70%, #7CD69E 100%)',
                }}
              />
            </div>
            <span className="w-12 text-right font-mono tabular-nums text-xs text-[#A99F8C]">
              /{stats.mpMax}
            </span>
          </div>
        </div>

        {/* RPG Readout cluster (LV / EXP / STATUS / COMPLETADO) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2 pt-2 lg:pt-0 lg:pl-6 border-t lg:border-t-0 lg:border-l border-[#C8A253]/25 font-mono tabular-nums shrink-0">
          <div>
            <div className="text-[11px] text-[#A99F8C] tracking-wider">NIVEL</div>
            <div className="text-base font-bold text-[#E6C67A]">LV.{String(stats.level).padStart(2, '0')}</div>
            <div className="mt-1 h-1 w-16 bg-[#090C14] overflow-hidden">
              <div
                className="h-full bg-[#C8A253] origin-left transition-transform duration-300"
                style={{ transform: `scaleX(${xpPct / 100})` }}
              />
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#A99F8C] tracking-wider">EXP</div>
            <div className="text-base font-bold text-[#EDE3CE]">{stats.xp}</div>
            <div className="text-[11px] text-[#8E8677]">Sig. {stats.nextLevelXp}</div>
          </div>

          <div>
            <div className="text-[11px] text-[#A99F8C] tracking-wider">ESTADO</div>
            <div
              className={`text-sm font-bold tracking-wide ${
                stats.statusLabel === 'ASEDIO'
                  ? 'text-[#F05A66]'
                  : stats.statusLabel === 'ALERTA'
                    ? 'text-[#E6C67A]'
                    : stats.statusLabel === 'VICTORIA'
                      ? 'text-[#7CC8FF]'
                      : 'text-[#9AE6B4]'
              }`}
            >
              {stats.statusLabel}
            </div>
            <div className="text-[11px] text-[#8E8677]">
              {stats.overdueCount > 0 ? `${stats.overdueCount} vencida${stats.overdueCount > 1 ? 's' : ''}` : 'Sin retrasos'}
            </div>
          </div>

          <div>
            <div className="text-[11px] text-[#A99F8C] tracking-wider">PROGRESO</div>
            <div className="text-base font-bold text-[#EDE3CE]">{stats.completionRate}%</div>
            <div className="text-[11px] text-[#8E8677]">
              {stats.completedCount}/{stats.totalTasks} tareas
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
