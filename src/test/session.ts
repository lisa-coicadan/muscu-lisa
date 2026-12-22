import { fireEvent, screen } from '@testing-library/react';

// Gestes de l'écran de séance, comme on les fait au pouce.
const tap = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

/** « Tester un 1RM » est dans le « ⋯ » de la séance. */
export const openTestDay = () => {
  tap('Options de la séance');
  tap('Jour de test — tester un 1RM');
};

/** Ouvre un exercice replié sur une ligne (celui qui était ouvert se replie). */
export const openCard = (name: string) => tap(new RegExp(`^Ouvrir ${name}(, terminé)?$`));
