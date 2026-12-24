import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRef } from 'react';
import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import RestTimer, { RestTimerHandle, BOTTOM_OFFSET, FLIGHT_MS, FOLD_MS } from './RestTimer';

const beepSpies = vi.hoisted(() => ({ scheduled: [] as { stop: () => void }[][], cancel: vi.fn() }));
vi.mock('@/lib/beep', () => ({
  getSharedAudioContext: () => ({ state: 'running', currentTime: 0 }),
  scheduleBeep: () => { const osc = [{ stop: vi.fn() }]; beepSpies.scheduled.push(osc); return osc; },
  cancelBeep: beepSpies.cancel,
  holdAudioAwake: () => () => {},
  releaseSoon: () => {},
}));

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Ouvrir le minuteur de repos' }));
const close = () => fireEvent.click(screen.getByRole('button', { name: 'Fermer le minuteur' }));
const panel = () => screen.getByText('Minuteur de repos').closest('.glass-card') as HTMLElement;

describe('RestTimer — le panneau grandit depuis la bulle et s\'y replie', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('grandit depuis le coin bas droit par défaut', () => {
    render(<RestTimer />);
    open();
    expect(panel()).toHaveClass('animate-timer-grow');
    expect(panel().style.transformOrigin).toBe('bottom right');
  });

  it.each([
    ['top-left', 'top left'],
    ['top-right', 'top right'],
    ['bottom-left', 'bottom left'],
  ])('grandit depuis le coin où se trouve la bulle (%s)', (corner, origin) => {
    localStorage.setItem('fitness-tracker-timer-corner', corner);
    render(<RestTimer />);
    open();
    expect(panel().style.transformOrigin).toBe(origin);
  });

  it('se replie avant de redevenir une bulle', () => {
    render(<RestTimer />);
    open();
    close();
    expect(panel()).toHaveClass('animate-timer-fold');

    act(() => { vi.advanceTimersByTime(FOLD_MS); });
    expect(screen.queryByText('Minuteur de repos')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ouvrir le minuteur de repos' })).toBeInTheDocument();
  });

  it('se rouvre et grandit à nouveau après un repli', () => {
    render(<RestTimer />);
    open();
    close();
    act(() => { vi.advanceTimersByTime(FOLD_MS); });
    open();
    expect(panel()).toHaveClass('animate-timer-grow');
  });
});

describe('RestTimer — bulle déplacée ou lancée au doigt', () => {
  // Écran de jsdom : 1024 × 768. La bulle part du coin bas droit.
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn(); // absent de jsdom
  });

  const bubble = () => screen.getByRole('button', { name: 'Ouvrir le minuteur de repos' });
  type Point = [x: number, y: number, t: number];

  function pointer(type: 'pointerdown' | 'pointermove' | 'pointerup', [x, y, t]: Point) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'timeStamp', { value: t });
    fireEvent(bubble(), event);
  }

  /** Va de `from` à `to` en `ms`, puis attend `hold` ms avant de lâcher. */
  function drag(from: [number, number], to: [number, number], ms: number, hold = 5) {
    pointer('pointerdown', [...from, 1000]);
    for (let i = 1; i <= 5; i++) {
      pointer('pointermove', [from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5, 1000 + (ms * i) / 5]);
    }
    pointer('pointerup', [...to, 1000 + ms + hold]);
  }

  const savedCorner = () => localStorage.getItem('fitness-tracker-timer-corner');

  it('file vers le coin visé quand on la lance, même lâchée loin de lui', () => {
    render(<RestTimer />);
    drag([960, 640], [760, 640], 100); // lâchée encore dans la moitié droite
    expect(savedCorner()).toBe('bottom-left');
  });

  it('porte l\'élan dans les deux directions', () => {
    render(<RestTimer />);
    drag([960, 640], [800, 520], 100);
    expect(savedCorner()).toBe('top-left');
  });

  it('se range au coin le plus proche quand on la pose sans élan', () => {
    render(<RestTimer />);
    drag([960, 640], [760, 640], 100, 400); // doigt immobile avant de lâcher
    expect(savedCorner()).toBe('bottom-right');
  });

  it('suit le doigt pendant le déplacement', () => {
    render(<RestTimer />);
    pointer('pointerdown', [960, 640, 1000]);
    pointer('pointermove', [900, 600, 1050]);
    expect(bubble().parentElement!.style.transform).toBe('translate(-60px, -40px)');
  });

  it('glisse jusqu\'à son coin au lieu de sauter', () => {
    const animate = vi.fn();
    Element.prototype.animate = animate; // absent de jsdom
    render(<RestTimer />);
    drag([960, 640], [760, 640], 100);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][1].duration).toBe(FLIGHT_MS);
    delete (Element.prototype as { animate?: unknown }).animate;
  });

  it.each([
    [true, /^linear\(/],
    [false, /^cubic-bezier\(/],
  ])('rebondit à l\'arrivée si le navigateur le permet (%s)', (supported, easing) => {
    vi.stubGlobal('CSS', { supports: () => supported });
    const animate = vi.fn();
    Element.prototype.animate = animate;
    render(<RestTimer />);
    drag([960, 640], [760, 640], 100);
    expect(animate.mock.calls[0][1].easing).toMatch(easing);
    delete (Element.prototype as { animate?: unknown }).animate;
    vi.unstubAllGlobals();
  });

  it('un simple appui ouvre toujours le panneau', () => {
    render(<RestTimer />);
    pointer('pointerdown', [960, 640, 1000]);
    pointer('pointerup', [962, 641, 1080]);
    fireEvent.click(bubble());
    expect(screen.getByText('Minuteur de repos')).toBeInTheDocument();
  });
});

