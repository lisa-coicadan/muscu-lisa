import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

describe('Tes données personnelles', () => {
  it('garde des sous-titres plus petits que le titre de la page, même dans « Mon compte »', () => {
    const source = readFileSync('src/components/AccountFlow.tsx', 'utf-8');
    expect(source.match(/<h2 className="!text-base !font-semibold !tracking-normal text-foreground">/g)).toHaveLength(5);
  });
});
