import { expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { SessionTile } from './FriendCards';
import type { Post } from '@/lib/social/model';

it('un record se lit à côté de la date, jamais à sa place', () => {
  const date = '2026-03-04';
  const post = { userId: 'a', id: 'x', date, likedBy: [], comments: [], data: { kind: 'm', title: 'Jambes', tonnage: 1000, record: 'Squat' } } as Post;
  const { rerender } = render(<SessionTile post={{ ...post, data: { ...post.data, record: undefined } }} onOpen={vi.fn()} />);
  const day = screen.getByRole('button').lastElementChild!.textContent!;
  expect(day).toMatch(/\d/);
  rerender(<SessionTile post={post} onOpen={vi.fn()} />);
  expect(screen.getByText(day)).not.toHaveClass('sr-only');
  expect(screen.getByText('Record')).toBeInTheDocument();
});
