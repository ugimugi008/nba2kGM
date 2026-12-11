import { useEffect, useState } from 'react';
import { TEAM_COLORS } from '../data/players';
import {
  getClassicHeadshotFocus,
  getClassicHeadshotUrl,
  headshotFocusStyle,
  resolvePlayerHeadshotUrl,
} from '../data/classicHeadshots';
import { PlayerCard } from '../types/game';
import { useNbaCdnAvailable } from '../utils/headshotStatus';

interface PlayerAvatarProps {
  player: PlayerCard;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-9 h-9 text-xs',
  sm: 'w-11 h-11 text-xs',
  md: 'w-14 h-14 text-sm',
  lg: 'w-20 h-20 text-base',
};

export function PlayerAvatar({ player, size = 'md' }: PlayerAvatarProps) {
  const cdnAvailable = useNbaCdnAvailable();
  const primaryUrl = resolvePlayerHeadshotUrl(player, cdnAvailable);
  const classicUrl = getClassicHeadshotUrl(player.name);
  const [activeUrl, setActiveUrl] = useState<string | null>(primaryUrl);
  const [imgFailed, setImgFailed] = useState(false);
  const focus = activeUrl && activeUrl === classicUrl ? getClassicHeadshotFocus(player.name) : null;
  const palette = TEAM_COLORS[player.teamAbbr] ?? { bg: '#1E293B', accent: '#F97316' };

  useEffect(() => {
    setActiveUrl(primaryUrl);
    setImgFailed(false);
  }, [primaryUrl]);

  const initials = player.name
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleImgError = () => {
    if (activeUrl !== classicUrl && classicUrl) {
      setActiveUrl(classicUrl);
      return;
    }
    setImgFailed(true);
  };

  return (
    <div
      className={`relative shrink-0 rounded-lg overflow-hidden border border-white/15 flex items-end justify-center select-none ${SIZE_CLASSES[size]}`}
      style={{
        background: `linear-gradient(160deg, ${palette.bg} 0%, #0F172A 100%)`,
      }}
    >
      {activeUrl && !imgFailed ? (
        <img
          src={activeUrl}
          alt={player.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className={focus ? 'object-cover' : 'w-full h-full object-cover object-top'}
          style={focus ? headshotFocusStyle(focus) : undefined}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center relative">
          <span
            className="font-display font-bold tracking-tight text-white leading-none"
            style={{ textShadow: '0 1px 2px rgba(0,0,0,0.6)' }}
          >
            {initials}
          </span>
          <span
            className="font-mono text-[9px] font-bold leading-none mt-0.5 opacity-90"
            style={{ color: palette.accent }}
          >
            #{player.jersey || '0'}
          </span>
        </div>
      )}
      <span
        className="absolute bottom-0 inset-x-0 h-[2px]"
        style={{ backgroundColor: palette.accent }}
        aria-hidden="true"
      />
    </div>
  );
}
