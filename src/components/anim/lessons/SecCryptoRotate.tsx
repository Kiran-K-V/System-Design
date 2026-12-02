import AnimFrame from '../AnimFrame';
import { HandText, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type KeyV = 1 | 2;
interface Rec {
  id: number;
  v: KeyV;
  tone?: 'accent' | 'bad' | 'ok';
  note?: string;
  noteOn?: 'data' | 'key';
}
interface Step {
  caption: string;
  kek2: boolean;
  recs: Rec[];
  head: string;
}

const steps: Step[] = [
  {
    caption: 'Start. Three records are each encrypted with their own data key. Each data key is wrapped by version 1 of the master key (KEK). The big data boxes are the heavy part. The small key boxes are the light part.',
    kek2: false,
    recs: [{ id: 1, v: 1 }, { id: 2, v: 1 }, { id: 3, v: 1 }],
    head: 'Before rotation',
  },
  {
    caption: 'Rotate: the key service creates version 2 of the master key. It keeps version 1, so old wrapped keys still open. A new record 4 is wrapped with version 2. Nothing else changes, and nothing breaks.',
    kek2: true,
    recs: [{ id: 1, v: 1 }, { id: 2, v: 1 }, { id: 3, v: 1 }, { id: 4, v: 2, tone: 'accent' }],
    head: 'Rotate the master key',
  },
  {
    caption: 'A background job re-wraps record 1. It asks the service to unwrap the small data key with version 1 and wrap it again with version 2. The big data box is not read and not rewritten.',
    kek2: true,
    recs: [{ id: 1, v: 2, tone: 'accent', note: 'data untouched', noteOn: 'data' }, { id: 2, v: 1 }, { id: 3, v: 1 }, { id: 4, v: 2 }],
    head: 'Re-wrap, do not re-encrypt',
  },
  {
    caption: 'The job finishes. Every wrapped key uses version 2. Only now could version 1 retire. A managed key service often keeps old versions anyway, and picks the right one itself when it unwraps.',
    kek2: true,
    recs: [{ id: 1, v: 2 }, { id: 2, v: 2 }, { id: 3, v: 2 }, { id: 4, v: 2, tone: 'ok' }],
    head: 'All keys on version 2',
  },
  {
    caption: 'A different problem: the data key of record 2 leaked. Re-wrapping does nothing, because the thief holds the plain data key, and that key still opens the data. The fix is a new data key and a re-encrypted record 2.',
    kek2: true,
    recs: [{ id: 1, v: 2 }, { id: 2, v: 2, tone: 'bad', note: 'DEK leaked', noteOn: 'key' }, { id: 3, v: 2 }, { id: 4, v: 2 }],
    head: 'Rotation does not fix a leaked data key',
  },
];

const ROW = 66;
const TOP = 78;

export default function SecCryptoRotate() {
  return (
    <AnimFrame title="Rotate the master key without touching the data" steps={steps} interval={3800}>
      {(_i, s) => {
        return (
          <SketchSvg width={720} height={350} label="Key rotation. A new master key version wraps new keys, a background job re-wraps old data keys, and the big encrypted data never changes.">
            <HandText x={24} y={24} anchor="start" size={TEXT_SIZES.heading} color="var(--muted)">
              {s.head}
            </HandText>

            <HandText x={90} y={TOP - 8} size={TEXT_SIZES.note} color="var(--muted)">Master key</HandText>
            <SketchBox cx={90} cy={TOP + 28} w={120} h={44} r={8} seed={seedOf('rotK1')} stroke={s.kek2 ? 'var(--muted)' : 'var(--accent)'} strokeWidth={s.kek2 ? 1.4 : 2.2} />
            <HandText x={90} y={TOP + 28} size={TEXT_SIZES.label} color={s.kek2 ? 'var(--muted)' : 'var(--fg)'}>Version 1</HandText>
            {s.kek2 && (
              <>
                <SketchBox cx={90} cy={TOP + 28 + ROW} w={120} h={44} r={8} seed={seedOf('rotK2')} stroke="var(--accent)" strokeWidth={2.2} fill="var(--accent-soft)" />
                <HandText x={90} y={TOP + 28 + ROW} size={TEXT_SIZES.label}>Version 2</HandText>
              </>
            )}

            <HandText x={330} y={TOP - 8} size={TEXT_SIZES.note} color="var(--muted)">Encrypted data (big)</HandText>
            <HandText x={580} y={TOP - 8} size={TEXT_SIZES.note} color="var(--muted)">Its data key, wrapped (small)</HandText>

            {s.recs.map((r, k) => {
              const cy = TOP + 28 + k * ROW;
              const stroke = r.tone === 'bad' ? 'var(--bad)' : r.tone === 'accent' ? 'var(--accent)' : r.tone === 'ok' ? 'var(--ok)' : 'var(--fg)';
              const keyStroke = r.tone === 'bad' ? 'var(--bad)' : r.v === 2 ? 'var(--accent)' : 'var(--muted)';
              return (
                <g key={r.id}>
                  <SketchBox cx={330} cy={cy} w={220} h={44} r={8} seed={seedOf(`rotD${r.id}`)} stroke={r.tone === 'bad' ? 'var(--bad)' : 'var(--fg)'} fill={r.tone === 'bad' ? 'var(--bad)' : undefined} />
                  <HandText x={330} y={cy} size={TEXT_SIZES.label}>{`Record ${r.id}`}</HandText>
                  <SketchBox cx={580} cy={cy} w={150} h={44} r={8} seed={seedOf(`rotW${r.id}v${r.v}`)} stroke={keyStroke} strokeWidth={r.tone === 'accent' || r.tone === 'bad' ? 2.2 : 1.4} fill={r.tone === 'bad' ? 'var(--bad)' : r.v === 2 ? 'var(--accent-soft)' : undefined} />
                  <HandText x={580} y={cy} size={TEXT_SIZES.label} color={r.v === 2 || r.tone === 'bad' ? 'var(--fg)' : 'var(--muted)'}>{`Wrapped by v${r.v}`}</HandText>
                  {r.note && (
                    <HandText x={r.noteOn === 'data' ? 330 : 580} y={cy + 33} size={TEXT_SIZES.note} color={stroke}>
                      {r.note}
                    </HandText>
                  )}
                </g>
              );
            })}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
