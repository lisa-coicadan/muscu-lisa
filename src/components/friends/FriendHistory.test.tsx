import { it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import FriendsScreens from './FriendsScreens';
import { DEMO_PINS, useDemoSocial } from './demoFriends';

let bottom: (() => void) | undefined;
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('IntersectionObserver', class {
    constructor(cb: (e: { isIntersecting: boolean }[]) => void) { bottom = () => cb([{ isIntersecting: true }]); }
    observe() { /* rien */ } disconnect() { bottom = undefined; }
  });
});
afterEach(() => vi.unstubAllGlobals());

it('profil d’un ami : toutes ses séances arrivent en descendant, sans double ni trou si une séance s’ajoute entre-temps', async () => {
  const { model, actions } = renderHook(() => useDemoSocial()).result.current;
  const raph = model.people.find((p) => p.name === 'Raph')!;
  const base = model.posts.find((p) => p.userId === raph.id)!;
  let all = Array.from({ length: 70 }, (_, i) => ({ ...base, id: `v${String(i).padStart(3, '0')}`, date: new Date(Date.UTC(2026, 10, 20) - i * 86400000).toISOString().slice(0, 10), data: { ...base.data, title: `Séance ${i}` } }));
  const postsOf = vi.fn(async (_: string, from: number, count: number) => all.slice(from, from + count));
  render(<FriendsScreens model={{ ...model, posts: [] }} actions={{ ...actions, postsOf }} pinChoices={DEMO_PINS} pins={[]} onPins={() => {}} />);
  fireEvent.click(screen.getAllByRole('button', { name: /^Profil de Raph/ })[0]);
  await screen.findByText('Séance 29');
  expect(screen.queryByText('Séance 30')).not.toBeInTheDocument();
  all = [{ ...all[0], id: 'neuve', date: '2026-11-21', data: { ...base.data, title: 'Toute neuve' } }, ...all];
  for (let i = 0; i < 4; i++) await act(async () => { bottom?.(); });
  // Une seule lecture de la page : les 70, chacune une fois (70 lectures prenaient plus de 15 s sur un ordinateur chargé).
  expect(screen.getAllByText(/^Séance \d+$/).map((e) => e.textContent).sort()).toEqual(Array.from({ length: 70 }, (_, i) => `Séance ${i}`).sort());
});
