import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchCylinder, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * Two payout requests meet one wallet. First the AI-written "read, check, write" code, then one conditional UPDATE.
 * Teaching model only: one wallet row, two requests that overlap in time, the default read committed behaviour.
 */

type Tone = 'idle' | 'active' | 'ok' | 'bad' | 'warn';
const COLOR: Record<Tone, string> = {
  idle: 'var(--muted)',
  active: 'var(--accent)',
  ok: 'var(--ok)',
  bad: 'var(--bad)',
  warn: 'var(--warn)',
};

interface Req {
  text: string;
  tone: Tone;
}

interface Step {
  caption: string;
  mode: 'bug' | 'fix';
  code: string;
  a: Req;
  b: Req;
  db: string;
  dbTone: Tone;
  /** Arrows drawn this step. read points from the database to the request, write points the other way. */
  arrows: { who: 'a' | 'b'; kind: 'read' | 'write' }[];
  sent: number;
  sentTone: Tone;
}

const BUG_CODE = 'bal = read()  then  if bal >= 80: write(bal - 80)';
const FIX_CODE = 'UPDATE wallet SET bal = bal - 80 WHERE bal >= 80';

const steps: Step[] = [
  {
    caption:
      'A seller has ₹100 in a payout wallet. Two requests to pay out ₹80 arrive at the same moment, for example a double tap or a retry. An assistant wrote the code. Each request, run alone, works.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\npay ₹80', tone: 'idle' },
    b: { text: 'Request B\npay ₹80', tone: 'idle' },
    db: 'Wallet\n₹100',
    dbTone: 'idle',
    arrows: [],
    sent: 0,
    sentTone: 'idle',
  },
  {
    caption: 'Request A reads the balance. It sees ₹100.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\nsaw ₹100', tone: 'active' },
    b: { text: 'Request B\npay ₹80', tone: 'idle' },
    db: 'Wallet\n₹100',
    dbTone: 'idle',
    arrows: [{ who: 'a', kind: 'read' }],
    sent: 0,
    sentTone: 'idle',
  },
  {
    caption: 'Request B reads before A has written anything. It also sees ₹100. The gap between a read and a write is where the bug lives.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\nsaw ₹100', tone: 'idle' },
    b: { text: 'Request B\nsaw ₹100', tone: 'active' },
    db: 'Wallet\n₹100',
    dbTone: 'idle',
    arrows: [{ who: 'b', kind: 'read' }],
    sent: 0,
    sentTone: 'idle',
  },
  {
    caption: 'Both requests check. 100 is at least 80, so both checks pass. Nothing in the code tells either request that the other exists.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\ncheck passed', tone: 'ok' },
    b: { text: 'Request B\ncheck passed', tone: 'ok' },
    db: 'Wallet\n₹100',
    dbTone: 'idle',
    arrows: [],
    sent: 0,
    sentTone: 'idle',
  },
  {
    caption: 'Request A writes ₹20 (100 minus 80) and sends ₹80 by UPI. So far this looks right.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\nwrote ₹20', tone: 'active' },
    b: { text: 'Request B\ncheck passed', tone: 'idle' },
    db: 'Wallet\n₹20',
    dbTone: 'ok',
    arrows: [{ who: 'a', kind: 'write' }],
    sent: 80,
    sentTone: 'ok',
  },
  {
    caption:
      'Request B still holds its old read of ₹100. It computes 100 minus 80, writes ₹20 over A\'s write, and sends another ₹80. The wallet says ₹20, but ₹160 left the account that held ₹100. Both requests returned success.',
    mode: 'bug',
    code: BUG_CODE,
    a: { text: 'Request A\nwrote ₹20', tone: 'idle' },
    b: { text: 'Request B\nwrote ₹20', tone: 'bad' },
    db: 'Wallet\n₹20',
    dbTone: 'bad',
    arrows: [{ who: 'b', kind: 'write' }],
    sent: 160,
    sentTone: 'bad',
  },
  {
    caption:
      'The fix: let the database check and subtract in one statement. The code no longer reads first, so it holds no stale number. The wallet is back at ₹100 for this replay.',
    mode: 'fix',
    code: FIX_CODE,
    a: { text: 'Request A\npay ₹80', tone: 'idle' },
    b: { text: 'Request B\npay ₹80', tone: 'idle' },
    db: 'Wallet\n₹100',
    dbTone: 'idle',
    arrows: [],
    sent: 0,
    sentTone: 'idle',
  },
  {
    caption: 'A\'s statement runs first. The condition holds (100 is at least 80), so one row changes and the wallet becomes ₹20. A sees "1 row changed" and sends ₹80.',
    mode: 'fix',
    code: FIX_CODE,
    a: { text: 'Request A\n1 row changed', tone: 'ok' },
    b: { text: 'Request B\nwaiting', tone: 'warn' },
    db: 'Wallet\n₹20',
    dbTone: 'ok',
    arrows: [{ who: 'a', kind: 'write' }],
    sent: 80,
    sentTone: 'ok',
  },
  {
    caption:
      'B\'s statement had to wait for A to finish. The database then checks the condition on the new value: 20 is not at least 80. Zero rows change. The code must read that count, refuse the payout and send nothing. Total sent: ₹80.',
    mode: 'fix',
    code: FIX_CODE,
    a: { text: 'Request A\n1 row changed', tone: 'idle' },
    b: { text: 'Request B\n0 rows: refused', tone: 'warn' },
    db: 'Wallet\n₹20',
    dbTone: 'ok',
    arrows: [{ who: 'b', kind: 'write' }],
    sent: 80,
    sentTone: 'ok',
  },
];

