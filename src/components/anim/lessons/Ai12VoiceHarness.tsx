import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

type Id = 'scenario' | 'caller' | 'voice' | 'agent' | 'db' | 'log' | 'check' | 'repeat';

interface Step {
  caption: string;
  active: Id;
  note: string;
}

/** First step at which each part exists in the picture. */
const FIRST: Record<Id, number> = { scenario: 0, caller: 1, voice: 2, agent: 3, db: 3, log: 4, check: 5, repeat: 6 };

const COL = { scenario: 90, caller: 260, voice: 430, agent: 610, db: 610, check: 410, repeat: 210 } as const;
const TOP = 60;
const MID = 150;
const LOW = 250;

const steps: Step[] = [
  {
    caption:
      'A scenario file is the starting point of one test call. It holds the caller persona, the goal, and the correct end state: which booking must exist in the test database when the call ends. Everything below is illustrative.',
    active: 'scenario',
    note: 'persona: mixes Hindi and English. goal: book Tue 4 pm',
  },
  {
    caption:
      'A second model plays the caller. It reads the persona and writes the next thing the caller says, as plain text. The agent under test is never shown the scenario file.',
    active: 'caller',
    note: 'caller text: "Mujhe kal ka appointment chahiye"',
  },
  {
    caption:
      'A text to speech voice reads the caller text aloud. A filter then adds the damage of a real line: phone-call compression and street noise. This is the step a text-only test skips. The voice is still synthetic, so it is not a real caller.',
    active: 'voice',
    note: 'audio: synthetic voice, phone codec, street noise',
  },
  {
    caption:
      'The voice agent hears the audio, thinks, calls its booking tool, and speaks. The tool writes to a test database, not to the real clinic system. Every part of the production chain runs, so every layer can fail.',
    active: 'agent',
    note: 'agent: speech to text, LLM, tool call, text to speech',
  },
  {
    caption:
      'The harness is the program that runs the test call. It stamps the time of each turn and logs every tool call. That log is where the latency numbers and the false cut-offs come from. The times shown are illustrative.',
    active: 'log',
    note: '8.4 s caller stops, 9.3 s first agent audio',
  },
  {
    caption:
      'Now the check, in code. It reads the test database and compares it with the correct end state from the scenario. The agent said "your slot is booked", but the phone number it saved is wrong. A spoken confirmation is not proof, so this call fails.',
    active: 'check',
    note: 'agent said "booked". database says otherwise.',
  },
  {
    caption:
      'The same scenario runs several times, because a voice agent does not behave the same way twice. Two runs pass and one fails. The scenario succeeds at least once, yet not every time. The reliability bar is "every time".',
    active: 'repeat',
    note: '',
  },
];

const RUNS: { label: string; ok: boolean }[] = [
  { label: 'run 1: pass', ok: true },
  { label: 'run 2: fail', ok: false },
  { label: 'run 3: pass', ok: true },
];

