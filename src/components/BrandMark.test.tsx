import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import BrandMark from './BrandMark';
import { brandMarkSvg } from '@/lib/brandMark';

describe('logo', () => {
  it('porte le nom de l\'app et dessine l\'haltère d\'un seul dégradé', () => {
    render(<BrandMark />);
    const logo = screen.getByRole('img', { name: 'Muscu Lisa' });
    const rects = logo.querySelectorAll('rect');
    expect(rects).toHaveLength(5);
    expect(new Set([...rects].map(r => r.getAttribute('fill'))).size).toBe(1);
  });

  it('donne le même dessin à l\'image partagée et aux icônes', () => {
    const svg = new DOMParser().parseFromString(brandMarkSvg(), 'image/svg+xml');
    render(<BrandMark />);
    const geometry = (root: ParentNode) => [...root.querySelectorAll('rect')].map(r => ['x', 'y', 'width', 'height'].map(a => r.getAttribute(a)).join(' '));
    expect(geometry(svg)).toEqual(geometry(screen.getByRole('img', { name: 'Muscu Lisa' })));
  });
});
