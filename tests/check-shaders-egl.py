import ctypes as C, os
from pathlib import Path
os.environ['EGL_PLATFORM']='surfaceless'
E=C.CDLL('libEGL.so.1'); G=C.CDLL('libGLESv2.so.2')
p=C.c_void_p; i=C.c_int; u=C.c_uint
def fn(lib,name,rt,args):
 f=getattr(lib,name); f.restype=rt; f.argtypes=args;return f
d=fn(E,'eglGetDisplay',p,[p])(None)
major=i();minor=i()
assert fn(E,'eglInitialize',u,[p,C.POINTER(i),C.POINTER(i)])(d,C.byref(major),C.byref(minor)), 'EGL initialize'
assert fn(E,'eglBindAPI',u,[u])(0x30A0)
attrs=(i*9)(0x3033,1,0x3040,4,0x3024,8,0x3023,8,0x3038)
cfg=p();n=i()
assert fn(E,'eglChooseConfig',u,[p,C.POINTER(i),C.POINTER(p),i,C.POINTER(i)])(d,attrs,C.byref(cfg),1,C.byref(n)) and n.value
surface=fn(E,'eglCreatePbufferSurface',p,[p,p,C.POINTER(i)])(d,cfg,(i*5)(0x3057,32,0x3056,32,0x3038))
ctx=fn(E,'eglCreateContext',p,[p,p,p,C.POINTER(i)])(d,cfg,None,(i*3)(0x3098,2,0x3038))
assert ctx and surface and fn(E,'eglMakeCurrent',u,[p,p,p,p])(d,surface,surface,ctx)
create=fn(G,'glCreateShader',u,[u]); source=fn(G,'glShaderSource',None,[u,i,C.POINTER(C.c_char_p),C.POINTER(i)]); compile=fn(G,'glCompileShader',None,[u]); get=fn(G,'glGetShaderiv',None,[u,u,C.POINTER(i)]); log=fn(G,'glGetShaderInfoLog',None,[u,i,C.POINTER(i),C.c_char_p])
def shader(kind,src,name):
 h=create(kind);b=C.c_char_p(src.encode());source(h,1,C.byref(b),None);compile(h);ok=i();get(h,0x8B81,C.byref(ok))
 if not ok.value:
  buf=C.create_string_buffer(16384);log(h,len(buf),None,buf);raise Exception(name+': '+buf.value.decode())
 return h
vs=shader(0x8B31,'precision highp float;attribute vec3 position;attribute vec2 uv;\n'+Path('src/shaders/flow/pass.vert.glsl').read_text(),'vertex')
programs={}
for f in sorted(Path('src/shaders/flow').glob('*.frag.glsl')):
 fs=shader(0x8B30,'precision highp float;\n'+f.read_text(),f.name)
 prog=fn(G,'glCreateProgram',u,[])()
 attach=fn(G,'glAttachShader',None,[u,u]);attach(prog,vs);attach(prog,fs)
 fn(G,'glLinkProgram',None,[u])(prog);ok=i();fn(G,'glGetProgramiv',None,[u,u,C.POINTER(i)])(prog,0x8B82,C.byref(ok))
 if not ok.value:
  buf=C.create_string_buffer(16384);fn(G,'glGetProgramInfoLog',None,[u,i,C.POINTER(i),C.c_char_p])(prog,len(buf),None,buf);raise Exception(f.name+': '+buf.value.decode())
 programs[f.stem.split('.')[0]]=prog
 print(f.name,'compiled and linked (OpenGL ES 2)')

# Render small deterministic input textures on actual GLES2 shaders.
import math
S=32
gl=lambda name,rt,args:fn(G,name,rt,args)
texgen=gl('glGenTextures',None,[i,C.POINTER(u)])
bindtex=gl('glBindTexture',None,[u,u])
texparam=gl('glTexParameteri',None,[u,u,i])
teximage=gl('glTexImage2D',None,[u,i,i,i,i,i,u,u,p])
def texture(pixels=None):
 t=u();texgen(1,C.byref(t));bindtex(0x0DE1,t)
 for key,val in [(0x2801,0x2600),(0x2800,0x2600),(0x2802,0x812F),(0x2803,0x812F)]:texparam(0x0DE1,key,val)
 data=(C.c_ubyte*len(pixels))(*pixels) if pixels is not None else None
 teximage(0x0DE1,0,0x1908,S,S,0,0x1908,0x1401,data)
 return t.value
