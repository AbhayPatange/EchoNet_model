import { rearVessels } from "./rearVessels";
import { Html } from "@react-three/drei";
import { Flow, Particles } from "./Inspection";
import { landmarks, type Inspection } from "./landmarks";
import React, { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useReducedMotion } from "../../hooks/useReducedMotion";

import { useGLTF } from "@react-three/drei";
import * as THREE from "three";

interface ParticleHeartProps {
  introActive?: boolean;
  reset: React.MutableRefObject<boolean>;
  pause: React.MutableRefObject<number>;
  settings: Inspection;
  onReady: (ready: boolean) => void;
}

// Cut planes measured on the normalized heart.glb: center, outward axis, radius.
// Recess the cap interior while retaining the original lip and continuous UVs.
function detailVessels(geometry: THREE.BufferGeometry) {
  const position = geometry.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3);
  const offset = new THREE.Vector3();
  const point = new THREE.Vector3();
  for (const [x, y, z, nx, ny, nz, radius] of [
    [0.63, 0.432, -0.001, 0.82, -0.29, -0.49, 0.074],
    [0.421, 0.594, -0.484, 0.53, -0.37, -0.76, 0.095],
    [-0.387, 0.912, 0.199, -0.52, 0.61, 0.6, 0.072],
    [0.118, 0.991, -0.088, -0.26, 0.96, -0.06, 0.03],
    [0.306, 0.982, -0.246, 0.27, 0.95, -0.16, 0.03],
    [0.404, 0.921, -0.42, 0.28, 0.85, -0.44, 0.029],
    [-0.373, 0.87, -0.088, -0.72, 0.5, 0.49, 0.038],
    [0.288, 0.318, -0.537, 0.08, 0.14, -0.98, 0.044],
    [-0.296, 0.214, -0.537, -0.12, 0.14, -0.98, 0.072],
  ]) {
    const center = new THREE.Vector3(x, y, z);
    const axis = new THREE.Vector3(nx, ny, nz).normalize();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      offset.subVectors(point, center);
      const depth = offset.dot(axis);
      if (Math.abs(depth) > radius * 0.38) continue;
      const r = offset.addScaledVector(axis, -depth).length() / radius;
      if (r >= 1) continue;
      const inside = 1 - THREE.MathUtils.smoothstep(r, 0.48, 0.98);
      point.addScaledVector(axis, -inside * radius * 0.32);
      position.setXYZ(i, point.x, point.y, point.z);
      colors.setXYZ(i, 1 - 0.92 * inside, 1 - 0.97 * inside, 1 - 0.96 * inside);
    }
  }
  geometry.setAttribute("color", colors);
}

// Realistic Human Heart by neshallads, CC BY 4.0. The bundled GLB contains
// the source URL and credit. Deform a private copy so other views stay intact.
// Project illustrative branches onto the front surface, then use the same
// contraction targets as the parent mesh to keep them attached in orbit.
function surfaceBranches(shell: THREE.Mesh) {
  const ray=new THREE.Raycaster();
  const down=new THREE.Vector3(0,0,-1);
  return [
    [[.15,.22],[.12,.06],[.025,-.10],[.035,-.31],[.1,-.54],[.17,-.73]],
    [[.12,.06],[.24,.01],[.38,-.04],[.49,-.12]],
    [[.025,-.10],[-.08,-.18],[-.16,-.36],[-.26,-.44]],
    [[.035,-.31],[.18,-.38],[.31,-.53]],
    [[.1,-.54],[.045,-.62],[.06,-.72]],
    [[-.08,-.18],[-.21,-.2],[-.34,-.27]],
    [[.15,.22],[.01,.22],[-.14,.15],[-.29,.07],[-.44,-.05]]
  ].flatMap((nodes,i)=>{
    const curve=new THREE.CatmullRomCurve3(nodes.map(([x,y])=>new THREE.Vector3(x,y,2)));
    const samples=curve.getPoints(38).flatMap(p=>{
      ray.set(p,down);
      const hit=ray.intersectObject(shell,false)[0];
      if(!hit) return [];
      hit.point.z+=.004;
      return [hit.point];
    });
    if(samples.length<2)return [];
    const tube=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(samples),48,i===0?.006:.0035,6,false);
    addContractions(tube);
    return [tube];
  });
}

