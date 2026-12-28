uniform sampler2D map;
uniform vec2 flowTexel;
uniform float heatMode;
uniform float debugView;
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
  if(debugView>0.5){
    float level=debugView<1.5?v.r:(debugView<2.5?v.a*12.0:sqrt(v.b))*flowActive;
    gl_FragColor=vec4(vec3(min(level,1.0)),1.0);
    return;
  }
  if(heatMode>0.5){
    float t=dot(v.rg,vec2(65280.0,255.0))/65535.0;
    gl_FragColor=vec4(thermal(t),1.0);
    return;
  }
  // Average signed velocities before hue mapping. Opposing noise cancels.
  vec2 d=0.5*flowTexel;
  vec2 rg=0.25*(texture2D(map,vUv+d).rg+texture2D(map,vUv-d).rg
                +texture2D(map,vUv+vec2(d.x,-d.y)).rg
                +texture2D(map,vUv+vec2(-d.x,d.y)).rg);
  vec2 flow=(rg*255.0-128.0)/127.0;
  // Velocity encodes up to 8 pixels/frame. Full brightness starts at 4.
  float strength=min(2.0*length(flow),1.0);
  // The mirrored plane reverses horizontal motion in display coordinates.
  flow.x *= 1.0 - 2.0 * mirrorHorizontal;
  float angle=atan(flow.y,flow.x+0.000001)/6.2831853;
  vec3 color=hue(fract(angle+1.0))*sqrt(strength)*flowActive;
  gl_FragColor=vec4(color,1.0);
}
