import AnimFrame from '../AnimFrame';
import { HandText, SketchArrow, SketchBox, SketchSvg, TEXT_SIZES, seedOf } from '../sketch';

/**
 * The path of an invented package name, from model suggestion to a stolen CI token.
 * Each row has the one control that stops the chain at that row. The package name is made up for the lesson.
 */

const ROWS = [
  { event: 'Model suggests name', control: 'Check it exists' },
  { event: 'Attacker registers it', control: 'Check age and owner' },
  { event: 'Developer runs install', control: 'Allowlist of names' },
  { event: 'Install code runs', control: 'Pinned hashes' },
  { event: 'Build server hit', control: 'Narrow CI tokens' },
];

// step 0 is the intro. Steps 1 to 5 walk one row each. Step 6 shows every control at once.
const steps = [
  {
    caption:
      'A developer asks an assistant for a helper that retries failed UPI callbacks. The package name in this story, upi-retry-utils, is made up. Follow it from the suggestion to a stolen token. Each stage has one control that stops it. The control appears on the right when you reach that stage.',
  },
  {
    caption:
      'The assistant writes "npm install upi-retry-utils". The name sounds right, but no such package exists. A model can invent a name. A university team that tested 16 models found that about one in five package names in their generated code did not exist. Control: before you install a name an assistant gave you, look it up on the registry.',
  },
  {
    caption:
      'An attacker publishes a package under that exact name. The same team re-ran 500 prompts that had produced invented names. 43% of those names came back in all ten re-runs, so an attacker can guess which names models will suggest. This attack is called slopsquatting. Control: check how old the package is, how many people download it, and who owns it.',
  },
  {
    caption:
      'The developer, or the agent working for them, runs npm install. The name now exists, so the registry serves it. Control: an allowlist, a short approved list of package names. A new name needs a person to approve it first.',
  },
  {
    caption:
      'Many packages can run a script during install. A real malicious npm package, unused-imports, did exactly this: its install step ran an information stealer that went after tokens. Control: a lock file with pinned hashes stops a later swap of a package you already approved. It does not help against a bad name you approve on day one.',
  },
  {
    caption:
      'The install ran on the build server, so the stolen tokens are the ones the build server holds. If one of them can deploy to production, the attacker can too. Control: give the build server tokens that can do only its own job, so the damage stays small.',
  },
  {
    caption:
      'No control is perfect. The first ones are cheap and stop the attack early. The last one limits the damage if everything before it failed. Use all of them.',
  },
];

const X_EVENT = 190;
const X_CTRL = 545;
const Y0 = 50;
const DY = 62;

export default function Ai13SecSlopsquat() {
  return (
    <AnimFrame title="An invented package name, step by step" steps={steps} interval={6500}>
      {(idx) => (
        <SketchSvg
          width={720}
          height={Y0 + 4 * DY + 44}
          label="Five stages: the model suggests a name, an attacker registers it, the developer installs it, the install code runs, the build server is hit. Each stage has one control that stops it."
        >
          {ROWS.map((row, i) => {
            const y = Y0 + i * DY;
            const eventShown = idx === 6 || i + 1 <= idx;
            const active = idx === i + 1;
            const color = idx === 0 ? 'var(--muted)' : active ? 'var(--accent)' : eventShown ? 'var(--bad)' : 'var(--muted)';
            const showCtrl = active || idx === 6;
            return (
              <g key={row.event}>
                <SketchBox
                  cx={X_EVENT}
                  cy={y}
                  w={290}
                  h={44}
                  r={8}
                  seed={seedOf(`sq-e${i}`)}
                  stroke={color}
                  fill={active || (eventShown && idx !== 6) ? color : undefined}
                  strokeWidth={active ? 2.2 : 1.4}
                  dashed={!eventShown}
                />
                <HandText x={X_EVENT} y={y} size={TEXT_SIZES.label}>
                  {row.event}
                </HandText>
                {showCtrl && (
                  <g>
                    <SketchBox
                      cx={X_CTRL}
                      cy={y}
                      w={240}
                      h={44}
                      r={8}
                      seed={seedOf(`sq-c${i}`)}
                      stroke="var(--ok)"
                      fill="var(--ok)"
                      dashed
                    />
                    <HandText x={X_CTRL} y={y} size={TEXT_SIZES.label}>
                      {row.control}
                    </HandText>
                    <SketchArrow
                      points={[[X_EVENT + 145 + 6, y], [X_CTRL - 120 - 6, y]]}
                      seed={seedOf(`sq-a${i}`)}
                      stroke="var(--ok)"
                      dashed
                    />
                  </g>
                )}
                {i < ROWS.length - 1 && (
                  <SketchArrow
                    points={[[X_EVENT, y + 28], [X_EVENT, y + DY - 28]]}
                    seed={seedOf(`sq-d${i}`)}
                    stroke="var(--muted)"
                  />
                )}
              </g>
            );
          })}
        </SketchSvg>
      )}
    </AnimFrame>
  );
}
