// Temperature-dependent mobility: semi-Lagrangian heat transport.
// This is an artistic approximation, not a momentum/viscosity solver.
uniform sampler2D oldHeat;
uniform sampler2D flow;
uniform vec2 texel;
uniform float dt;
uniform float heating;
uniform float cooling;
uniform float diffusion;
uniform float activeFlow;
uniform float reset;
uniform float advectionStrength;
uniform float frameInterval;
uniform vec2 meltRange;
uniform float coldMobility;
uniform float hotMobility;
uniform float mobilityExponent;
varying vec2 vUv;
float decode(vec2 rg) { return dot(rg,vec2(65280.0,255.0))/65535.0; }
float sampleHeat(vec2 uv) { return decode(texture2D(oldHeat,uv).rg); }
vec2 encode(float h) {
  float q=floor(clamp(h,0.0,1.0)*65535.0+0.5);
  return vec2(floor(q/256.0),mod(q,256.0))/255.0;
}
// Manual bilinear interpolation for nearest-filtered heat texture.
float sampleHeatLinear(vec2 uv) {
  vec2 coord=uv/texel-0.5;
  vec2 base=floor(coord);
  vec2 f=fract(coord);
  vec2 p=(base+0.5)*texel;
  float a=sampleHeat(p);
  float b=sampleHeat(p+vec2(texel.x,0.0));
  float c=sampleHeat(p+vec2(0.0,texel.y));
  float d=sampleHeat(p+texel);
  return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);
}
void main(){
  // Reset must not sample either stale or newly allocated state.
  if(reset>0.5){gl_FragColor=vec4(0.0,0.0,0.0,1.0);return;}
  vec4 f=texture2D(flow,vUv);
  float m=f.b*activeFlow;
  vec2 back=vUv;
  if(advectionStrength>0.0 && m>0.0){
    // RG stores displacement in simulation pixels per video frame.
    vec2 pixels=(f.rg*255.0-128.0)/127.0*8.0;
    vec2 velocity=pixels*texel/max(frameInterval,0.00833333);
    // Evaluate mobility at the destination using the previous heat field.
    // A zero-width transition remains well-defined, even at T=0 or T=1.
    float low=clamp(min(meltRange.x,meltRange.y),0.0,0.9999);
    float high=clamp(max(meltRange.x,meltRange.y),low+0.0001,1.0);
    float liquid=pow(smoothstep(low,high,sampleHeat(vUv)),max(mobilityExponent,0.01));
    float mobility=mix(coldMobility,hotMobility,liquid);
    back=clamp(vUv-velocity*dt*advectionStrength*activeFlow*mobility,
      texel*0.5,1.0-texel*0.5);
  }
  // Backtrace the scalar field; diffusion then operates around that position.
  float t;
  float lap;
  if(advectionStrength>0.0){
    t=sampleHeatLinear(back);
    lap=sampleHeatLinear(back+vec2(texel.x,0.0))+sampleHeatLinear(back-vec2(texel.x,0.0))
      +sampleHeatLinear(back+vec2(0.0,texel.y))+sampleHeatLinear(back-vec2(0.0,texel.y))-4.0*t;
  }else{
    t=sampleHeat(vUv);
    lap=sampleHeat(vUv+vec2(texel.x,0.0))+sampleHeat(vUv-vec2(texel.x,0.0))
      +sampleHeat(vUv+vec2(0.0,texel.y))+sampleHeat(vUv-vec2(0.0,texel.y))-4.0*t;
  }
  float next=(t+min(diffusion*dt,0.24)*lap)*exp(-cooling*dt)+heating*m*dt;
  gl_FragColor=vec4(encode(next),0.0,1.0);
}