fbo=u();gl('glGenFramebuffers',None,[i,C.POINTER(u)])(1,C.byref(fbo))
gl('glBindFramebuffer',None,[u,u])(0x8D40,fbo)
positions=(C.c_float*8)(-1,-1,1,-1,-1,1,1,1)
uvs=(C.c_float*8)(0,0,1,0,0,1,1,1)
def render(program,textures,uniforms):
 dest=texture()
 gl('glFramebufferTexture2D',None,[u,u,u,u,i])(0x8D40,0x8CE0,0x0DE1,dest,0)
 assert gl('glCheckFramebufferStatus',u,[u])(0x8D40)==0x8CD5
 gl('glViewport',None,[i,i,i,i])(0,0,S,S)
 gl('glUseProgram',None,[u])(program)
 loc=gl('glGetUniformLocation',i,[u,C.c_char_p])
 for idx,(name,tex) in enumerate(textures.items()):
  gl('glActiveTexture',None,[u])(0x84C0+idx);bindtex(0x0DE1,tex)
  gl('glUniform1i',None,[i,i])(loc(program,name.encode()),idx)
 for name,val in uniforms.items():
  n=loc(program,name.encode())
  if isinstance(val,tuple):gl('glUniform2f',None,[i,C.c_float,C.c_float])(n,*val)
  else:gl('glUniform1f',None,[i,C.c_float])(n,val)
 attrib=gl('glGetAttribLocation',i,[u,C.c_char_p])
 for name,data in [('position',positions),('uv',uvs)]:
  index=attrib(program,name.encode())
  if index>=0:
   gl('glEnableVertexAttribArray',None,[u])(index)
   gl('glVertexAttribPointer',None,[u,i,u,C.c_ubyte,i,p])(index,2,0x1406,0,0,data)
 gl('glDrawArrays',None,[u,i,i])(5,0,4)
 arr=(C.c_ubyte*(S*S*4))()
 gl('glReadPixels',None,[i,i,i,i,u,u,p])(0,0,S,S,0x1908,0x1401,arr)
 assert gl('glGetError',u,[])()==0
 return dest,bytes(arr)
def rgba(fn):
 out=[]
 for y in range(S):
  for x in range(S):out.extend(fn(x,y))
 return out
def at(arr,x,y):
 return tuple(arr[(y*S+x)*4:(y*S+x+1)*4])
def gray(v):return (v,v,v,255)
texel=(1/S,1/S)
uniforms={'texel':texel,'useEdges':1,'edgeGain':1.5}
_,flat=render(programs['capture'],{'cameraMap':texture(rgba(lambda x,y:gray(128)))},uniforms)
assert max(flat[::4])==0,'flat field should have zero edges'
_,step=render(programs['capture'],{'cameraMap':texture(rgba(lambda x,y:gray(0 if x<16 else 255)))},uniforms)
assert at(step,15,16)[0]>200 and at(step,5,16)[0]==0,'Sobel detects vertical edge'
def pattern(x,y):
 return gray(round(128+45*math.sin(x*.55)+35*math.sin(y*.42)+26*math.sin((x+y)*.37)))
prev,_=render(programs['capture'],{'cameraMap':texture(rgba(pattern))},uniforms)
curr,_=render(programs['capture'],{'cameraMap':texture(rgba(lambda x,y:pattern(x-1,y)))},uniforms)
flow_uniforms={'texel':texel,'sensitivity':1,'noiseFloor':0.001,'valid':1}
_,static_flow=render(programs['optical'],{'currentFrame':prev,'previousFrame':prev},flow_uniforms)
assert at(static_flow,16,16)==(128,128,0,0),'stationary input has exact zero motion'
_,motion=render(programs['optical'],{'currentFrame':curr,'previousFrame':prev},flow_uniforms)
vectors=[at(motion,x,y) for x in range(5,27) for y in range(5,27)]
moving=[v for v in vectors if v[2]>5]
assert len(moving)>100,'moving outline should produce a vector field'
assert sum(v[0]-128 for v in moving)/len(moving)>3,'moving outline should point right'
print('Sobel and Lucas–Kanade: flat, stationary and translated inputs passed.')

def packed(t):
 q=round(max(0,min(1,t))*65535)
 return (q>>8,q&255,0,255)
def unpack(v):return (v[0]*256+v[1])/65535
old=texture(rgba(lambda x,y:packed(1 if (x,y)==(10,15) else 0)))
# Encode +2 pixels per video frame.
flow=texture(rgba(lambda x,y:(160,128,128,255)))
temp_uniforms={'texel':texel,'dt':1/30,'heating':0,'cooling':0,'diffusion':0,'activeFlow':1,'reset':0,'advectionStrength':1,'frameInterval':1/30}
_,advection=render(programs['temperature'],{'oldHeat':old,'flow':flow},temp_uniforms)
assert unpack(at(advection,12,15))>0.95,'heat must move right by two pixels'
assert unpack(at(advection,10,15))<0.05,'original heat should be transported'
_,normal=render(programs['temperature'],{'oldHeat':old,'flow':flow},{**temp_uniforms,'advectionStrength':0})
assert unpack(at(normal,10,15))>.99 and unpack(at(normal,12,15))==0,'normal heat mode must not advect'
_,cleared=render(programs['temperature'],{'oldHeat':old,'flow':flow},{**temp_uniforms,'reset':1})
assert max(cleared[::4])==0 and max(cleared[1::4])==0,'reset clears heat'
print('Advection: transported, non-transported, and cleared heat passed.')

