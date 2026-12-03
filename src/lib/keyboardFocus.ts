/** Vrai si cet élément ouvre le clavier à l'écran (champ de texte ou zone de texte). */
export const opensKeyboard = (target: EventTarget | null): boolean => {
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'range', 'button', 'submit', 'color', 'file'].includes(target.type);
  }
  return false;
};
