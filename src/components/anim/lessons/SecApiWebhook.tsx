import AnimFrame from '../AnimFrame';
import SequenceDiagram, { type SeqMessage } from '../SequenceDiagram';

const messages: SeqMessage[] = [
  { from: 'Gateway', to: 'Your server', label: 'paid + time + signature' },
  { from: 'Your server', to: 'Your server', label: 'signature matches: accept', tone: 'ok' },
  { from: 'Attacker', to: 'Your server', label: 'fake "paid", no signature', tone: 'bad' },
  { from: 'Your server', to: 'Your server', label: 'no match: reject', tone: 'bad' },
  { from: 'Attacker', to: 'Your server', label: 'old copy, real signature', tone: 'warn' },
  { from: 'Your server', to: 'Your server', label: 'too old: reject', tone: 'warn' },
];

const steps = [
  {
    caption: 'The real payment gateway tells your server that an order is paid. It adds the time and a signature. The signature is a code computed from the time, a dot, and the exact body, using a secret that only the gateway and your server know.',
    n: 1,
  },
  {
    caption: 'Your server does the same sum with its own copy of the secret, on the exact bytes it received. The two codes match, so only a holder of the secret could have sent this. It marks the order paid.',
    n: 2,
  },
  {
    caption: 'An attacker posts a made-up "order 1042 is paid" message. They do not know the secret, so they cannot produce the right code. The body looks real, but the signature does not.',
    n: 3,
  },
  {
    caption: 'Your server recomputes the code, sees a different value, and rejects the request. No order changes.',
    n: 4,
  },
  {
    caption: 'A smarter attacker recorded a real message earlier and sends it again. This is a replay. The signature is genuine, and the body is genuine, because it is a copy.',
    n: 5,
  },
  {
    caption: 'The time is part of what was signed, so the attacker cannot change it. Your server sees that it is older than the limit it allows (a few minutes) and rejects it. Inside that short window a replay still passes, so also remember the ids of events you already handled.',
    n: 6,
  },
];

export default function SecApiWebhook() {
  return (
    <AnimFrame title="Checking a webhook: signature, then age" steps={steps} interval={3800}>
      {(_i, s) => (
        <SequenceDiagram actors={['Gateway', 'Your server', 'Attacker']} messages={messages} visible={s.n} width={720} />
      )}
    </AnimFrame>
  );
}
