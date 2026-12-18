import type { CSSProperties } from 'react';
import {
  Banana, Pizza, Sandwich, Drumstick, Donut, Croissant, IceCreamCone, Ghost, Laugh, PartyPopper, Snail, Bone, Bomb, Siren, Popcorn,
  Activity, Apple, Award, BatteryCharging, Bed, Beef, BicepsFlexed, Bird, Bot, Brain, Bug, Castle, Cat, Compass, Crown, Dog, Dumbbell, Egg, Feather, Fish, Flag, Flame, Footprints, Gauge, Gem, Headphones, HeartPulse, Hourglass, LockOpen, Medal, NotebookPen, PawPrint, PersonStanding, Bike, Rocket, Shield, Skull, Sprout, Squirrel, TrendingUp, Trophy, Turtle, Weight, Zap,
  createLucideIcon,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { CUSTOM_ICON_SHAPES } from '@/lib/profileIconShapes';
import { DEFAULT_PROFILE_COLOR, getProfileIcon, isProfileColor, profileInitial, TONE_HSL } from '@/lib/profileIcons';

const ICONS: Record<string, LucideIcon> = {
  'dumbbell': Dumbbell,
  'biceps-flexed': BicepsFlexed,
  'weight': Weight,
  'banana': Banana,
  'pizza': Pizza,
  'sandwich': Sandwich,
  'drumstick': Drumstick,
  'donut': Donut,
  'croissant': Croissant,
  'ice-cream-cone': IceCreamCone,
  'ghost': Ghost,
  'laugh': Laugh,
  'party-popper': PartyPopper,
  'snail': Snail,
  'bone': Bone,
  'bomb': Bomb,
  'siren': Siren,
  'popcorn': Popcorn,
  'person-standing': PersonStanding,
  'bike': Bike,
  'trophy': Trophy,
  'medal': Medal,
  'award': Award,
  'crown': Crown,
  'heart-pulse': HeartPulse,
  'activity': Activity,
  'gauge': Gauge,
  'notebook-pen': NotebookPen,
  'headphones': Headphones,
  'bed': Bed,
  'battery-charging': BatteryCharging,
  'brain': Brain,
  'egg': Egg,
  'beef': Beef,
  'apple': Apple,
  'flame': Flame,
  'zap': Zap,
  'trending-up': TrendingUp,
  'turtle': Turtle,
  'bird': Bird,
  'cat': Cat,
  'dog': Dog,
  'fish': Fish,
  'squirrel': Squirrel,
  'bug': Bug,
  'paw-print': PawPrint,
  'compass': Compass,
  'hourglass': Hourglass,
  'footprints': Footprints,
  'flag': Flag,
  'shield': Shield,
  'lock-open': LockOpen,
  'skull': Skull,
  'bot': Bot,
  'castle': Castle,
  'gem': Gem,
  'rocket': Rocket,
  'feather': Feather,
  'sprout': Sprout,
  // Dessins faits à la main (src/lib/profileIconShapes.ts)
  ...Object.fromEntries(
    Object.entries(CUSTOM_ICON_SHAPES).map(([id, node]) => [id, createLucideIcon(id, node.map(([tag, attrs], i) => [tag, { ...attrs, key: String(i) }]) as never)]),
  ),
};

interface ProfileAvatarProps {
  /** Id d'une icône de la banque ; absent ou inconnu = on montre l'initiale. */
  icon?: string | null;
  name?: string | null;
  /** Couleur de l'initiale (id de PROFILE_COLORS) ; sans effet quand une icône est affichée. */
  color?: string | null;
  size?: number;
  className?: string;
}

const ProfileAvatar = ({ icon, name, color, size = 56, className = '' }: ProfileAvatarProps) => {
  const def = getProfileIcon(icon);
  const Glyph = def ? ICONS[def.id] : undefined;
  const base: CSSProperties = { width: size, height: size };

  // Même style que les icônes : fond sombre, lueur intérieure, lettre de la couleur choisie.
  const glow = (c: string): CSSProperties => ({
    ...base,
    background: 'hsl(240 18% 6%)',
    border: '1px solid hsl(0 0% 100% / 0.16)',
    boxShadow: `inset 0 0 ${Math.round(size * 0.32)}px hsl(${c} / 0.28)`,
    color: `hsl(${c})`,
  });

  if (!def || !Glyph) {
    const hasName = !!name?.trim();
    const tone = isProfileColor(color) ? color : DEFAULT_PROFILE_COLOR;
    return (
      <span
        data-testid="profile-avatar" data-kind="initial" data-color={tone} aria-hidden="true"
        className={`inline-flex items-center justify-center rounded-full font-bold shrink-0 ${className}`}
        style={{ ...glow(TONE_HSL[tone]), fontSize: size * 0.42 }}
      >
        {hasName ? profileInitial(name) : <UserRound size={size * 0.5} strokeWidth={2.2} aria-hidden="true" />}
      </span>
    );
  }

  const c = TONE_HSL[def.tone];
  const style = glow(c);

  return (
    <span
      data-testid="profile-avatar" data-kind="icon" role="img" aria-label={def.label}
      className={`inline-flex items-center justify-center rounded-full shrink-0 ${className}`}
      style={style}
    >
      <Glyph size={size * 0.5} strokeWidth={2.2} aria-hidden="true" />
    </span>
  );
};

export default ProfileAvatar;
