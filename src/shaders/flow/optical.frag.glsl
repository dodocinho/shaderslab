// Local least-squares Lucas–Kanade, in simulation pixels per video frame.
uniform sampler2D currentFrame;
uniform sampler2D previousFrame;
uniform vec2 texel;
uniform float sensitivity;
uniform float noiseFloor;
uniform float valid;
varying vec2 vUv;

float luma(sampler2D frame, vec2 p) { return texture2D(frame, p).r; }
void main() {
  float xx=0.0, xy=0.0, yy=0.0, xt=0.0, yt=0.0, energy=0.0;
  for(int j=-1;j<=1;j++){
    for(int i=-1;i<=1;i++){
      vec2 p=vUv+vec2(float(i),float(j))*texel*2.0;
      vec2 dx=vec2(texel.x,0.0), dy=vec2(0.0,texel.y);
      float gx=0.25*(luma(currentFrame,p+dx)-luma(currentFrame,p-dx)
                     +luma(previousFrame,p+dx)-luma(previousFrame,p-dx));
      float gy=0.25*(luma(currentFrame,p+dy)-luma(currentFrame,p-dy)
                     +luma(previousFrame,p+dy)-luma(previousFrame,p-dy));
      float gt=luma(currentFrame,p)-luma(previousFrame,p);
      xx+=gx*gx; xy+=gx*gy; yy+=gy*gy; xt+=gx*gt; yt+=gy*gt;
      energy+=abs(gt);
    }
  }
  // Tikhonov regularization and a continuous noise gate.
  float a=xx+0.0005, c=yy+0.0005, det=max(a*c-xy*xy,1e-8);
  vec2 v=vec2(xy*yt-c*xt,xy*xt-a*yt)/det;
  float gate=smoothstep(noiseFloor,noiseFloor+0.014,energy/9.0);
  v *= sensitivity*gate*valid;
  v *= min(1.0, 8.0/max(length(v),0.0001));
  float magnitude=clamp(length(v)/4.0,0.0,1.0);
  // RG = signed velocity encoded into [0,1]; B = normalized magnitude, A = mean absolute temporal difference before gating.
  // Encode exactly zero as byte 128; 0.5 would round to a small nonzero velocity.
  gl_FragColor=vec4((128.0+127.0*v/8.0)/255.0,magnitude,energy*valid/9.0);
}
