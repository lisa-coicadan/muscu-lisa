import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import ProfileIconPicker from '@/components/ProfileIconPicker';

interface ProfileIconPopupProps {
  value: string | null;
  color?: string | null;
  name?: string | null;
  onChange: (icon: string | null) => void;
  onColorChange: (color: string) => void;
  onClose: () => void;
}

const CLOSE_MS = 220;

// Pop-up central pour changer d'icône de profil : on fait défiler, on touche une icône (ou une initiale
// de couleur), et le pop-up se referme tout seul sur le nouveau choix. Rien à valider.
const ProfileIconPopup = ({ value, color, name, onChange, onColorChange, onClose }: ProfileIconPopupProps) => {
  const [closing, setClosing] = useState(false);
  const timer = useRef<number>();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const close = () => {
    if (timer.current) return;
    setClosing(true);
    timer.current = window.setTimeout(() => onCloseRef.current(), CLOSE_MS);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); window.clearTimeout(timer.current); };
  }, []);

  return (
    <div className={`fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-5 ${closing ? 'avatar-fade-out' : 'avatar-fade-in'}`} onClick={close}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="avatar-popup-title"
        className={`popup-card !max-w-sm flex flex-col max-h-[80dvh] !p-0 ${closing ? 'avatar-card-out' : 'avatar-card-in'}`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pl-5 pr-2 pt-2 shrink-0">
          <h2 id="avatar-popup-title" className="text-lg font-bold text-foreground">Mon icône</h2>
          <button type="button" aria-label="Fermer" onClick={close} className="touch-target min-h-[44px] min-w-[44px] flex items-center justify-center text-muted-foreground">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-5 pt-1">
          <ProfileIconPicker
            showPreview={false}
            value={value}
            name={name}
            color={color}
            onChange={icon => { onChange(icon); close(); }}
            onColorChange={c => { onColorChange(c); close(); }}
          />
        </div>
      </div>
    </div>
  );
};

export default ProfileIconPopup;
