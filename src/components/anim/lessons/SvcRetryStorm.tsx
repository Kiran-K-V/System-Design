import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchEllipse, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Tone = 'accent' | 'warn' | 'bad' | 'ok' | 'muted';

interface Step {
  caption: string;
  appSub: string;
  proxySub: string;
  /** Attempts the app sends to its proxy, one chip each. */
  appChips: Tone[];
  /** Attempts that reach the slow service. One inner array per app attempt. */
  meshRows: Tone[][];
  meter: 'low' | 'mid' | 'full';
  depSub: string;
  depTone: Tone | 'default';
  budget?: string;
}

const steps: Step[] = [
  {
    caption:
      'A service slows down (here, a payments service). One user request comes in. The app sends one attempt, and its sidecar proxy passes it on. The service has a waiting line for work (a queue), and for now it is short.',
    appSub: 'tries once',
    proxySub: 'tries once',
    appChips: ['accent'],
    meshRows: [['accent']],
    meter: 'low',
    depSub: 'slow',
    depTone: 'warn',
  },
  {
    caption:
      'The call is slow and times out. The proxy retries it, as the mesh was told to do. A common mesh default is two retries, so one attempt from the app becomes three attempts at the service.',
    appSub: 'tries once',
    proxySub: 'retries 3 times',
    appChips: ['accent'],
    meshRows: [['warn', 'warn', 'warn']],
    meter: 'mid',
    depSub: 'slow',
    depTone: 'warn',
  },
  {
    caption:
      'The app cannot see the proxy retrying. It only sees its own timeout, so it retries too. Now each app attempt is retried by the proxy again. The two layers multiply. One user action has become a crowd of attempts at one slow service.',
    appSub: 'retries 3 times',
    proxySub: 'retries 3 times',
    appChips: ['warn', 'warn', 'warn'],
    meshRows: [
      ['bad', 'bad', 'bad'],
      ['bad', 'bad', 'bad'],
      ['bad', 'bad', 'bad'],
    ],
    meter: 'full',
    depSub: 'swamped',
    depTone: 'bad',
  },
  {
    caption:
      'The extra work makes the service slower. More calls time out, and every timeout starts more retries. This loop can keep the service down even after the first cause is gone. The retries became the outage.',
    appSub: 'retries 3 times',
    proxySub: 'retries 3 times',
    appChips: ['bad', 'bad', 'bad'],
    meshRows: [
      ['bad', 'bad', 'bad'],
      ['bad', 'bad', 'bad'],
      ['bad', 'bad', 'bad'],
    ],
    meter: 'full',
    depSub: 'cannot recover',
    depTone: 'bad',
  },
  {
    caption:
      'The fix: retry in one layer only. Here the proxy retries and the app does not. The proxy also has a retry budget: a cap on how many extra attempts may be in flight. Attempts over the budget are not sent. The waiting line stays short, so the service can recover.',
    appSub: 'tries once',
    proxySub: 'retries, capped',
    appChips: ['accent'],
    meshRows: [['accent', 'muted', 'muted']],
    meter: 'low',
    depSub: 'recovering',
    depTone: 'ok',
    budget: 'budget spent: extra attempts held back',
  },
];

const TONE_VAR: Record<Tone | 'default', string> = {
  accent: 'var(--accent)',
  warn: 'var(--warn)',
  bad: 'var(--bad)',
  ok: 'var(--ok)',
  muted: 'var(--muted)',
  default: 'var(--fg)',
};

const METER: Record<Step['meter'], { w: number; label: string; tone: Tone }> = {
  low: { w: 32, label: 'short', tone: 'ok' },
  mid: { w: 70, label: 'growing', tone: 'warn' },
  full: { w: 130, label: 'full', tone: 'bad' },
};

const ROW_Y = [160, 190, 220];
const COL_X = [452, 480, 508];

