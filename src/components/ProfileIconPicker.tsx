import ProfileAvatar from './ProfileAvatar';
import { DEFAULT_PROFILE_COLOR, PROFILE_COLORS, PROFILE_GROUPS, PROFILE_ICONS, isProfileColor } from '@/lib/profileIcons';

interface ProfileIconPickerProps {
  /** Icône choisie ; null = l'initiale. */
  value: string | null;
  onChange: (icon: string | null) => void;
  name?: string | null;
  /** Couleur de l'initiale (id de PROFILE_COLORS) ; absent = blanc. */
  color?: string | null;
  onColorChange?: (color: string) => void;
  /** Grand aperçu + phrase en haut (inutile dans le pop-up, où l'image est déjà visible derrière). */
  showPreview?: boolean;
}

// Choix de l'icône de profil. Chaque pastille fait 48 px de large (zone de clic confortable d'une main).
const ProfileIconPicker = ({ value, onChange, name, color, onColorChange, showPreview = true }: ProfileIconPickerProps) => {
  const cell = (selected: boolean) =>
    `relative flex items-center justify-center min-h-[48px] min-w-[48px] rounded-full transition-transform active:scale-90 ${
      selected ? 'ring-2 ring-offset-2 ring-offset-background ring-foreground scale-105' : ''
    }`;

  return (
    <div className="space-y-5">
      {showPreview && (
        <div className="flex items-center gap-4">
          <ProfileAvatar icon={value} name={name} color={color} size={72} />
          <p className="text-sm text-muted-foreground">Choisis l'image qui te représente chez tes amis.</p>
        </div>
      )}

      <div role="radiogroup" aria-label="Icône de profil" className="space-y-5">
        <div>
          <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Ton initiale</h3>
          <div className="grid grid-cols-4 gap-2 justify-items-center">
            {PROFILE_COLORS.map(c => {
              const on = value === null && (isProfileColor(color) ? color : DEFAULT_PROFILE_COLOR) === c.id;
              return (
                <button key={c.id} type="button" role="radio" aria-checked={on} aria-label={`Initiale ${c.label}`}
                  onClick={() => { onChange(null); onColorChange?.(c.id); }} className={cell(on)}>
                  <ProfileAvatar icon={null} name={name} color={c.id} size={44} />
                </button>
              );
            })}
          </div>
        </div>
        {PROFILE_GROUPS.map(g => (
          <div key={g.id}>
            <h3 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{g.label}</h3>
            <div className="grid grid-cols-5 gap-2 justify-items-center">
              {PROFILE_ICONS.filter(i => i.group === g.id).map(i => (
                <button key={i.id} type="button" role="radio" aria-checked={value === i.id} aria-label={i.label}
                  onClick={() => onChange(i.id)} className={cell(value === i.id)}>
                  <ProfileAvatar icon={i.id} size={44} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default ProfileIconPicker;
