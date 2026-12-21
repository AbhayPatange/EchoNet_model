import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { MeshSurfaceSampler } from "three/examples/jsm/math/MeshSurfaceSampler.js";

import type { Inspection } from "./landmarks";
export function Particles({geometry, settings, phase, contraction, intro, plane}:{
  geometry:T.BufferGeometry; settings:Inspection; phase:React.MutableRefObject<number>;
  contraction:React.MutableRefObject<number>; intro:boolean; plane:T.Plane;
}) {
  const points=useMemo(()=>{
    const sampler=new MeshSurfaceSampler(new T.Mesh(geometry)).build();
    const attr=new T.BufferAttribute(new Float32Array(45000*3),3);
    const p=new T.Vector3();
    for(let i=0;i<attr.count;i++){
      sampler.sample(p);
      p.multiplyScalar(i%4 ? .995 : .52+Math.random()*.46);
      attr.setXYZ(i,p.x,p.y,p.z);
    }
    const g=new T.BufferGeometry();
    g.setAttribute("position",attr);
    return g;
  },[geometry]);
  const u=useMemo(()=>({tint:{value:new T.Color()},beat:{value:0},phase:{value:0},burst:{value:0},assemble:{value:1},strength:{value:1},depth:{value:1}}),[]);
  const start=useRef(performance.now());
  const wasIntro=useRef(false);
  useFrame(()=>{
    const now=performance.now();
    if(intro&&!wasIntro.current) start.current=now;
    wasIntro.current=intro;
    u.strength.value=intro?1.35:settings.mode==="Crystal"?.19:1;
    u.tint.value.set(settings.color);
    u.beat.value=contraction.current;
    u.phase.value=phase.current;
    u.depth.value=plane.constant;
    u.burst.value=(now-settings.pulse.current)/650;
    u.assemble.value=intro ? Math.min(1,(now-start.current)/2600) : 1;
  });
  return <points geometry={points} frustumCulled={false}>
    <shaderMaterial transparent blending={T.AdditiveBlending} depthWrite={false} uniforms={u}
      vertexShader={`
        uniform float beat,phase,assemble,burst,depth;
        varying float glow;
        void main(){
          vec3 p=position;
          float h=fract(sin(dot(p.xy,vec2(44.1,95.3)))*12753.);
          float a=smoothstep(.18,.98,assemble);
          float angle=(1.-a)*(5.+h*3.);
          float d=sin(min(assemble*3.14159,3.14159));
          p.xy=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xy;
          p=p*(a+.018)+d*d*vec3(sin(angle),cos(angle),h-.5)*h*1.5;
          float k=beat*(1.-smoothstep(-.53,.18,p.y));
          p.xz*=1.-.14*k;
          p.y+=(.16-p.y)*.095*k;
          vec4 world=modelMatrix*vec4(p,1.);
          glow=(.18+h*.42+.6*exp(-80.*pow(abs(p.y-.55+phase*1.8),2.))+
            1.3*exp(-100.*pow(abs(length(p)-burst*1.4),2.)))*step(world.z,depth);
          gl_Position=projectionMatrix*viewMatrix*world;
          gl_PointSize=1.35+1.35*h;
        }`}
      fragmentShader={`
        uniform vec3 tint; uniform float strength;
        varying float glow;
        void main(){
          float edge=1.-smoothstep(.2,.5,length(gl_PointCoord-.5));
          gl_FragColor=vec4(mix(tint,vec3(.62,.89,1.),.34),edge*glow*strength);
        }`}/>
  </points>;
}

export function Flow({phase,plane}:{phase:React.MutableRefObject<number>;plane:T.Plane}) {
  const path=useMemo(()=>new T.CatmullRomCurve3([
    [.23,.31,-.22],[.12,.04,-.08],[.12,-.38,.03],[.29,-.66,.04],
    [.38,-.4,-.04],[.22,-.03,.01],[.03,.39,.04],[.12,.68,-.08]
  ].map(v=>new T.Vector3(...v))).getSpacedPoints(600),[]);
  const positions=useMemo(()=>new T.BufferAttribute(new Float32Array(1200),3),[]);
  useFrame(()=>{
    const t=phase.current;
    const advance=t-.105*Math.sin((t-.74)*Math.PI*2);
    for(let i=0;i<400;i++){
      const u=(Math.floor(i/20)/20+advance+(i%20)*.0015+1)%1;
      const p=path[Math.floor(u*600)], angle=i*2.4+u*12;
      const r=.004+.004*(i%8);
      positions.setXYZ(i,p.x+r*Math.sin(angle),p.y,p.z+r*Math.cos(angle));
    }
    positions.needsUpdate=true;
  });
  return <points frustumCulled={false} renderOrder={3}>
    <bufferGeometry><primitive attach="attributes-position" object={positions}/></bufferGeometry>
    <pointsMaterial clippingPlanes={[plane]} color="#68d8ff" size={.032} transparent opacity={.83} depthWrite={false} blending={T.AdditiveBlending}/>
  </points>;
}
