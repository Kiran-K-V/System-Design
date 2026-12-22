import { HandText, SketchArrow, SketchBox, SketchEllipse, SketchSvg, seedOf } from '../sketch';
import { nameOf, QUORUM, SERVERS, type Cluster, type Message, type Server } from './raftSim.ts';

interface Layout {
  width: number;
  height: number;
  at: [number, number][];
}
const WIDE: Layout = { width: 720, height: 462, at: [[360, 62], [612, 160], [510, 352], [210, 352], [108, 160]] };
/** Fits a phone without sideways scrolling, so the whole ring stays in view. */
const NARROW: Layout = { width: 380, height: 490, at: [[190, 56], [310, 196], [286, 380], [94, 380], [70, 196]] };
const R = 32;
const RING = 41;
const SLOTS = 5;
const SLOT = 26;

const roleColor = (s: Server) => (!s.up ? 'var(--bad)' : s.role === 'leader' ? 'var(--accent)' : s.role === 'candidate' ? 'var(--warn)' : 'var(--fg)');

function roleText(s: Server) {
  if (!s.up) return 'down';
  if (s.role === 'candidate') return `${s.votes.length} of ${QUORUM} votes`;
  return s.role;
}

function TimerRing({ s, t }: { s: Server; t: number }) {
  if (!s.up) return null;
  const left = s.role === 'leader' ? 1 : Math.max(0, Math.min(1, (s.timerAt - t) / (s.timerAt - s.timerFrom)));
  const color = s.role === 'leader' ? 'var(--accent)' : left < 0.25 ? 'var(--warn)' : 'var(--muted)';
  return (
    <>
      <circle r={RING} fill="none" stroke="var(--border)" strokeWidth={5} />
      <circle r={RING} fill="none" stroke={color} strokeWidth={5} pathLength={1} strokeDasharray={`${left.toFixed(3)} 1`} transform="rotate(-90)" />
    </>
  );
}

function Log({ s, first }: { s: Server; first: number }) {
  return (
    <>
      {Array.from({ length: SLOTS }, (_, k) => {
        const x = (k - (SLOTS - 1) / 2) * SLOT;
        const entry = s.log[first + k];
        const committed = first + k < s.commit;
        const stroke = !entry ? 'var(--border)' : committed ? 'var(--ok)' : 'var(--warn)';
        return (
          <g key={k}>
            <SketchBox cx={x} cy={76} w={SLOT - 3} h={24} r={4} seed={seedOf(`raft-slot-${s.id}-${k}`)} stroke={stroke} dashed={!!entry && !committed} fill={committed ? 'var(--ok)' : undefined} />
            {entry && (
              <HandText key={entry.value} x={x} y={77} size={14}>
                {entry.value}
              </HandText>
            )}
          </g>
        );
      })}
    </>
  );
}

function look(m: Message): { mark: string; color: string } {
  const b = m.body;
  switch (b.kind) {
    case 'ask-vote':
      return { mark: '?', color: 'var(--warn)' };
    case 'vote':
      return b.granted ? { mark: '✓', color: 'var(--ok)' } : { mark: '✕', color: 'var(--bad)' };
    case 'append':
      return { mark: b.entries.map((e) => e.value).join('').slice(-3), color: 'var(--accent)' };
    case 'ack':
      return b.ok ? { mark: b.index > 0 ? '✓' : '', color: 'var(--muted)' } : { mark: '✕', color: 'var(--bad)' };
  }
}

function Flying({ m, t, at }: { m: Message; t: number; at: Layout['at'] }) {
  const [x1, y1] = at[m.from];
  const [x2, y2] = at[m.to];
  const d = Math.hypot(x2 - x1, y2 - y1);
  const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
  const p = (t - m.sentAt) / (m.arriveAt - m.sentAt);
  const dead = m.lost && p > 0.5;
  const along = RING + 6 + Math.min(p, m.lost ? 0.5 : 1) * (d - 2 * RING - 12);
  // Traffic keeps to one side of the line, so a request and its answer do not overlap.
  const x = x1 + ux * along - uy * 9;
  const y = y1 + uy * along + ux * 9;
  const { mark, color } = dead ? { mark: '✕', color: 'var(--bad)' } : look(m);
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`} opacity={dead ? Math.max(0, 2 - 2 * p) : 1}>
      {mark ? (
        <>
          <rect x={-10 - (mark.length - 1) * 5} y={-10} width={20 + (mark.length - 1) * 10} height={20} rx={10} fill="var(--bg)" stroke={color} strokeWidth={2} />
          <text textAnchor="middle" dominantBaseline="central" fontSize={14} fill={color} style={{ fontFamily: 'var(--font-mono)' }}>
            {mark}
          </text>
        </>
      ) : (
        <circle r={5} fill={color} />
      )}
    </g>
  );
}

const PAIRS = WIDE.at.flatMap((_, a) => WIDE.at.slice(a + 1).map((_, k) => [a, a + 1 + k] as const));

/** Draws one moment of the cluster. It holds no state of its own. */
export default function RaftCluster({ c, narrow, onServer }: { c: Cluster; narrow?: boolean; onServer?: (s: Server) => void }) {
  const { width, height, at } = narrow ? NARROW : WIDE;
  const first = Math.max(0, Math.max(...c.servers.map((s) => s.log.length)) - SLOTS);
  const split = c.servers.some((s) => s.cutOff);
  return (
    <SketchSvg width={width} height={height} label={`${SERVERS} Raft servers in a ring. ${c.servers.map((s) => `${nameOf(s.id)} ${roleText(s)}, term ${s.term}`).join('. ')}.`}>
      {PAIRS.filter(([a, b]) => c.servers[a].cutOff === c.servers[b].cutOff).map(([a, b]) => (
        <SketchArrow key={`${a}-${b}`} points={[at[a], at[b]]} head="none" seed={seedOf(`raft-link-${a}-${b}`)} stroke="var(--border)" />
      ))}
      {c.servers.map((s) => (
        <g key={s.id} transform={`translate(${at[s.id].join(' ')})`}>
          <rect x={-68} y={34} width={136} height={56} fill="var(--bg)" />
          <circle r={RING + 4} fill="var(--bg)" />
          <g opacity={s.up ? 1 : 0.55} onClick={onServer && (() => onServer(s))} className={onServer ? 'cursor-pointer' : undefined}>
            <TimerRing s={s} t={c.t} />
            <SketchEllipse
              cx={0}
              cy={0}
              w={R * 2}
              h={R * 2}
              seed={seedOf(`raft-server-${s.id}`)}
              stroke={roleColor(s)}
              strokeWidth={s.role === 'follower' ? 1.4 : 2.2}
              dashed={!s.up}
              fill={s.up && s.role === 'leader' ? 'var(--accent-soft)' : 'var(--bg)'}
            />
            <HandText x={0} y={-8} size={18}>
              {nameOf(s.id)}
            </HandText>
            <HandText x={0} y={12} size={14} color="var(--muted)">
              {`term ${s.term}`}
            </HandText>
          </g>
          <HandText x={0} y={54} size={14} color={roleColor(s)} halo>
            {roleText(s) + (split && s.cutOff ? ' · cut off' : '')}
          </HandText>
          <Log s={s} first={first} />
        </g>
      ))}
      {c.messages.map((m) => (
        <Flying key={m.id} m={m} t={c.t} at={at} />
      ))}
    </SketchSvg>
  );
}
