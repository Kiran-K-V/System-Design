import os,sys,json,subprocess
key=open(os.path.expanduser('~/.config/sarvam/env')).read().split('=',1)[1].strip()
def stt(f,model='saaras:v3',lang='ml-IN'):
    cfg=f'header = "api-subscription-key: {key}"\n'
    r=subprocess.run(['curl','-s','-K','-','https://api.sarvam.ai/speech-to-text','-F',f'file=@{f};type=audio/wav','--form-string',f'model={model}','--form-string',f'language_code={lang}'],input=cfg,capture_output=True,text=True)
    try: d=json.loads(r.stdout); return d.get('transcript',r.stdout[:300])
    except Exception: return r.stdout[:300]
if __name__=='__main__':
    for f in sys.argv[1:]: print(os.path.basename(f),'|',stt(f))