# The display hue follows the reflected horizontal vector without changing heat.
flow_r=texture(rgba(lambda x,y:(190,128,255,255)))
_,direct=render(programs['display'],{'map':flow_r},{'heatMode':0,'flowActive':1,'mirrorHorizontal':0})
_,mirror=render(programs['display'],{'map':flow_r},{'heatMode':0,'flowActive':1,'mirrorHorizontal':1})
assert at(direct,15,15)[0]>240 and at(direct,15,15)[1]<10
assert at(mirror,15,15)[0]<10 and at(mirror,15,15)[1]>240 and at(mirror,15,15)[2]>240
_,heat_direct=render(programs['display'],{'map':old},{'heatMode':1,'flowActive':1,'mirrorHorizontal':0})
_,heat_mirror=render(programs['display'],{'map':old},{'heatMode':1,'flowActive':1,'mirrorHorizontal':1})
assert heat_direct==heat_mirror
print('Mirror: reflected optical flow hue and unchanged heat palette passed.')

# Thermal viscosity is a separate shader. With no diffusion or cooling, varying
# mobility changes only the backtrace, never the heat source.
viscosity_uniforms={**temp_uniforms,'meltRange':(0.25,0.75),'coldMobility':0,
                    'hotMobility':1,'mobilityExponent':2}
# Ramp puts all cold texels below freezing and all hot texels above melting.
cold=texture(rgba(lambda x,y:packed(0.05+x*0.004)))
hot=texture(rgba(lambda x,y:packed(0.8+x*0.004)))
_,cold_result=render(programs['viscosity'],{'oldHeat':cold,'flow':flow},viscosity_uniforms)
_,cold_plain=render(programs['temperature'],{'oldHeat':cold,'flow':flow},{**temp_uniforms,'advectionStrength':0})
assert cold_result==cold_plain,'zero cold mobility must immobilize cold heat'
_,hot_result=render(programs['viscosity'],{'oldHeat':hot,'flow':flow},viscosity_uniforms)
_,hot_plain=render(programs['temperature'],{'oldHeat':hot,'flow':flow},temp_uniforms)
assert hot_result==hot_plain,'unit hot mobility must reproduce normal advection'
# Destination at T=0.5; smoothstep=0.5, exponent 2 gives mobility=0.25.
ramp=texture(rgba(lambda x,y:packed(0.5+(x-16)*0.01)))
_,quarter=render(programs['viscosity'],{'oldHeat':ramp,'flow':flow},viscosity_uniforms)
_,half=render(programs['viscosity'],{'oldHeat':ramp,'flow':flow},{**viscosity_uniforms,'mobilityExponent':1})
assert abs(unpack(at(quarter,16,16))-0.495)<0.0005,'quarter-mobility backtrace'
assert abs(unpack(at(half,16,16))-0.49)<0.0005,'half-mobility backtrace'
_,reheated=render(programs['viscosity'],{'oldHeat':cold,'flow':flow},{**viscosity_uniforms,'heating':2})
assert unpack(at(reheated,16,16))>unpack(at(cold_result,16,16))+0.03,'body heats immobilized cold material'
_,no_flow=render(programs['viscosity'],{'oldHeat':hot,'flow':flow},{**viscosity_uniforms,'activeFlow':0})
_,still_hot=render(programs['temperature'],{'oldHeat':hot,'flow':flow},{**temp_uniforms,'advectionStrength':0})
assert no_flow==still_hot,'no motion must not transport heat'
_,collapsed_range=render(programs['viscosity'],{'oldHeat':hot,'flow':flow},{**viscosity_uniforms,'meltRange':(1,1)})
assert collapsed_range==still_hot,'collapsed melt range stays finite and behaves as a threshold'
print('Viscosity: cold lock, hot transport, curve, reheating, no motion and collapsed range passed.')

# Low-contrast one-pixel translation: old threshold suppressed all motion.
def dim(x,y):return gray(round(32+.3*(pattern(x,y)[0]-128)/4))
def capture_at(n,test):
 return render(programs['capture'],{'cameraMap':texture(rgba(lambda x,y:dim(x-n,y)))},
               {**uniforms,'testPattern':test,'offsetPixels':n})[0]
for test in (0,1):
 pair={'previousFrame':capture_at(0,test),'currentFrame':capture_at(1,test)}
 params={**flow_uniforms,'sensitivity':1.5,'noiseFloor':.006}
 target,data=render(programs['optical'],pair,params)
 count=sum(m>0 for m in data[2::4])
 assert count>60 and max(data[3::4])>0
 assert sum(r-128 for r in data[::4])>0
 print('Synthetic' if test else 'Dim',count,'moving pixels, positive horizontal velocity')
 for view in range(4):
  _,out=render(programs['display'],{'map':pair['currentFrame'] if view==1 else target},
               {'heatMode':0,'flowActive':1,'mirrorHorizontal':1,'debugView':view})
  assert max(out[1::4])>0 or max(out[0::4])>0
 _,invalid=render(programs['optical'],pair,{**params,'valid':0})
 assert max(invalid[2::4])==max(invalid[3::4])==0
