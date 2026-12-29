"""Drives a running Selmora through the tool Claude uses to see and control the screen. Run it inside Selmora (or a "root" container
with a headless labwc), as the user kit, on a desktop nobody is using: python3 screen.py"""
import subprocess,json,base64,os,time
os.environ.setdefault('XDG_RUNTIME_DIR', f'/run/user/{os.getuid()}')
p=subprocess.Popen(['/usr/lib/usbkit/screen'],stdin=-1,stdout=-1,text=True);n=0
def call(m,**k):
    global n;n+=1;p.stdin.write(json.dumps({'jsonrpc':'2.0','id':n,'method':m,'params':k})+'\n');p.stdin.flush();return json.loads(p.stdout.readline())
def tool(name,out,**a):
    t=time.time();r=call('tools/call',name=name,arguments=a);r=r.get('result',r)
    for c in r.get('content',[]):
        if c['type']=='text':print(out,c['text'])
        else:b=base64.b64decode(c['data']);open('/tmp/pic-'+out+'.jpg','wb').write(b);print(out,len(b),c['mimeType'],round(time.time()-t,1),'s')
    if r.get('isError'):print('ERROR')
print(call('initialize',protocolVersion='2025-06-18')['result']['serverInfo'],[t['name'] for t in call('tools/list')['result']['tools']])
S=lambda *s:list(s)
K=lambda t:{'do':'keys','text':t}
T=''.join(chr(c) for c in range(32,127) if chr(c)!="'")
tool('act','1',steps=[K('win+5'),K('win+t'),{'do':'wait','seconds':2},{'do':'type','text':"printf '%s' '"+T+"' > /tmp/typed\n"}])
print('typed right:',open('/tmp/typed').read()==T,repr(open('/tmp/typed').read()))
tool('act','odd',steps=[{'do':'type','text':'h\u00e9'}])
tool('act','2',steps=[K('win+space'),{'do':'wait','seconds':1},{'do':'type','text':'set'},K('esc'),{'do':'wait','seconds':1}])
os.makedirs(os.environ['HOME']+'/Pictures/Screenshots',exist_ok=True)
c0=len(os.listdir(os.environ['HOME']+'/Pictures/Screenshots'))
tool('act','3',steps=[K('win+shift+s'),{'do':'wait','seconds':1},K('esc'),{'do':'wait','seconds':1}])
print('Esc makes no picture:',len(os.listdir(os.environ['HOME']+'/Pictures/Screenshots'))==c0)
tool('act','4',steps=[K('win+shift+s'),{'do':'wait','seconds':1},{'do':'click','x':640,'y':300},{'do':'wait','seconds':1},K('print')])
print('click + Print make two:',len(os.listdir(os.environ['HOME']+'/Pictures/Screenshots'))-c0)
tool('act','5',steps=[K('win+i'),{'do':'wait','seconds':1},{'do':'scroll','x':340,'y':450,'amount':6}])
