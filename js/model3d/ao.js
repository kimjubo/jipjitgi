// 구석 그늘(앰비언트 오클루전): 벽과 땅, 처마 밑, 가구 아래처럼 빛이 덜 드는 구석을 어둡게 눌러 실물 모형처럼 보이게 한다.
// 장면은 화면에 그대로 그리고(색·단면 스텐실 유지), 깊이만 작은 그림으로 한 번 더 그려 곱하기로 덮는다.
import * as THREE from 'three';
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const AO = `varying vec2 vUv; uniform sampler2D tD; uniform mat4 inv; uniform vec2 px; uniform float rad, k, scale;
vec3 at(vec2 u){ vec4 p=inv*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.); return p.xyz/p.w; }
void main(){ float d=texture2D(tD,vUv).r; if(d>=.99999){ gl_FragColor=vec4(1.); return; }
 vec3 P=at(vUv), r=at(vUv+vec2(px.x,0.))-P, l=P-at(vUv-vec2(px.x,0.)), u=at(vUv+vec2(0.,px.y))-P, b=P-at(vUv-vec2(0.,px.y));
 vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(b.z)?u:b));
 vec2 q=floor(mod(gl_FragCoord.xy,4.)); float a0=(mod(q.x*5.+q.y*7.,16.)+.5)/16.*6.2832, R=min(rad*scale/-P.z,.22), s=0., r2=rad*rad;
 for(int i=0;i<14;i++){ float t=(float(i)+.5)/14., a=a0+float(i)*2.3999; vec2 o=vec2(cos(a)*px.x/px.y,sin(a))*R*t; vec3 v=at(vUv+o)-P; float vv=dot(v,v), f=max(1.-vv/r2,0.); s+=f*max(dot(v,n)-.012-.002*-P.z,0.)/(sqrt(vv)+.02); }
 float o=clamp(1.-s/14.*k,0.,1.); gl_FragColor=vec4(mix(o,1.,smoothstep(45.,90.,-P.z)),0.,0.,1.); }`;
const MIX = `varying vec2 vUv; uniform sampler2D tA, tD; uniform vec2 px; uniform mat4 inv;
float z(vec2 u){ vec4 p=inv*vec4(vec3(u,texture2D(tD,u).r)*2.-1.,1.); return -p.z/p.w; }
void main(){ float c=z(vUv), s=0., w=0.; for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec2 u=vUv+(vec2(float(x),float(y))-1.5)*px; float g=1.-smoothstep(.01,.03,abs(z(u)-c)/c)+.001; s+=texture2D(tA,u).r*g; w+=g; }
 float a=s/w; gl_FragColor=vec4(mix(vec3(.13,.12,.17),vec3(1.),a),1.); }`;
export class Shade {
  constructor(scale = .5) { this.k = scale; const dt = new THREE.DepthTexture(4, 4, THREE.UnsignedInt248Type); dt.format = THREE.DepthStencilFormat; dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.depth = new THREE.WebGLRenderTarget(4, 4, { stencilBuffer: true, depthTexture: dt }); this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.px = new THREE.Vector2(); this.inv = new THREE.Matrix4(); const u = o => ({ tD: { value: dt }, px: { value: this.px }, inv: { value: this.inv }, ...o }), m = o => new THREE.ShaderMaterial({ vertexShader: VS, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.mA = m({ fragmentShader: AO, uniforms: u({ rad: { value: 1 }, k: { value: 1 }, scale: { value: 1 } }) }); this.mB = m({ fragmentShader: MIX, uniforms: u({ tA: { value: this.ao.texture } }), transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mA); this.quad.frustumCulled = false; this.cam = new THREE.Camera(); this.sz = new THREE.Vector2(); }
  /** 이미 화면에 그린 장면 위에 덧칠한다 */
  render(r, scene, cam, { radius = 1, power = 1.9 } = {}) { r.getDrawingBufferSize(this.sz); const w = Math.max(4, Math.round(this.sz.x * this.k)), h = Math.max(4, Math.round(this.sz.y * this.k)); if (w !== this.depth.width || h !== this.depth.height) { this.depth.setSize(w, h); this.ao.setSize(w, h); this.px.set(1 / w, 1 / h); }
    this.inv.copy(cam.projectionMatrixInverse); const U = this.mA.uniforms; U.rad.value = radius; U.k.value = power; U.scale.value = cam.projectionMatrix.elements[5] / 2; const auto = r.autoClear;
    r.setRenderTarget(this.depth); r.render(scene, cam); this.quad.material = this.mA; r.setRenderTarget(this.ao); r.render(this.quad, this.cam); r.setRenderTarget(null); r.autoClear = false; this.quad.material = this.mB; r.render(this.quad, this.cam); r.autoClear = auto; }
  dispose() { this.depth.depthTexture.dispose(); this.depth.dispose(); this.ao.dispose(); this.mA.dispose(); this.mB.dispose(); this.quad.geometry.dispose(); }
}
