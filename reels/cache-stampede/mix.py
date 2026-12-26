"""Synthesize music and effects, duck under the voice, write audio/mix.wav.
Effects come from scene/cues.json, so moving a picture event moves its sound."""
import json,os,subprocess,numpy as np
from scipy.io import wavfile
from scipy.signal import butter,sosfilt,fftconvolve
os.chdir(os.path.dirname(os.path.abspath(__file__)))
SR=48000; DUR=json.load(open('scene/film.json'))['duration']; N=round(SR*DUR); rng=np.random.default_rng(7)
lines=json.load(open('scene/lines.json'))
beat0={b:min(x['start'] for x in lines if x['beat']==b) for b in range(1,8)}
def beat_at(t): return max(b for b,s in beat0.items() if t>=s-.35 or b==1)
MK=json.load(open('scene/marks.json'))
hz=lambda m:440*2**((m-69)/12)
def filt(x,f,kind): return sosfilt(butter(2,f,kind,fs=SR,output='sos'),x)
def add(o,s,t,g=1,pan=0):
    i=int(t*SR)
    if i<0 or i>=N: return
    s=s[:N-i]; a=(pan+1)*np.pi/4
    o[0,i:i+len(s)]+=s*g*np.cos(a)*1.414; o[1,i:i+len(s)]+=s*g*np.sin(a)*1.414
def env(n,a,d): t=np.arange(n)/SR; return np.minimum(1,t/a)*np.exp(-t/d)
BPM=96; Q=60/BPM; BAR=4*Q
CH=[[57,60,64,67],[53,57,60,64],[60,64,67,71],[55,59,62,67]]
bed=np.zeros((2,N))
def pad(notes,L):
    n=int((L+1.2)*SR); t=np.arange(n)/SR; e=np.minimum(1,t/.9)*np.minimum(1,np.maximum(0,(L+1.2-t)/1.2))
    ch=[]
    for side in(-1,1):
        s=sum(sum(np.sin(2*np.pi*hz(m)*(1+side*c*.0016)*t*k+k*c)/k**1.7 for k in(1,2,3,4)) for m in notes for c in(1,2.3))
        ch.append(filt(s,1500,'low')*e)
    return np.array(ch)/14
def pluck(m):
    n=int(.7*SR); t=np.arange(n)/SR; return (np.sin(2*np.pi*hz(m)*t)+.35*np.sin(4*np.pi*hz(m)*t)*np.exp(-t*9))*env(n,.004,.2)
def bass(m,L):
    n=int(L*SR); t=np.arange(n)/SR; return np.tanh(1.6*np.sin(2*np.pi*hz(m)*t)+.3*np.sin(4*np.pi*hz(m)*t))*env(n,.012,L*.7)*np.minimum(1,(L-t)/.03)
def kick():
    n=int(.28*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*(48*t+9*(1-np.exp(-t*32))))*env(n,.002,.09)
def hat():
    n=int(.06*SR); return filt(rng.normal(size=n),7500,'high')*env(n,.001,.014)
for b in range(int(DUR/BAR)+1):
    t=b*BAR; k=beat_at(t+.1); c=CH[b%4]; cold=MK['gone']-1.5<=t<MK['l8'] or MK['off']-1<=t<MK['l17']
    p=pad(c,BAR); i=int(t*SR)
    if i<N: bed[:,i:i+p.shape[1]]+=p[:,:N-i]*(.8 if cold else .55)
    if cold or t>DUR-3: continue
    for q in range(8):
        m=c[[0,2,1,3,2,1,3,2][q]]+12; g={1:.07,2:.07,3:.1,4:.1,5:.09,6:.08,7:.12}[k]
        add(bed,pluck(m),t+q*Q/2,g,.5*(-1)**q)
    for q in range(4):
        if k!=1 or t>3: add(bed,bass(c[0]-24,Q*.9),t+q*Q,.16)
        if k>=3: add(bed,kick(),t+q*Q,.3 if q%2==0 else .16)
        if k>=3: add(bed,hat(),t+(q+.5)*Q,.05,.25)
def fx(kind):
    if kind=='whoosh':
        n=int(.5*SR); t=np.linspace(0,1,n); x=rng.normal(size=n); e=np.where(t<.6,(t/.6)**2.4,((1-t)/.4)**1.6)
        lo,hi=filt(x,900,'low')*2.2,filt(filt(x,900,'high'),4200,'low'); return (lo*(1-t)+hi*t)*e*.5,-.6*.5
    if kind=='hit':
        n=int(.6*SR); t=np.arange(n)/SR; return (np.sin(2*np.pi*(58*t+7*(1-np.exp(-t*22))))*np.exp(-t/.16)+filt(rng.normal(size=n),1800,'low')*np.exp(-t/.02)*.9),0
    if kind=='pop':
        n=int(.13*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*(420*t+1500*t*t))*env(n,.002,.035)*.8,0
    if kind=='paper':
        n=int(.22*SR); g=np.repeat(rng.random(n//500+1)**3,500)[:n]; return filt(filt(rng.normal(size=n),1600,'high'),6500,'low')*g*env(n,.006,.07)*1.3,0
    if kind=='tick':
        n=int(.05*SR); t=np.arange(n)/SR; return (np.sin(2*np.pi*2100*t)+.5*np.sin(2*np.pi*3400*t))*env(n,.0008,.008)*.6,0
    if kind in('glass','chime'):
        n=int((.9 if kind=='glass' else 1.8)*SR); t=np.arange(n)/SR; f=1568 if kind=='glass' else 1046.5
        return sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*(3.2 if kind=='chime' else 7)*r**.8)/(j+1) for j,r in enumerate((1,1.5 if kind=='chime' else 2.32,2 if kind=='chime' else 4.25)))*.45*np.minimum(1,t/.002),0
    if kind=='frost':
        n=int(1.4*SR); s=np.zeros(n)
        for _ in range(38):
            i=int(rng.random()**1.4*(n-3000)); t=np.arange(2400)/SR; s[i:i+2400]+=np.sin(2*np.pi*rng.uniform(3000,6500)*t)*np.exp(-t*160)*rng.uniform(.2,.7)
        return s*.6,0
    if kind=='shatter':
        n=int(.9*SR); s=filt(rng.normal(size=n),3000,'high')*env(n,.001,.05)
        for _ in range(26):
            i=int(rng.random()**2*(n-6000)); t=np.arange(5000)/SR; s[i:i+5000]+=np.sin(2*np.pi*rng.uniform(1800,6000)*t)*np.exp(-t*50)*.35
        return s*.8,0
    if kind=='riser':
        n=int(1.2*SR); t=np.linspace(0,1,n); return filt(rng.normal(size=n),2600,'low')*t**3*.7+np.sin(2*np.pi*(180*t*1.2+170*t*t*1.2))*t**2.5*.25,0
    raise ValueError(kind)