function prepareHeart(scene: THREE.Group) {
  const mesh = scene.getObjectByProperty("isMesh", true) as THREE.Mesh<
    THREE.BufferGeometry, THREE.MeshStandardMaterial
  >;
  mesh.updateWorldMatrix(true, false);
  const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld).center();
  const height = geometry.boundingBox!.getSize(new THREE.Vector3()).y;
  geometry.scale(2 / height, 2 / height, 2 / height);

  detailVessels(geometry);

  const vessels = rearVessels();
  const branches=surfaceBranches(new THREE.Mesh(geometry,mesh.material));
  addContractions(geometry);
  addContractions(vessels);
  const material = mesh.material.clone();
  material.vertexColors = true;
  material.metalness = 0;
  // Preserve the tissue texture and soften pinpoint highlights.
  material.roughnessMap = null;
  material.roughness = 0.57;
  material.normalScale.setScalar(0.86);

  return { geometry, material, vessels, branches, anchors: landmarks.map(({at}) => {
    const pos=geometry.getAttribute("position"), p=new THREE.Vector3(), goal=new THREE.Vector3(...at);
    let best=Infinity, index=0;
    for(let i=0;i<pos.count;i++){ const d=p.fromBufferAttribute(pos,i).distanceToSquared(goal); if(d<best){best=d;index=i;} }
    return index;
  }) };
}

function addContractions(geometry: THREE.BufferGeometry) {
  // Two independent poses. Keep the great vessels steady as the lower
  // muscle shortens and twists around the sloping base-to-apex axis.
  const rest = geometry.getAttribute("position");
  const ventricle = rest.clone();
  const atrium = rest.clone();
  const p = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < rest.count; i++) {
    p.fromBufferAttribute(rest, i);
    const y = p.y;
    const lower = 1 - THREE.MathUtils.smoothstep(y, -0.53, 0.18);
    const upper = Math.exp(-(((y - 0.13) / 0.24) ** 2));
    atrium.setXYZ(i, p.x * (1 - 0.055 * upper), y - 0.026 * upper, p.z * (1 - 0.07 * upper));
    const centerX = -0.29 * y;
    p.x -= centerX;
    p.applyAxisAngle(axis, 0.12 * lower);
    ventricle.setXYZ(i, centerX + p.x * (1 - 0.135 * lower),
      y + (0.16 - y) * 0.095 * lower, p.z * (1 - 0.15 * lower));
  }
  geometry.morphAttributes.position = [ventricle, atrium];
}