const A_X = 120;
const B_X = 600;
const DB_X = 360;
const Y = 150;
const BOX_W = 190;
const BOX_H = 60;
const DB_W = 130;
const DB_H = 90;

export default function Ai13FailLostUpdate() {
  return (
    <AnimFrame title="Two payouts, one wallet" steps={steps} interval={5200}>
      {(_, st) => {
        const modeColor = st.mode === 'bug' ? 'var(--bad)' : 'var(--ok)';
        return (
          <SketchSvg
            width={720}
            height={300}
            label="Two payout requests read one wallet balance. With read then write, both pass the check and ₹160 is sent from ₹100. With one conditional update, the second is refused."
          >
            <HandText x={360} y={26} size={TEXT_SIZES.heading} color={modeColor}>
              {st.mode === 'bug' ? 'AI-written: read, check, write' : 'Fix: one conditional update'}
            </HandText>
            <HandText x={360} y={58} size={TEXT_SIZES.note} mono color="var(--muted)">
              {st.code}
            </HandText>

            {(['a', 'b'] as const).map((who) => {
              const req = st[who];
              const cx = who === 'a' ? A_X : B_X;
              const color = COLOR[req.tone];
              return (
                <g key={who}>
                  <SketchBox
                    cx={cx}
                    cy={Y}
                    w={BOX_W}
                    h={BOX_H}
                    r={8}
                    seed={seedOf(`lu-${who}`)}
                    stroke={color}
                    fill={req.tone === 'idle' ? undefined : color}
                    strokeWidth={req.tone === 'active' ? 2.2 : 1.4}
                  />
                  <HandText x={cx} y={Y} size={TEXT_SIZES.label}>
                    {req.text}
                  </HandText>
                </g>
              );
            })}

            <SketchCylinder
              cx={DB_X}
              cy={Y}
              w={DB_W}
              h={DB_H}
              seed={seedOf('lu-db')}
              stroke={COLOR[st.dbTone]}
              fill={st.dbTone === 'idle' ? undefined : COLOR[st.dbTone]}
              strokeWidth={st.dbTone === 'idle' ? 1.4 : 2.2}
            />
            <HandText x={DB_X} y={Y + 4} size={TEXT_SIZES.label}>
              {st.db}
            </HandText>

            {st.arrows.map((ar) => {
              const left = ar.who === 'a';
              const outer = left ? A_X + BOX_W / 2 + 6 : B_X - BOX_W / 2 - 6;
              const inner = left ? DB_X - DB_W / 2 - 6 : DB_X + DB_W / 2 + 6;
              const read = ar.kind === 'read';
              const y = Y + (read ? -12 : 12);
              const points: [number, number][] = read ? [[inner, y], [outer, y]] : [[outer, y], [inner, y]];
              return <SketchArrow key={`${ar.who}${ar.kind}`} points={points} seed={seedOf(`lu-ar-${ar.who}${ar.kind}`)} stroke="var(--accent)" strokeWidth={2.2} />;
            })}

            <SketchBox
              cx={360}
              cy={255}
              w={300}
              h={44}
              r={8}
              seed={seedOf('lu-sent')}
              stroke={COLOR[st.sentTone]}
              fill={st.sentTone === 'idle' ? undefined : COLOR[st.sentTone]}
              dashed={st.sent === 0}
            />
            <HandText x={360} y={255} size={TEXT_SIZES.label}>
              {`UPI payouts sent: ₹${st.sent}`}
            </HandText>
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
