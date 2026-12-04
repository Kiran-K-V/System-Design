// Build-time bank of every drill block (Decide, Diagnose, Ballpark) in a written lesson, read from the MDX source.
// The home page picks its daily puzzle from this bank. The drills page lists it.
import type { SyllabusLesson } from './syllabus';
import { lessonHref, partOf, tracks } from './tracks';

const raw = import.meta.glob<string>('/src/content/lessons/**/*.mdx', { query: '?raw', import: 'default', eager: true });

export type DrillKind = 'Decide' | 'Diagnose' | 'Ballpark';

export interface Drill {
  /** Unique per block. The key in the learner's `sd-drills` record. Ballpark blocks have none. */
  id?: string;
  /** Position-based key, stable for the daily pick. */
  key: string;
  kind: DrillKind;
  title: string;
  scenario: string;
  lesson: string;
  number: string;
  track: 'backend' | 'ai';
  /** Index of the part inside the track. */
  part: number;
  /** Order of the lesson in the combined syllabus. */
  order: number;
  href: string;
}

const attr = (chunk: string, name: string) => chunk.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1];

export function loadDrillBank(flat: SyllabusLesson[]): Drill[] {
  return flat
    .filter((l) => l.written)
    .flatMap((l) => {
      const src = raw[`/src/content/lessons/${l.id}.mdx`] ?? '';
      return [...src.matchAll(/^<(Decide|Diagnose|Ballpark)\b/gm)].flatMap((m, i): Drill[] => {
        const chunk = src.slice(m.index!, m.index! + 900);
        const title = attr(chunk, 'title');
        const scenario = attr(chunk, 'scenario');
        if (!title || !scenario) return [];
        const id = attr(chunk, 'id');
        const href = lessonHref(l.id);
        return [
          {
            id,
            key: `${l.id}#${i}`,
            kind: m[1] as DrillKind,
            title,
            scenario,
            lesson: l.title,
            number: l.number,
            track: l.track,
            part: partOf(l.track, l.moduleIndex),
            order: l.index,
            href: id && m[1] !== 'Ballpark' ? `${href}#${id}` : href,
          },
        ];
      });
    });
}

export const partTitle = (track: 'backend' | 'ai', part: number) => tracks[track].parts[part]?.title ?? '';
