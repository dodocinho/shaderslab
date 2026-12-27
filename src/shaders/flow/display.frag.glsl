uniform sampler2D map;
uniform float heatMode;
uniform float flowActive;
uniform float mirrorHorizontal;
varying vec2 vUv;
vec3 hue(float h) {
  return clamp(abs(mod(h*6.0+vec3(0.0,4.0,2.0),6.0)-3.0)-1.0,0.0,1.0);
}
vec3 thermal(float h) {
  vec3 c=mix(vec3(0.0),vec3(0.54,0.035,0.13),smoothstep(0.0,0.28,h));
  c=mix(c,vec3(1.0,0.14,0.025),smoothstep(0.25,0.58,h));
  c=mix(c,vec3(1.0,0.72,0.03),smoothstep(0.55,0.82,h));
  return mix(c,vec3(1.0,0.98,0.83),smoothstep(0.8,1.0,h));
}
void main(){
  vec4 v=texture2D(map,vUv);
  vec2 flow=(v.rg*255.0-128.0)/127.0;
  // The mirrored plane reverses horizontal motion in display coordinates.
  flow.x *= 1.0 - 2.0 * mirrorHorizontal;
  float angle=atan(flow.y,flow.x+0.000001)/6.2831853;
  vec3 color=hue(fract(angle+1.0))*v.b*flowActive;
  float t=dot(v.rg,vec2(65280.0,255.0))/65535.0;
  gl_FragColor=vec4(mix(color,thermal(t),heatMode),1.0);
}
