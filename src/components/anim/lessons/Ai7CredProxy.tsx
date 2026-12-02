import AnimFrame from '../AnimFrame';
import SequenceDiagram, { type SeqMessage } from '../SequenceDiagram';

/** Generic credential-injecting proxy. Hosts, names and the branch rule are illustrative. */
const ACTORS = ['Agent loop', 'Box', 'Proxy', 'Secret store', 'Git host', 'Unknown host'];

interface Row {
  m: SeqMessage;
  caption: string;
}

const BOX_ENV = [
  'HTTPS_PROXY=http://proxy.internal:3128',
  'GIT_TOKEN=          (not set)',
  'ANTHROPIC_API_KEY=  (not set)',
  'AWS_ACCESS_KEY_ID=  (not set)',
].join('\n');

const ROWS: Row[] = [
  {
    m: { from: 'Agent loop', to: 'Box', label: 'run: git push' },
    caption: 'The agent loop runs outside the box. It holds the model API key and talks to the model. The model asks to push a branch, so the loop tells the box to run git push.',
  },
  {
    m: { from: 'Box', to: 'Proxy', label: 'push, no token' },
    caption: 'Git inside the box sends the push. It has no token to send. The box has no route to the internet, only a private link to the proxy, so the request goes there.',
  },
  {
    m: { from: 'Proxy', to: 'Proxy', label: 'run, host, branch ok', note: true, tone: 'ok' },
    caption: 'The proxy checks three things. Which run sent this? It knows from the private link, not from anything the code could copy. Is the host on the list? Is the branch the one this run may push to? All three pass.',
  },
  {
    m: { from: 'Proxy', to: 'Secret store', label: 'token for run' },
    caption: 'The proxy asks the secret store for a token for this run. The secret store is a locked service that holds real keys and gives them only to trusted callers.',
  },
  {
    m: { from: 'Secret store', to: 'Proxy', label: 'short-lived token', tone: 'ok' },
    caption: 'The secret store returns a token that can only push to this one repository and expires soon. The token stays in the proxy. It never crosses into the box.',
  },
  {
    m: { from: 'Proxy', to: 'Git host', label: 'push + token', tone: 'ok' },
    caption: 'The proxy adds the token to the request and sends it on. To the git host, this looks like a normal push from a normal client.',
  },
  {
    m: { from: 'Proxy', to: 'Box', label: 'push accepted', tone: 'ok' },
    caption: 'The answer comes back through the proxy. The push worked, and the code in the box never saw a key.',
  },
  {
    m: { from: 'Box', to: 'Box', label: 'print all env vars', note: true, tone: 'warn' },
    caption: 'Now an attack. A hidden instruction in a README makes the model write code that prints every environment variable. Look at the panel below. There is no key to print.',
  },
  {
    m: { from: 'Box', to: 'Unknown host', label: 'send files out', lost: true, tone: 'bad' },
    caption: 'The code tries to send files to an unknown server. There is no direct route out of the box, so the connection never leaves.',
  },
  {
    m: { from: 'Box', to: 'Proxy', label: 'push to main', tone: 'warn' },
    caption: 'The code tries the one door that exists. It asks the proxy to push straight to the main branch.',
  },
  {
    m: { from: 'Proxy', to: 'Proxy', label: 'branch denied', note: true, tone: 'bad' },
    caption: 'The branch rule fails. The proxy refuses and adds no token. A key in the box could not be checked like this. A proxy checks every single use.',
  },
  {
    m: { from: 'Agent loop', to: 'Proxy', label: 'run ended' },
    caption: 'The run ends. The loop tells the proxy, and the proxy drops this run from its list. The box is thrown away. Nothing usable is left behind, because nothing usable was ever inside.',
  },
];

export default function Ai7CredProxy() {
  const steps = ROWS.map((r) => ({ caption: r.caption }));
  return (
    <AnimFrame title="A git push through a credential proxy, then an attack" steps={steps} interval={4600}>
      {(i) => (
        <div>
          <SequenceDiagram actors={ACTORS} messages={ROWS.map((r) => r.m)} visible={i + 1} width={720} />
          <div className="mt-2 px-2 pb-2 text-sm">
            <p className="text-xs uppercase tracking-wide text-muted">What code inside the box can see</p>
            <pre className="mt-1 overflow-x-auto rounded-lg bg-surface p-3 font-mono text-[13px] leading-relaxed">{BOX_ENV}</pre>
          </div>
        </div>
      )}
    </AnimFrame>
  );
}
