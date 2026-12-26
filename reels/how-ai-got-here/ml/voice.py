"""Lay the recorded lines on the clock in script.json -> audio/voice.wav (48 kHz mono)."""
import json,os,numpy as np
from scipy.io import wavfile
os.chdir(os.path.dirname(os.path.abspath(__file__)))
d=json.load(open('script.json')); SR=48000; DUR=93.0
o=np.zeros(int(DUR*SR))
for x in d:
    sr,w=wavfile.read(f"audio/lines/{x['id']}.wav"); assert sr==SR
    w=w.astype(float)/32768; n=int(.005*SR); w[:n]*=np.linspace(0,1,n); w[-n:]*=np.linspace(1,0,n)
    s=int(x['start']*SR); assert s+len(w)<=len(o),x['id']; o[s:s+len(w)]+=w
wavfile.write('audio/voice.wav',SR,(o*32767).astype(np.int16)); print('peak',abs(o).max())
