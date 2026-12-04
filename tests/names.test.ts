import { describe, expect, it } from 'vitest';
import { addSession, emptyMemory } from '../src/core/memory';
import { NAMES, SEEN_LIMIT, makePeople, nameMatches, nextFaceCount } from '../src/core/names';
import { seededRng } from '../src/core/rng';

const faces = Array.from({ length: 20 }, (_, i) => `f${i}.webp`);

describe('kenalan', () => {
  it('daftar nama unik', () => {
    expect(new Set(NAMES.map((n) => n.toLowerCase())).size).toBe(NAMES.length);
    expect(NAMES.length).toBeGreaterThan(60);
  });

  it('wajah dan nama dalam satu sesi tidak kembar', () => {
    const rng = seededRng(1);
    for (let i = 0; i < 200; i++) {
      const people = makePeople(faces, [], 12, rng);
      expect(new Set(people.map((p) => p.face)).size).toBe(12);
      expect(new Set(people.map((p) => p.name)).size).toBe(12);
    }
  });

  it('menghindari wajah yang baru dipakai selagi cukup', () => {
    const rng = seededRng(2);
    const seen = faces.slice(0, 15);
    expect(makePeople(faces, seen, 5, rng).every((p) => !seen.includes(p.face))).toBe(true);
    expect(makePeople(faces, faces, 4, rng)).toHaveLength(4);
  });

  it('nama dinilai tanpa peduli huruf besar dan spasi', () => {
    expect(nameMatches('  dewi ', 'Dewi')).toBe(true);
    expect(nameMatches('Dewa', 'Dewi')).toBe(false);
    expect(nameMatches('', 'Dewi')).toBe(false);
  });

  it('banyak orang menyesuaikan dan wajah terpakai dicatat terbatas', () => {
    expect([nextFaceCount(5, 5), nextFaceCount(5, 4), nextFaceCount(5, 3), nextFaceCount(5, 2)]).toEqual([6, 6, 5, 4]);
    expect([nextFaceCount(10, 8)]).toEqual([10]);
    expect([nextFaceCount(3, 0), nextFaceCount(12, 12)]).toEqual([3, 12]);
    const many = Array.from({ length: SEEN_LIMIT + 5 }, (_, i) => `x${i}`);
    const memory = addSession(emptyMemory(), { t: 1, kind: 'names', level: 4, score: 4 }, many);
    expect(memory.names).toBe(5);
    expect(memory.seen).toHaveLength(SEEN_LIMIT);
    expect(memory.seen[0]).toBe('x5');
  });
});
