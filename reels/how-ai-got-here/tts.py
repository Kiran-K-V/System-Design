import json,base64,sys,urllib.request,urllib.error,os
key=open(os.path.expanduser('~/.config/sarvam/env')).read().split('=',1)[1].strip()
def tts(text,speaker,model,out,pace=1.0,lang='ml-IN',**kw):
    b=json.dumps(dict(text=text,language_code=lang,target_language_code=lang,**kw,speaker=speaker,model=model,pace=pace,speech_sample_rate=48000)).encode()
    r=urllib.request.Request('https://api.sarvam.ai/text-to-speech',b,{'api-subscription-key':key,'Content-Type':'application/json'})
    try: d=json.load(urllib.request.urlopen(r,timeout=90))
    except urllib.error.HTTPError as e: print(speaker,e.code,e.read()[:300]); return False
    open(out,'wb').write(base64.b64decode(d['audios'][0])); return True
if __name__=='__main__':
    t='നിങ്ങളുടെ prompt-ൽ ഇരുനൂറ് വരി rules ഉണ്ടോ? എങ്കിൽ ഒരു കാര്യം അറിയണം. AI ലോകം ഈ തെറ്റ് പണ്ടേ ചെയ്തതാണ്.'
    print('chars',len(t))
    for s,m in [('anagha_ml_companion','bulbul:v4-flash'),('midhun_ml_companion','bulbul:v4-flash'),('nimisha_ml_companion','bulbul:v4-flash'),('sreejith_ml_customer','bulbul:v4-flash'),('shubh','bulbul:v3'),('pooja','bulbul:v3')]:
        o=f'{sys.argv[1]}/{s}.wav'
        if tts(t,s,m,o): print(s,os.popen(f'ffprobe -v error -show_entries format=duration -show_entries stream=sample_rate -of csv=p=0 {o}').read().split())