export const ParticleHeart: React.FC<ParticleHeartProps> = ({
  introActive, pause, reset, settings, onReady,
}) => {
  const { scene } = useGLTF("/models/heart-compact.glb","/models/draco/");
  const { geometry, material, vessels, branches, anchors } = useMemo(() => prepareHeart(scene), [scene]);
  const heart = useRef<THREE.Mesh>(null);
  const arteries=useRef<(THREE.Mesh|null)[]>([]);
  const ends = useRef<THREE.Mesh>(null);
  const size = useThree(state => state.size);
  const reduced = useReducedMotion();
  const plane=useMemo(()=>new THREE.Plane(new THREE.Vector3(0,0,-1),2),[]);
  const locked=useRef(false);
  const pins=useRef<(THREE.Group|null)[]>([]);
  const phaseRef=useRef(0), contraction=useRef(0);
  const cavity=useRef<THREE.Mesh>(null);
  const mode=introActive ? "Neural" : settings.mode;
  const turn = useRef(0);
  const speed = useRef(0);
  useEffect(() => {
    onReady(true);
    return () => {
      geometry.dispose();
      vessels.dispose();
      branches.forEach(g=>g.dispose());
      material.dispose();
    };
  }, [geometry, material, vessels, onReady]);

  useFrame(({ camera, pointer, clock }, dt) => {
    const model = heart.current!;
    const now = performance.now();
    if(!settings.pins) locked.current=false;
    const fixed=settings.pins && locked.current;
    const phase = fixed ? phaseRef.current : (phaseRef.current = reduced ? 0 : settings.beat()%1);
    const severity=(58-settings.ef)/30;
    plane.constant=settings.cut ? .85-settings.cut*.016 : 2;
    material.clippingPlanes=[plane];
    material.side=THREE.DoubleSide;
    const weights = model.morphTargetInfluences!;
    weights[0] = reduced ? 0 : THREE.MathUtils.smoothstep(phase, 0.12, 0.31) *
      (1 - THREE.MathUtils.smoothstep(phase, 0.37, 0.79));
    weights[1] = reduced ? 0 : Math.exp(-(((phase - 0.10) / 0.065) ** 2));
    weights[0] *= 1-.68*severity;
    contraction.current=weights[0];
    if(cavity.current) cavity.current.scale.set((.182+.03*severity)*(1-.26*weights[0]),.425-.045*weights[0],.19-.04*weights[0]);
    pins.current.forEach((g,i)=>{if(g)model.getVertexPosition(anchors[i],g.position);});
    // The vessel walls share the same deformation as their attachment points.
    const lips = ends.current!.morphTargetInfluences!;
    lips[0] = weights[0];
    lips[1] = weights[1];
    arteries.current.forEach(m=>{
      if(m?.morphTargetInfluences){m.morphTargetInfluences[0]=weights[0];m.morphTargetInfluences[1]=weights[1]}
    });
    model.rotation.z = -0.022 * weights[0] + 0.006 * weights[1];
    const fit = Math.min(1, 1.27 * size.width / size.height);
    model.scale.set(fit*(1+.045*severity),fit,fit*(1+.045*severity));
    if(!fixed) model.position.y = reduced ? 0 : Math.sin(clock.elapsedTime * 0.95) * 0.018 + 0.022 * weights[0];
    if (introActive || reduced || reset.current || settings.pins || settings.cut) {
      reset.current = false;
      model.rotation.y = -0.12;
      turn.current = 0;
      speed.current = 0;
    } else {
      speed.current = THREE.MathUtils.damp(speed.current, now > pause.current ? 0.145 : 0, 6, dt);
      turn.current += speed.current * Math.min(dt, 0.1);
    }
    const look = reduced || introActive || settings.pins || settings.cut || pause.current > now ? 0 : 0.075;
    const damp = THREE.MathUtils.damp;
    model.rotation.y = damp(model.rotation.y, turn.current - 0.12 + pointer.x * look, 7, dt);
    model.rotation.x = damp(model.rotation.x, pointer.y * look, 6, dt);
  });
  const edgeShader=useMemo(()=> (shader:THREE.WebGLProgramParametersWithUniforms)=>{
    shader.uniforms.planeDepth={get value(){return plane.constant}};
    shader.vertexShader="varying float worldDepth;\n"+shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\nworldDepth=(modelMatrix*vec4(transformed,1.)).z;");
    shader.fragmentShader="varying float worldDepth; uniform float planeDepth;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      float rim = pow(max(0.,1.0-abs(dot(normalize(vViewPosition),normal))),2.5);
      float cutEdge = 1.-smoothstep(.0,.016,abs(planeDepth-worldDepth));
      vec3 reflectDir=reflect(-normalize(vViewPosition),normal);
      float softbox=pow(max(0.,dot(reflectDir,normalize(vec3(-.7,.6,.45)))),12.);
      float strip=pow(max(0.,dot(normalize(reflectDir.xz),normalize(vec2(.88,.45)))),32.);
      outgoingLight+=vec3(.07,.45,.93)*rim*1.8+vec3(.24,.85,1.)*cutEdge*3.;
      #ifdef USE_TRANSMISSION
        outgoingLight+=vec3(.43,.82,1.)*(softbox*1.65+strip*.55);
      #endif
      #include <opaque_fragment>
    `);
  },[plane]);
  const glass=mode==="Crystal";
  const cloud=mode==="Neural";
  return (
    <mesh ref={heart} args={[geometry]}>
      {mode==="Tissue" ? <primitive object={material} attach="material"/> :
       glass ? <meshPhysicalMaterial onBeforeCompile={edgeShader} transmission={.85} ior={1.48} clearcoat={1} thickness={.12}
         roughness={.18} color="#94cafa" normalMap={material.normalMap} normalScale={new THREE.Vector2(.32,.32)}
         transparent depthWrite={false} opacity={.78} clippingPlanes={[plane]}/> :
       <meshBasicMaterial visible={!cloud} wireframe color={settings.color} transparent opacity={.135}
         depthWrite={false} clippingPlanes={[plane]}/>}
      <mesh ref={ends} args={[vessels]} visible={mode==="Tissue"}>
        <meshStandardMaterial vertexColors={mode==="Tissue"} color={mode==="Tissue"?"white":"#81dfff"}
          clippingPlanes={[plane]} roughness={.53} side={THREE.DoubleSide}/>
      </mesh>
      {(glass || introActive) && branches.map((g,i)=>
        <mesh key={i} args={[g]} ref={m=>{arteries.current[i]=m}}>
          <meshBasicMaterial color="#80e8ff" clippingPlanes={[plane]}/>
        </mesh>)}
      {(cloud || glass) && <Particles geometry={geometry} settings={settings} phase={phaseRef}
        contraction={contraction} intro={!!introActive} plane={plane}/>}
      {(glass || mode==="Flow" || settings.cut>0) && <Flow phase={phaseRef} plane={plane}/>}
      {settings.cut>0 && <mesh ref={cavity} position={[.21,-.34,-.035]} rotation-z={.22}>
        <sphereGeometry args={[1,64,48]}/>
        <meshStandardMaterial onBeforeCompile={edgeShader} color="#061422" emissive="#041327" side={THREE.BackSide} clippingPlanes={[plane]}/>
      </mesh>}
      {settings.pins && !introActive && landmarks.map(({name},i)=>
        <group key={name} ref={g=>{pins.current[i]=g}}>
          <Html center zIndexRange={[9,5]}>
            <button type="button" className="anatomy-pin" title={name} aria-label={name}
              onPointerEnter={()=>locked.current=true} onPointerLeave={()=>locked.current=false}
              aria-pressed={settings.focus===i} onPointerDown={e=>e.stopPropagation()}
              onClick={e=>{e.stopPropagation();settings.inspect(i)}}>{i+1}</button>
          </Html>
        </group>)}
    </mesh>
  );
};
