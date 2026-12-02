import AnimFrame from '../AnimFrame';
import FlowDiagram, { type FlowEdge, type FlowGroup, type FlowNode, type FlowNote, type FlowPacket, type Tone } from '../FlowDiagram';

interface Step {
  caption: string;
  appSub: string;
  appTone?: Tone;
  storeSub: string;
  note: string;
  noteTone?: Tone;
  packets: FlowPacket[];
  active: string[];
  attacker?: boolean;
}

const steps: Step[] = [
  {
    caption: 'Saving a record. The app holds no key yet. The master key, called the KEK (key encryption key), sits inside the key service. It never leaves. The app first asks the service for a fresh data key.',
    appSub: 'no key yet',
    storeSub: 'empty',
    note: 'write: ask for a data key',
    packets: [{ from: 'app', to: 'kms' }],
    active: ['kms'],
  },
  {
    caption: 'The service makes a new data key, called the DEK (data encryption key). It sends back two copies: the plain DEK, and the same DEK locked by the KEK (the wrapped DEK). The app encrypts the record with the plain DEK.',
    appSub: 'plain DEK in memory',
    appTone: 'warn',
    storeSub: 'empty',
    note: 'the KMS returns the plain key and the wrapped key',
    packets: [{ from: 'kms', to: 'app' }],
    active: ['app'],
  },
  {
    caption: 'The app stores the encrypted record and the wrapped DEK side by side, then erases the plain DEK from memory. What sits on disk is a locked box with its own key taped to it, and that key is locked too.',
    appSub: 'plain DEK erased',
    storeSub: 'ciphertext + wrapped DEK',
    note: 'write: only locked things are stored',
    noteTone: 'ok',
    packets: [{ from: 'app', to: 'store' }],
    active: ['store'],
  },
  {
    caption: 'Reading it back. The app fetches the encrypted record and its wrapped DEK. It cannot open either one yet.',
    appSub: 'holds locked data',
    storeSub: 'ciphertext + wrapped DEK',
    note: 'read: fetch the locked data',
    packets: [{ from: 'store', to: 'app' }],
    active: ['app'],
  },
  {
    caption: 'The app sends only the small wrapped DEK to the service. The service checks who is asking, unwraps the DEK inside, and returns the plain DEK. The big record never travels to the service.',
    appSub: 'asks to unwrap',
    storeSub: 'ciphertext + wrapped DEK',
    note: 'read: the KMS checks the caller, then unwraps',
    packets: [
      { from: 'app', to: 'kms' },
      { from: 'kms', to: 'app', delay: 1.0 },
    ],
    active: ['kms'],
  },
  {
    caption: 'The app decrypts the record, uses it, and drops the plain DEK again. Each unwrap is one call that the service can log.',
    appSub: 'plain DEK dropped',
    storeSub: 'ciphertext + wrapped DEK',
    note: 'each unwrap is logged',
    noteTone: 'ok',
    packets: [],
    active: ['app'],
  },
  {
    caption: 'Now the break-in. A thief copies the whole database or backup. They get the encrypted records and the wrapped DEKs. Without permission to call the key service, they cannot unwrap a single key. The copy is unreadable.',
    appSub: 'idle',
    storeSub: 'ciphertext + wrapped DEK',
    note: 'stolen copy stays locked',
    noteTone: 'ok',
    packets: [
      { from: 'store', to: 'thief', tone: 'bad' },
    ],
    active: ['thief'],
    attacker: true,
  },
];

export default function SecCryptoEnvelope() {
  return (
    <AnimFrame title="Envelope encryption: a key locked by a key" steps={steps} interval={3600}>
      {(i, s) => {
        const nodes: FlowNode[] = [
          { id: 'app', x: 90, y: 170, w: 140, h: 80, label: 'App', sub: s.appSub, tone: s.appTone },
          { id: 'kms', x: 585, y: 85, w: 190, h: 64, label: 'Master key', sub: 'KEK, never leaves' },
          { id: 'store', x: 585, y: 250, w: 190, h: 80, label: 'Database', sub: s.storeSub, shape: 'db' },
        ];
        if (s.attacker) nodes.push({ id: 'thief', x: 330, y: 290, w: 120, h: 50, label: 'Thief', tone: 'bad' });
        const edges: FlowEdge[] = [
          { from: 'app', to: 'kms', head: 'both' },
          { from: 'app', to: 'store', head: 'both' },
        ];
        if (s.attacker) edges.push({ from: 'store', to: 'thief', head: 'end', tone: 'bad', dashed: true });
        const groups: FlowGroup[] = [{ x: 470, y: 12, w: 240, h: 146, label: 'Key management service (KMS)' }];
        const notes: FlowNote[] = [{ x: 20, y: 26, text: s.note, size: 14, tone: s.noteTone }];
        return (
          <FlowDiagram
            width={720}
            height={330}
            nodes={nodes}
            edges={edges}
            groups={groups}
            notes={notes}
            active={s.active}
            packets={s.packets as FlowPacket[]}
            stepKey={i}
            label="Envelope encryption. The app asks a key service for a data key, encrypts the data, and stores it with the wrapped key. The master key never leaves the service."
          />
        );
      }}
    </AnimFrame>
  );
}