PEAK={'whoosh':.3,'riser':1.2}
cues=json.load(open(os.environ.get('CUES','scene/cues.json'))); sfx=np.zeros((2,N)); last={}
for i,c in enumerate(sorted(cues,key=lambda c:c['t'])):
    k=c['type']
    if c['t']-last.get(k,-9)<.07: continue
    last[k]=c['t']; s,_=fx(k); add(sfx,s,c['t']+1/30-PEAK.get(k,0),.42*c.get('strength',.6),.35*np.sin(i*2.1))
n=int(1.1*SR); ir=np.array([rng.normal(size=n)*np.exp(-np.arange(n)/SR*5.5) for _ in range(2)]); ir/=np.sqrt((ir**2).sum(1,keepdims=True))
wet=lambda x,g:x+g*np.array([filt(fftconvolve(x[i],ir[i])[:N],250,'high') for i in range(2)])
bed=wet(bed,.3); sfx=wet(sfx,.16)
v=wavfile.read('audio/voice.wav')[1].astype(float)/32768; v=filt(np.pad(v,(0,N))[:N],75,'high')
# the crowd: low rumble plus many footsteps, louder while it runs. Then two full stops.
T=np.arange(N)/SR; ramp=lambda pts:np.interp(T,[p[0] for p in pts],[p[1] for p in pts])
run=ramp([(MK['down'],0),(MK['l2'],.8),(MK['protects'],1),(MK['protects']+.05,0),(MK['surge'],0),(MK['surge']+1.5,.9),(MK['l13']-.3,1),(MK['l13'],0),(MK['every'],0),(MK['every']+1.5,.9),(MK['off'],1.1),(MK['off']+.06,0)])
crowd=np.array([filt(rng.normal(size=N),130,'low')*4 for _ in range(2)]); steps=np.zeros((2,N)); foot=filt(rng.normal(size=int(.07*SR)),700,'low')*env(int(.07*SR),.002,.016)
for t0 in np.sort(rng.uniform(0,DUR,int(DUR*26))): add(steps,foot,t0,rng.uniform(.3,1),rng.uniform(-.8,.8))
crowd=(crowd*.09+steps*.55)*run
stop=ramp([(MK['gone'],1),(MK['gone']+.12,0),(MK['l8']-.1,0),(MK['l8']+.4,1),(MK['off'],1),(MK['off']+.1,0),(MK['l17']-.05,0),(MK['l17']+.4,1)]); bed*=stop
act=np.convolve(np.abs(v[::48]),np.ones(180)/180,'same'); act=np.clip(act/.03,0,1); act=np.convolve(act,np.ones(220)/220,'same')
duck=np.interp(np.arange(N),np.arange(len(act))*48,act)
rms=lambda x:np.sqrt((x**2).mean()); sp=rms(v[np.interp(np.arange(N),np.arange(len(act))*48,act)>.9])
bed*=sp*10**(-9.5/20)/rms(bed); bed*=1-duck*(1-10**(-5/20)); sfx*=1-duck*(1-10**(-3/20))
crowd*=sp*10**(-13/20)/rms(crowd[:,run>.5]); crowd*=1-duck*(1-10**(-4/20)); o=bed+sfx+crowd+v; t=np.arange(N)/SR; o*=np.minimum(1,t/.02)*np.clip((DUR-t)/.8,0,1)
os.makedirs('audio/tmp',exist_ok=True); wavfile.write('audio/tmp/pre.wav',SR,(o/max(1,abs(o).max())*.98).T.astype(np.float32))
m=subprocess.run(['ffmpeg','-hide_banner','-i','audio/tmp/pre.wav','-af','loudnorm=I=-14:TP=-2:LRA=9:print_format=json','-f','null','-'],capture_output=True,text=True).stderr
j=json.JSONDecoder().raw_decode(m[m.rindex('{'):])[0]
subprocess.run(['ffmpeg','-v','error','-y','-i','audio/tmp/pre.wav','-af',f"loudnorm=I=-14:TP=-2:LRA=9:measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}:measured_thresh={j['input_thresh']}:offset={j['target_offset']}",'-ar','48000','audio/mix.wav'],check=True)
db=lambda x:20*np.log10(rms(x)+1e-9)
s=duck>.9; g=duck<.2
print(f"cues {len(cues)}  speech: voice {db(v[s]):.1f}  bed {db(bed[:,s]):.1f}  fx {db(sfx[:,s]):.1f} dBFS   gaps: bed {db(bed[:,g]):.1f}")