describe('RestTimer — panneau ouvert déplaçable au doigt', () => {
  // Écran de jsdom : 1024 × 768. Le panneau part du coin bas droit.
  beforeEach(() => {
    localStorage.clear();
    Element.prototype.setPointerCapture = vi.fn(); // absent de jsdom
  });

  const title = () => screen.getByText('Minuteur de repos');
  const wrapper = () => title().closest('[data-timer-panel]') as HTMLElement;
  function pointer(target: Element, type: string, x: number, y: number, t: number) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'timeStamp', { value: t });
    fireEvent(target, event);
  }
  function drag(target: Element, from: [number, number], to: [number, number]) {
    pointer(target, 'pointerdown', ...from, 1000);
    for (let i = 1; i <= 5; i++) {
      pointer(target, 'pointermove', from[0] + ((to[0] - from[0]) * i) / 5, from[1] + ((to[1] - from[1]) * i) / 5, 1000 + 20 * i);
    }
    pointer(target, 'pointerup', ...to, 1105);
  }
  const savedCorner = () => localStorage.getItem('fitness-tracker-timer-corner');

  it('suit le doigt puis se range dans le coin visé, sans se refermer', () => {
    render(<RestTimer />);
    open();
    pointer(title(), 'pointerdown', 800, 600, 1000);
    pointer(title(), 'pointermove', 700, 560, 1050);
    expect(wrapper().style.transform).toBe('translate(-100px, -40px)');
    pointer(title(), 'pointerup', 700, 560, 1060);
    drag(title(), [800, 600], [200, 100]);
    expect(savedCorner()).toBe('top-left');
    expect(title()).toBeInTheDocument();
  });

  it('place gardée dans les données : reprise à l’ouverture, suivie si elle change, et enregistrée au déplacement', () => {
    const onCornerChange = vi.fn();
    const view = render(<RestTimer savedCorner="top-left" onCornerChange={onCornerChange} />);
    open();
    expect(wrapper().style.left).toBe('16px');
    expect(wrapper().style.right).toBe('');
    view.rerender(<RestTimer savedCorner="bottom-right" onCornerChange={onCornerChange} />);
    expect(wrapper().style.right).toBe('16px');
    drag(title(), [800, 600], [200, 100]);
    expect(onCornerChange).toHaveBeenCalledWith('top-left');
  });

  it('ne se déplace pas quand le geste part d’un bouton', () => {
    render(<RestTimer />);
    open();
    drag(screen.getByRole('button', { name: /démarrer/i }), [800, 600], [200, 100]);
    expect(savedCorner()).toBeNull();
    expect(wrapper().style.transform).toBe('');
  });

  it('en bas, se tient au-dessus de la barre d’onglets quelle que soit la zone de sécurité', () => {
    // jsdom ne calcule pas env() : on verrouille la formule. 80px = barre (64px + filet) + marge.
    expect(BOTTOM_OFFSET).toBe('max(96px, calc(env(safe-area-inset-bottom, 0px) + 80px))');
  });
});

describe('RestTimer — pas d’option « sonner en silencieux »', () => {
  it('ne propose plus de case : le chrono ne touche jamais à la musique', () => {
    render(<RestTimer />);
    open();
    expect(screen.queryByRole('checkbox', { name: 'Sonner en mode silencieux' })).toBeNull();
  });
});

describe('RestTimer — le bip de fin n\u2019est pas coupé à la fin du repos', () => {
  beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); beepSpies.scheduled.length = 0; beepSpies.cancel.mockClear(); });
  afterEach(() => vi.useRealTimers());

  it('laisse le bip programmé sonner jusqu’au bout quand le repos se termine normalement', () => {
    const ref = createRef<RestTimerHandle>();
    render(<RestTimer ref={ref} />);
    act(() => { ref.current!.startWithDuration(3); });
    expect(beepSpies.scheduled).toHaveLength(1);
    beepSpies.cancel.mockClear();
    act(() => { vi.advanceTimersByTime(4000); });
    expect(beepSpies.cancel).not.toHaveBeenCalled();
    expect(beepSpies.scheduled).toHaveLength(1); // pas de bip en double
  });

  it('annule bien le bip programmé quand on remet le minuteur à zéro en cours de route', () => {
    const ref = createRef<RestTimerHandle>();
    render(<RestTimer ref={ref} />);
    act(() => { ref.current!.startWithDuration(30); });
    beepSpies.cancel.mockClear();
    act(() => { ref.current!.startWithDuration(10); });
    expect(beepSpies.cancel).toHaveBeenCalled();
  });
});
