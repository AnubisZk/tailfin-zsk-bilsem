import type { AircraftId } from '@/contracts';
import { FLEET } from '@/config/fleet.catalog';
import {
  CLUB_MARKS,
  type AircraftFinish,
  type Insignia,
  type Marking,
} from '@/config/liveries.catalog';
import { isRecord } from '@/platform/records';

export const MARK_LIMITS = { airline: 24, github: 39, x: 15 } as const;
export const MARKS = ['airline', 'github', 'x'] as const;
export type Mark = keyof Insignia;

export function factoryFinish(id: AircraftId): AircraftFinish {
  return { livery: FLEET[id].liveries[0], ...CLUB_MARKS };
}

export function cleanMark(field: Mark, text: string): string {
  const value = text.normalize('NFC').trim();
  return field === 'airline' ? value.replace(/\s+/gu, ' ') : value.replace(/^@/, '');
}

export function markLength(field: Mark, value: string) {
  return Array.from(cleanMark(field, value)).length;
}

export function validMark(field: Mark, value: string): boolean {
  const text = cleanMark(field, value);
  if (!text || markLength(field, value) > MARK_LIMITS[field]) return false;
  switch (field) {
    case 'airline':
      return /[\p{L}\p{N}]/u.test(text) && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(text);
    case 'github':
      return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(text);
    case 'x':
      return /^[a-z0-9_]+$/i.test(text);
  }
}

function parseMark(field: Mark, raw: unknown): Marking {
  if (!isRecord(raw) || typeof raw['visible'] !== 'boolean' || typeof raw['text'] !== 'string')
    return CLUB_MARKS[field];
  const text = raw['text'];
  // Never turn an invalid handle into somebody else's visible account.
  if (!validMark(field, text)) return { visible: false, text: '' };
  return { visible: raw['visible'], text: cleanMark(field, text) };
}

export function readFinish(id: AircraftId, raw: unknown): AircraftFinish {
  if (!isRecord(raw)) return factoryFinish(id);
  const available = FLEET[id].liveries;
  return {
    livery: available.find((key) => key === raw['livery']) ?? available[0],
    airline: parseMark('airline', raw['airline']),
    github: parseMark('github', raw['github']),
    x: parseMark('x', raw['x']),
  };
}

export function sameFinish(a: AircraftFinish, b: AircraftFinish): boolean {
  return (
    a.livery === b.livery &&
    MARKS.every((field) => a[field].visible === b[field].visible && a[field].text === b[field].text)
  );
}

export function tailLetters(name: string): string {
  const words = name.toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const first = words[0] ?? '';
  const last = words.at(-1) ?? '';
  if (words.length < 2) return Array.from(first).slice(0, 2).join('');
  return (Array.from(first)[0] ?? '') + (Array.from(last)[0] ?? '');
}
