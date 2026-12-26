"""Word start times per line, from pauses in the recording plus syllable weights -> motion/scene/lines.json."""
import json,os,re,subprocess,itertools
os.chdir(os.path.dirname(os.path.abspath(__file__)))
def syl(w):
    n=0
    for lat in re.findall(r'[A-Za-z]+',w):
        caps=sum(c.isupper() for c in lat)
        n+= caps if lat.isupper() else (4 if lat=='ChatGPT' else max(1,len(re.findall('[aeiouy]+',re.sub('e$','',lat)))))
    n+=sum(1 for c in w if 'അ'<=c<='ഹ'); n-=sum(1 for c in w if c=='്'); n+=.4*sum(c in 'ംൺൻർൽൾ' for c in w)
    return max(n,.6)
def align(text,dur,sil):
    ws=[(m.start(),m.group()) for m in re.finditer(r'\S+',text)]; W=[syl(w) for _,w in ws]; G=range(1,len(ws)); best=None
    rate=(dur-sum(b-a for a,b in sil))/sum(W)
    for k in range(len(sil),-1,-1):
        for ss in itertools.combinations(sil,k):
            for gs in itertools.combinations(G,k):
                cost=0; t=0; p=0
                for (a,b),g in zip(ss+((dur,dur),),gs+(len(ws),)):
                    cost+=(a-t-rate*sum(W[p:g]))**2/(.03+.02*sum(W[p:g])); t=b; p=g
                cost+=sum((b-a)*6 for a,b in sil if (a,b) not in ss)
                cost-=sum(1.2*(b-a)/.2 for (a,b),g in zip(ss,gs) if ws[g-1][1][-1] in '.,:?')
                if best is None or cost<best[0]: best=(cost,ss,gs)
    _,ss,gs=best; out=[]; t=0; p=0
    for (a,b),g in zip(ss+((dur,dur),),gs+(len(ws),)):
        r=(a-t)/sum(W[p:g])
        for i in range(p,g): out.append([ws[i][0],round(t,3)]); t+=r*W[i]
        t=b; p=g
    return out
d=json.load(open('script.json')); res=[]
for x in d:
    e=subprocess.run(['ffmpeg','-hide_banner','-nostats','-i',f"audio/lines/{x['id']}.wav",'-af','silencedetect=noise=-36dB:d=0.13','-f','null','-'],capture_output=True,text=True).stderr
    s=[float(v) for v in re.findall(r'silence_start: ([\d.]+)',e)]; f=[float(v) for v in re.findall(r'silence_end: ([\d.]+)',e)]
    dur=x['end']-x['start']; sil=[(a,b) for a,b in zip(s,f) if a>.15 and b<dur-.12]
    al=align(x['tts'],dur,sil)
    res.append({**{k:x[k] for k in('id','beat','start','end','caption','tts','gloss_en','visual')},'words':[[i,round(x['start']+t,3)] for i,t in al]})
    print(x['id'],' '.join(f"{x['tts'][i:].split()[0]}@{t:.2f}" for i,t in al))
json.dump(res,open('motion/scene/lines.json','w'),ensure_ascii=False,indent=1)
