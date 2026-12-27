// Numerical sanity checks for the GLSL discretization, independent of WebGL.
import assert from 'node:assert/strict';
const encode=t=>{const q=Math.round(Math.min(1,Math.max(0,t))*65535);return [q>>8,q&255]};
const decode=([r,g])=>(r*256+g)/65535;
const step=(t,neighbors,m,dt=1/60,heating=2,cooling=.65,diffusion=3)=>
  decode(encode((t+Math.min(diffusion*dt,.24)*(neighbors.reduce((a,b)=>a+b,0)-4*t))*Math.exp(-cooling*dt)+heating*m*dt));
assert.equal(step(0,[0,0,0,0],0),0);
assert(step(0,[0,0,0,0],1)>0);
assert(step(.5,[.5,.5,.5,.5],0)<.5);
assert(step(0,[1,0,0,0],0)>0);
for(let i=0;i<=100;i++)assert(Math.abs(decode(encode(i/100))-i/100)<=1/65535);
let t=0;
for(let i=0;i<60;i++)t=step(t,[t,t,t,t],1);
assert(t>.9);
for(let i=0;i<600;i++)t=step(t,[t,t,t,t],0);
assert(t<.01);
console.log('Heat: diffusion, cooling, accumulation, and 16-bit storage checks passed.');