export default function SvcRetryStorm() {
  return (
    <AnimFrame title="Retries at two layers multiply" steps={steps} interval={4600}>
      {(_i, s) => {
        const m = METER[s.meter];
        return (
          <SketchSvg width={720} height={344} label="An app, its sidecar proxy and a slow service. When both the app and the proxy retry, one request becomes many attempts and the service queue fills.">
            <HandText x={100} y={30} size={TEXT_SIZES.heading}>App</HandText>
            <HandText x={340} y={30} size={TEXT_SIZES.heading}>Sidecar proxy</HandText>
            <HandText x={620} y={30} size={TEXT_SIZES.heading}>Slow service</HandText>

            <SketchBox cx={100} cy={90} w={140} h={56} seed={seedOf('rs-app')} />
            <HandText x={100} y={80} size={TEXT_SIZES.label}>App code</HandText>
            <HandText x={100} y={101} size={TEXT_SIZES.note} color="var(--muted)">{s.appSub}</HandText>

            <SketchBox cx={340} cy={90} w={150} h={56} seed={seedOf('rs-proxy')} />
            <HandText x={340} y={80} size={TEXT_SIZES.label}>Proxy</HandText>
            <HandText x={340} y={101} size={TEXT_SIZES.note} color="var(--muted)">{s.proxySub}</HandText>

            <SketchBox cx={620} cy={90} w={150} h={56} seed={seedOf('rs-dep')} stroke={TONE_VAR[s.depTone]} strokeWidth={s.depTone === 'default' ? 1.4 : 2.2} />
            <HandText x={620} y={80} size={TEXT_SIZES.label}>Payments</HandText>
            <HandText x={620} y={101} size={TEXT_SIZES.note} color={TONE_VAR[s.depTone]}>{s.depSub}</HandText>

            <SketchArrow points={[[176, 90], [259, 90]]} stroke="var(--muted)" seed={seedOf('rs-a1')} />
            <SketchArrow points={[[421, 90], [539, 90]]} stroke="var(--muted)" seed={seedOf('rs-a2')} />

            {/* Tray 1: attempts from the app. */}
            <SketchBox cx={220} cy={190} w={64} h={104} dashed stroke="var(--muted)" seed={seedOf('rs-t1')} r={8} />
            {s.appChips.map((tone, k) => (
              <SketchEllipse key={`a${k}`} cx={220} cy={ROW_Y[k]} w={20} h={20} fill={TONE_VAR[tone]} stroke={TONE_VAR[tone]} seed={seedOf(`rs-ac${k}`)} dashed={tone === 'muted'} />
            ))}
            <HandText x={220} y={270} size={TEXT_SIZES.note} color="var(--muted)">{'attempts from\nthe app'}</HandText>

            {/* Tray 2: attempts that reach the service. */}
            <SketchBox cx={480} cy={190} w={112} h={104} dashed stroke="var(--muted)" seed={seedOf('rs-t2')} r={8} />
            {s.meshRows.map((row, r) =>
              row.map((tone, c) => (
                <SketchEllipse key={`m${r}-${c}`} cx={COL_X[c]} cy={ROW_Y[r]} w={20} h={20} fill={TONE_VAR[tone]} stroke={TONE_VAR[tone]} seed={seedOf(`rs-mc${r}${c}`)} dashed={tone === 'muted'} />
              )),
            )}
            <HandText x={480} y={270} size={TEXT_SIZES.note} color="var(--muted)">{'attempts that reach\nthe service'}</HandText>

            {/* Waiting line meter. */}
            <HandText x={620} y={160} size={TEXT_SIZES.note} color="var(--muted)">waiting line</HandText>
            <SketchBox cx={620} cy={190} w={130} h={26} seed={seedOf('rs-meter')} r={6} />
            <SketchBox cx={555 + m.w / 2} cy={190} w={m.w} h={26} seed={seedOf(`rs-fill${s.meter}`)} fill={TONE_VAR[m.tone]} stroke={TONE_VAR[m.tone]} r={6} />
            <HandText x={620} y={222} size={TEXT_SIZES.note} color={TONE_VAR[m.tone]}>{m.label}</HandText>

            {s.budget && (
              <>
                <SketchBox cx={400} cy={312} w={300} h={34} dashed stroke="var(--accent)" seed={seedOf('rs-budget')} r={8} />
                <HandText x={400} y={312} size={TEXT_SIZES.note} color="var(--accent)">{s.budget}</HandText>
              </>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