export default function Ai12VoiceHarness() {
  return (
    <AnimFrame title="One test call through a voice-agent test harness" steps={steps} interval={7000}>
      {(i, s) => {
        const seen = (id: Id) => i >= FIRST[id];
        const stroke = (id: Id) => (s.active === id ? 'var(--accent)' : 'var(--muted)');
        const fill = (id: Id) => (s.active === id ? 'var(--accent)' : undefined);
        const arrowTone = (reach: number) => (i === reach ? 'var(--accent)' : 'var(--muted)');
        const dbBad = i >= 5;
        return (
          <SketchSvg width={720} height={450} label={`Test harness, step ${i + 1} of ${steps.length}. Active part: ${s.active}.`}>
            {/* top row: the call path */}
            {(
              [
                ['scenario', 'Scenario file'],
                ['caller', 'LLM caller'],
                ['voice', 'Voice and noise'],
                ['agent', 'Voice agent'],
              ] as [keyof typeof COL, string][]
            ).map(([id, label]) => (
              <g key={id}>
                <SketchBox cx={COL[id]} cy={TOP} w={130} h={44} r={8} seed={seedOf(`vh-${id}`)} stroke={stroke(id)} fill={fill(id)} dashed={!seen(id)} strokeWidth={s.active === id ? 2.2 : 1.4} />
                <HandText x={COL[id]} y={TOP} size={TEXT_SIZES.label} color={seen(id) ? 'var(--fg)' : 'var(--muted)'}>
                  {label}
                </HandText>
              </g>
            ))}
            {i >= 1 && <SketchArrow points={[[COL.scenario + 71, TOP], [COL.caller - 71, TOP]]} stroke={arrowTone(1)} seed={seedOf('vh-a1')} />}
            {i >= 2 && <SketchArrow points={[[COL.caller + 71, TOP], [COL.voice - 71, TOP]]} stroke={arrowTone(2)} seed={seedOf('vh-a2')} />}
            {i >= 3 && <SketchArrow points={[[COL.voice + 71, TOP], [COL.agent - 71, TOP]]} stroke={arrowTone(3)} seed={seedOf('vh-a3')} />}
            {i >= 3 && <SketchArrow points={[[COL.agent, TOP + 28], [COL.db, LOW - 38]]} stroke={arrowTone(3)} seed={seedOf('vh-a4')} />}

            {/* what is moving now */}
            {s.note !== '' && (
              <HandText x={290} y={104} size={TEXT_SIZES.note} color="var(--fg)">
                {s.note}
              </HandText>
            )}

            {/* harness log */}
            <SketchBox cx={300} cy={MID} w={480} h={44} r={8} seed={seedOf('vh-log')} stroke={stroke('log')} fill={fill('log')} dashed={!seen('log')} strokeWidth={s.active === 'log' ? 2.2 : 1.4} />
            <HandText x={300} y={MID} size={TEXT_SIZES.label} color={seen('log') ? 'var(--fg)' : 'var(--muted)'}>
              Harness log: time of every turn, every tool call
            </HandText>

            {/* test database */}
            <SketchBox cx={COL.db} cy={LOW} w={140} h={60} r={8} seed={seedOf(`vh-db${dbBad}`)} stroke={dbBad ? 'var(--bad)' : stroke('db')} fill={dbBad ? 'var(--bad)' : undefined} dashed={!seen('db')} />
            <HandText x={COL.db} y={LOW - 12} size={TEXT_SIZES.label} color={seen('db') ? 'var(--fg)' : 'var(--muted)'}>
              Test database
            </HandText>
            <HandText x={COL.db} y={LOW + 12} size={TEXT_SIZES.note} mono color="var(--muted)">
              {seen('db') ? 'Tue 4 pm, 0124' : 'empty'}
            </HandText>

            {/* end-state check */}
            {i >= 5 && <SketchArrow points={[[COL.db - 76, LOW], [COL.check + 76, LOW]]} stroke={arrowTone(5)} seed={seedOf('vh-a5')} />}
            <SketchBox cx={COL.check} cy={LOW} w={140} h={60} r={8} seed={seedOf(`vh-ck${i >= 5}`)} stroke={i >= 5 ? 'var(--bad)' : 'var(--muted)'} fill={i === 5 ? 'var(--bad)' : undefined} dashed={!seen('check')} strokeWidth={s.active === 'check' ? 2.2 : 1.4} />
            <HandText x={COL.check} y={LOW - 12} size={TEXT_SIZES.label} color={seen('check') ? 'var(--fg)' : 'var(--muted)'}>
              End-state check
            </HandText>
            <HandText x={COL.check} y={LOW + 12} size={TEXT_SIZES.note} color={i >= 5 ? 'var(--bad)' : 'var(--muted)'}>
              {i >= 5 ? 'fail: phone differs' : 'compares to goal'}
            </HandText>

            {/* repeat */}
            {i >= 6 && <SketchArrow points={[[COL.check - 76, LOW], [COL.repeat + 76, LOW]]} stroke="var(--muted)" seed={seedOf('vh-a6')} />}
            <SketchBox cx={COL.repeat} cy={LOW} w={140} h={60} r={8} seed={seedOf('vh-rep')} stroke={stroke('repeat')} fill={fill('repeat')} dashed={!seen('repeat')} strokeWidth={s.active === 'repeat' ? 2.2 : 1.4} />
            <HandText x={COL.repeat} y={LOW} size={TEXT_SIZES.label} color={seen('repeat') ? 'var(--fg)' : 'var(--muted)'}>
              Repeat k times
            </HandText>

            {i >= 6 && (
              <>
                {RUNS.map((r, n) => (
                  <g key={r.label}>
                    <SketchBox cx={210 + n * 200} cy={340} w={140} h={44} r={8} seed={seedOf(`vh-run${n}`)} stroke={r.ok ? 'var(--ok)' : 'var(--bad)'} fill={r.ok ? 'var(--ok)' : 'var(--bad)'} />
                    <HandText x={210 + n * 200} y={340} size={TEXT_SIZES.label}>
                      {r.label}
                    </HandText>
                  </g>
                ))}
                <HandText x={360} y={398} size={TEXT_SIZES.label} color="var(--ok)">
                  passes at least once: yes
                </HandText>
                <HandText x={360} y={424} size={TEXT_SIZES.label} color="var(--bad)">
                  passes every time: no
                </HandText>
              </>
            )}
          </SketchSvg>
        );
      }}
    </AnimFrame>
  );
}
