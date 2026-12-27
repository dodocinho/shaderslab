// Preprocess every decoded camera frame before comparing it with the previous one.
uniform sampler2D cameraMap;
uniform vec2 texel;
uniform float useEdges;
uniform float edgeGain;
varying vec2 vUv;
float luminance(vec2 p) {
  return dot(texture2D(cameraMap,p).rgb,vec3(0.299,0.587,0.114));
}
void main() {
  float l=luminance(vUv);
  if(useEdges>0.5){
    // Sobel: use the magnitude of the spatial intensity gradient.
    float tl=luminance(vUv+texel*vec2(-1.0,1.0));
    float t =luminance(vUv+texel*vec2( 0.0,1.0));
    float tr=luminance(vUv+texel*vec2( 1.0,1.0));
    float ml=luminance(vUv+texel*vec2(-1.0,0.0));
    float mr=luminance(vUv+texel*vec2( 1.0,0.0));
    float bl=luminance(vUv+texel*vec2(-1.0,-1.0));
    float b =luminance(vUv+texel*vec2( 0.0,-1.0));
    float br=luminance(vUv+texel*vec2( 1.0,-1.0));
    vec2 gradient=vec2(tr+2.0*mr+br-tl-2.0*ml-bl,
                       tl+2.0*t+tr-bl-2.0*b-br);
    l=clamp(length(gradient)*0.25*edgeGain,0.0,1.0);
  }
  gl_FragColor=vec4(l,l,l,1.0);
}
