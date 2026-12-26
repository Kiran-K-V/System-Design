"""Record script.json line by line and set start/end times.  python3 record.py <speaker> [line ids to redo]"""
import json,os,sys,subprocess,difflib,re
from tts import tts; from stt import stt
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('audio/lines',exist_ok=True)
d=json.load(open('script.json'))
only=sys.argv[2:]; v=sys.argv[1]
t=0.25
for x in d:
    raw=f"audio/lines/{x['id']}_raw.wav"; w=f"audio/lines/{x['id']}.wav"
    if not os.path.exists(raw) or x['id'] in only:
        assert tts(x['tts'],v,'bulbul:v4-flash',raw,1.08)
        subprocess.run(['ffmpeg','-v','error','-y','-i',raw,'-af','silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.06,areverse,loudnorm=I=-16:TP=-2:LRA=7,aresample=48000','-ac','1',w],check=True)
        x['heard']=stt(w)
    n=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',w]))
    x['start']=round(t,3); x['end']=round(t+n,3); t+=n+x['pause_after_ms']/1000
json.dump(d,open('script.json','w'),ensure_ascii=False,indent=1)
for x in d: print(x['id'],x['beat'],x['start'],x['end'],'|',x['tts'],'|',x.get('heard'),'|',x['caption'])
print('total',t)
