// 해 위치(NOAA 근사식)와 하늘 돔.
import * as THREE from 'three';
const R = Math.PI / 180;
/** 한국 표준시(KST, 동경 135도) 기준 해 고도·방위. 방위는 북 0 → 동 90 → 남 180. 대기굴절 무시(지평선에서 약 0.6도 차이) */
export function sunAt({ lat = 37.5, lon = 127.5, date, hour }) {
  const [Y, M, D] = date.split('-').map(Number), jd = Date.UTC(Y, M - 1, D) / 864e5 + 2440587.5 + (hour - 9) / 24, T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * 36000.76983) % 360, A = 357.52911 + 35999.05029 * T, e = .016708634 - .000042037 * T, C = (1.914602 - .004817 * T) * Math.sin(A * R) + .019993 * Math.sin(2 * A * R) + .000289 * Math.sin(3 * A * R), om = 125.04 - 1934.136 * T, lam = L0 + C - .00569 - .00478 * Math.sin(om * R), ep = 23.43929 - .0130042 * T + .00256 * Math.cos(om * R), dec = Math.asin(Math.sin(ep * R) * Math.sin(lam * R));
  const y = Math.tan(ep / 2 * R) ** 2, eot = 4 / R * (y * Math.sin(2 * L0 * R) - 2 * e * Math.sin(A * R) + 4 * e * y * Math.sin(A * R) * Math.cos(2 * L0 * R) - .5 * y * y * Math.sin(4 * L0 * R) - 1.25 * e * e * Math.sin(2 * A * R));
  const ha = ((hour * 60 + eot + 4 * lon - 540) / 4 - 180) * R, la = lat * R, alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha)), az = Math.atan2(-Math.cos(dec) * Math.sin(ha), Math.sin(dec) * Math.cos(la) - Math.cos(dec) * Math.sin(la) * Math.cos(ha));
  const h0 = Math.acos(Math.max(-1, Math.min(1, (Math.sin(-.833 * R) - Math.sin(la) * Math.sin(dec)) / (Math.cos(la) * Math.cos(dec))))) / R / 15, noon = (720 - 4 * lon - eot + 540) / 60;
  return { alt: alt / R, az: (az / R + 360) % 360, rise: noon - h0, set: noon + h0, noon };
}
/** 진북 기준 방위 → 도면 좌표 단위벡터[x,y]. north=진북이 도면 위쪽에서 시계방향으로 돌아간 각 */
export const azToPlan = (az, north) => { const a = (az + north) * R; return [Math.sin(a), -Math.cos(a)]; };

const VS = 'varying vec3 vD; void main(){ vD = (modelMatrix*vec4(position,0.)).xyz; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position = p.xyww; }';
const FS = `varying vec3 vD; uniform vec3 sun, top, low, ground, glow; uniform float cloud;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.; a*=.5; } return s; }
void main(){ vec3 d=normalize(vD); float y=max(d.y,0.); vec3 c=mix(low,top,pow(y,.55)); float s=max(dot(d,sun),0.); c+=glow*(pow(s,6.)*.18+pow(s,60.)*.35);
 if(d.y>.02){ vec2 p=d.xz/(d.y+.12)*1.5; float k=smoothstep(.52,.86,fbm(p+3.))*cloud*smoothstep(.02,.3,d.y); c=mix(c,vec3(1.)*max(low.r,.05)*1.12+glow*.12,k*.75); }
 c=mix(c,ground,smoothstep(0.,-.12,d.y)); c+=glow*smoothstep(.9994,.9998,dot(d,sun))*6.; gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function makeSky() { const C = () => ({ value: new THREE.Color() }), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, vertexShader: VS, fragmentShader: FS, uniforms: { sun: { value: new THREE.Vector3(0, 1, 0) }, top: C(), low: C(), ground: C(), glow: C(), cloud: { value: .8 } } }), o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); o.frustumCulled = false; o.renderOrder = -10; return o; }
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
/** 해 높이에 맞춰 하늘·햇빛·안개 색을 정한다 */
export function light(sky, sun, hemi, fog, dir, alt) {
  const u = sky.material.uniforms, day = Math.max(0, Math.min(1, (alt + 2) / 14)), lo = 1 - Math.max(0, Math.min(1, alt / 25)), night = Math.max(0, Math.min(1, -alt / 8));
  u.sun.value.copy(dir); u.top.value.copy(mix('#22355f', '#3b80cc', day)); u.low.value.copy(mix(mix('#cfe0ea', '#f3c79a', lo * .9), '#50628c', night)); if (alt < 0) u.low.value.lerp(new THREE.Color('#d98a6a'), Math.max(0, 1 + alt / 7) * .3); u.ground.value.copy(mix('#4a5268', '#c3cbb9', day)); u.glow.value.copy(mix('#fff3d8', '#ffa45c', lo)).multiplyScalar(alt > -6 ? .35 + .65 * day : 0); u.cloud.value = .35 + .5 * day;
  sun.color.copy(mix('#fff0d6', '#ffab66', lo * lo)); sun.intensity = alt <= 0 ? 0 : 4.6 * Math.min(1, .25 + alt / 14); hemi.color.copy(u.low.value).lerp(new THREE.Color(day > .3 ? '#fff3e0' : '#8ea3d6'), .55); hemi.groundColor.copy(mix('#56607a', '#cfc4b2', day)); hemi.intensity = .85 - .22 * day; fog.color.copy(u.low.value); return { day, night };
}
