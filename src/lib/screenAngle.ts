// De quel côté le téléphone est couché (90 ou 270), posé sur <html> pour index.css.
export function screenAngle(win: { orientation?: number; screen?: { orientation?: { angle: number } } }): number {
  const raw = win.orientation ?? win.screen?.orientation?.angle ?? 0;
  return ((raw % 360) + 360) % 360;
}

export function trackScreenAngle() {
  const apply = () => { document.documentElement.dataset.angle = String(screenAngle(window)); };
  apply();
  window.addEventListener('orientationchange', apply);
  window.addEventListener('resize', apply);
}
