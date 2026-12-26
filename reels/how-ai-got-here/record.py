"""Record script.json, one natural passage per beat, and time every word.
  /path/to/python-with-faster-whisper record.py <speaker> [beats to redo, e.g. 2 5]
Writes audio/voice.wav (narration on the clock) and motion/scene/lines.json (line, word and caption times)."""
import json,os,re,sys,subprocess,difflib,wave
import numpy as np
os.chdir(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0,'.')
from tts import tts
from faster_whisper import WhisperModel
SR=48000; LEAD=.2; GAP=.42; TAIL=1.6; PACE=1.04
speaker=sys.argv[1]; redo={int(x) for x in sys.argv[2:]}
D=json.load(open('script.json')); model=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=8,local_files_only=True)
say=lambda t:re.sub(r'\s+',' ',t.replace('|',' ')).strip()
norm=lambda w:re.sub(r'[^a-z0-9]','',w.lower())
def load(f):
    w=wave.open(f); assert w.getframerate()==SR; return np.frombuffer(w.readframes(w.getnframes()),np.int16).astype(float)/32768
beats=sorted({x['beat'] for x in D}); t=LEAD; tracks=[]; out=[]
for b in beats:
    L=[x for x in D if x['beat']==b]; text=' '.join(say(x['tts']) for x in L); raw=f'audio/beats/b{b}_raw.wav'; f=f'audio/beats/b{b}.wav'; tf=f'audio/beats/b{b}.txt'
    if b in redo or not os.path.exists(raw) or open(tf).read()!=text+speaker:
        assert tts(text,speaker,'bulbul:v4-flash',raw,PACE,'en-IN'); open(tf,'w').write(text+speaker)
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af','silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,loudnorm=I=-16:TP=-2:LRA=9','-ar',str(SR),'-ac','1',f],check=True)
    x=load(f); want=[norm(w) for w in text.split()]; H=[]
    for prompt in (text,None):   # the prompt helps spelling, but can make Whisper skip speech
        segs,_=model.transcribe(f,language='en',word_timestamps=True,beam_size=5,initial_prompt=prompt,condition_on_previous_text=False)
        h=[(norm(w.word),w.start,w.end) for s in segs for w in s.words if norm(w.word)]
        if len(h)>len(H): H=h
        if len(H)>.85*len(want): break
    # script words with their line and character position
    S=[(li,m.start(),norm(m.group())) for li,l in enumerate(L) for m in re.finditer(r'[^\s|]+',say(l['tts']))]
    st=[None]*len(S); en=[None]*len(S)
    for tag,i1,i2,j1,j2 in difflib.SequenceMatcher(None,[s[2] for s in S],[h[0] for h in H],autojunk=False).get_opcodes():
        if tag=='equal':
            for i,j in zip(range(i1,i2),range(j1,j2)): st[i],en[i]=H[j][1],H[j][2]
        elif i2>i1 and j2>j1:   # "two hundred" heard as "200": share the time by word length
            a,z=H[j1][1],H[j2-1][2]; n=[len(S[i][2]) for i in range(i1,i2)]; c=np.cumsum([0]+n)/sum(n)
            for k,i in enumerate(range(i1,i2)): st[i],en[i]=a+(z-a)*c[k],a+(z-a)*c[k+1]
    miss=[S[i][2] for i in range(len(S)) if st[i] is None]
    for i in range(len(S)):
        if st[i] is None: st[i]=en[i-1] if i else 0.; en[i]=next((v for v in st[i+1:] if v is not None),len(x)/SR)
    print(f'beat {b}  {len(x)/SR:.1f}s  heard: '+' '.join(h[0] for h in H)+(f'  MISSING {miss}' if miss else ''))
    for li,l in enumerate(L):
        W=[(c,t+st[i],t+en[i]) for i,(k,c,_) in enumerate(S) if k==li]
        heads=np.cumsum([0]+[len(p.split()) for p in l['tts'].split('|')])[:-1]
        out.append(dict(id=l['id'],beat=b,start=round(W[0][1],3),end=round(W[-1][2],3),tts=say(l['tts']),visual=l['visual'],
            words=[[c,round(s,3)] for c,s,_ in W],captions=[[round(W[h][1],3),c] for h,c in zip(heads,l['caption'].split('|'))]))
    tracks.append((t,x)); t+=len(x)/SR+GAP
DUR=round((t-GAP+TAIL)*30)/30
v=np.zeros(round(DUR*SR))
for s,x in tracks: i=int(s*SR); v[i:i+len(x)]+=x
w=wave.open('audio/voice.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((v*32767).astype(np.int16).tobytes()); w.close()
json.dump(out,open('motion/scene/lines.json','w'),ensure_ascii=False,indent=1); json.dump({'duration':DUR},open('motion/scene/film.json','w'))
print('duration',DUR)
for l in out: print(l['id'],l['start'],l['end'],' '.join(f"{l['tts'][c:].split()[0]}@{s:.2f}" for c,s in l['words']))
