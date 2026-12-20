import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import SessionBody from './SessionBody';

describe('petit corps de la séance', () => {
  it('colore seulement les muscles travaillés', () => {
    const { container } = render(<SessionBody muscles={{ Pectoraux: 4 }} female={false} />);
    expect(screen.getByLabelText('Muscles travaillés')).toBeInTheDocument();
    expect(screen.queryByText('Muscles travaillés')).not.toBeInTheDocument();
    const worked = container.querySelectorAll('[data-muscle="Pectoraux"]');
    expect(worked.length).toBeGreaterThan(0);
    expect((worked[0] as HTMLElement).style.fill).toContain('color-mix');
    expect((container.querySelector('[data-muscle="Mollets"]') as HTMLElement).style.fill).not.toContain('color-mix');
  });
  it('rien quand il n’y a aucun muscle connu', () => {
    const { container } = render(<SessionBody muscles={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
