// 上部の動き: 準結晶 → イジング模型 → 量子アニーリング
const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T,A,S,Q,L,B,H; uniform vec3 C; uniform sampler2D X; out vec4 o;
vec2 cell(vec2 p){vec2 r=vec2(1.,1.7320508),h=r*.5;vec2 a=mod(p,r)-h,b=mod(p-h,r)-h;return dot(a,a)<dot(b,b)?a:b;}
float hexd(vec2 c){vec2 q=abs(c);return max(dot(q,vec2(.5,.8660254)),q.x);}
vec2 honey(vec2 c,float w){vec2 q=abs(c);float e=.5-hexd(c);
 float d=min(length(q-vec2(0.,.5773503)),length(q-vec2(.5,.2886751)));
 return vec2(smoothstep(w*1.5,w*.3,e),exp(-d*d*70.));}
vec2 G(float a){return 7.2551975*vec2(cos(a),sin(a));}
vec4 site(ivec2 i){return texelFetch(X,((i%64)+64)%64,0);}
float hash(ivec2 i,float k){i=((i%64)+64)%64;return fract(sin(dot(vec3(i,k),vec3(12.99,78.23,37.72)))*43758.5453);}
void main(){
 vec2 f=gl_FragCoord.xy; f.y=R.y-f.y;
 vec2 p=(f-C.xy)/C.z;
 float base=1.+p.y*C.z/R.y*.55-p.x*C.z/R.x*.25; p/=max(base,.35);
 float w=1.15/C.z*max(1.,R.y/900.);
 vec3 col=vec3(0.);
 float d=length((f-C.xy)/R.y)*17.;
 float ring=.5+.5*sin(d*.75-T*.55), light=.42+.58*ring*ring, fade=exp(-d*d/110.);
 vec2 cp=cell(p), a=honey(cp,w);
 col+=(vec3(.62,.72,.86)*a.x*.34+vec3(.75,.86,1.)*a.y*.32)*L*light;
 if(B>.001){
  float c=cos(A),s=sin(A); vec2 b=honey(cell(mat2(c,-s,s,c)*p),w); b*=B;
  float g=0.,h=0.;
  for(int i=0;i<3;i++){float t=.5235988+1.0471976*float(i);
   g+=cos(dot(G(t)-G(t-A),p)); h+=cos(dot(G(t)-G(t+1.0471976-A),p));}
  float z=smoothstep(.2,.5235988,A), m=mix((g+1.5)/4.5,(g+h+3.)/9.,z); m=m*m*m;
  col+=(vec3(.24,.56,1.)*b.x*.62+vec3(.3,.62,1.)*b.y*.5+vec3(.95,.98,1.)*a.y*b.y*1.5)*light;
  col+=vec3(.05,.22,.62)*m*(.75+.5*ring)*B;
 }
 if(S>.001){
  vec2 n=p-cp; int j=int(round(n.y/.8660254)); ivec2 id=ivec2(int(round(n.x-.5*float(j))),j);
  vec4 v=site(id); float up=v.r;
  float phase=.5+.5*sin(T*2.1+6.2831853*hash(id,1.));
  up=mix(up,phase,H*Q);
  if(Q>.001){
   float an=atan(cp.y,cp.x)/1.0471976; int k=int(mod(round(an)+6.,6.));
   float ka=float(k)*1.0471976; vec2 e=vec2(cos(ka),sin(ka));
   float al=dot(cp,e), pr=abs(dot(cp,vec2(-e.y,e.x)));
   ivec2 ow=id; float u=al;
   if(k==2){ow=id+ivec2(-1,1);u=1.-al;} if(k==3){ow=id+ivec2(-1,0);u=1.-al;} if(k==4){ow=id+ivec2(0,-1);u=1.-al;}
   int kk=k%3; vec4 vo=site(ow); float J=kk==0?vo.g:(kk==1?vo.b:vo.a);
   float ln=smoothstep(w*1.6,w*.4,pr)*smoothstep(.17,.2,length(cp));
   float x=fract(T*.32+hash(ow,3.+float(kk))); float pu=exp(-(u-x)*(u-x)*70.)*exp(-pr*pr*900.);
   col+=Q*light*(ln*mix(vec3(.34,.38,.46),vec3(.16,.46,1.),J)*.75+pu*vec3(.7,.86,1.)*(.25+.75*H));
  }
  float ds=mix(hexd(cp),length(cp),Q), r=mix(.455,.165,Q), aa=max(w,mix(.025,.012,Q));
  float body=smoothstep(r+aa,r-aa,ds), rim=body*smoothstep(r-.055,r-.03,ds);
  vec3 cu=mix(vec3(.17,.46,1.),vec3(.93,.97,1.),Q), cd=mix(vec3(.035,.055,.105),vec3(.05,.09,.19),Q);
  vec3 nd=mix(cd,cu,up*up)*mix(light*.75+.42,light*.6+.5,Q)+rim*Q*vec3(.3,.6,1.)*.7*(1.-up);
  col=mix(col,nd,body*S*mix(.92,1.,Q));
  col+=Q*S*up*exp(-dot(cp,cp)*26.)*vec3(.12,.34,.85)*.7*light;
 }
 col=col*fade+vec3(.055,.063,.078);
 o=vec4(col,1.);
}`;
class Base {
constructor(root) { this.root = root; this.state = {}; }
setState(o) {
Object.assign(this.state, o);
const s = this.state, t = this.text, box = this.box;
box.hidden = !s.ready;
box.firstElementChild.textContent = t.caps[s.cap];
box.lastElementChild.textContent = s.paused ? t.go : t.stop;
}
}
const N = 64, LOOP = 8 * Math.PI / 0.55;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
class Hero extends Base {
constructor(props) {
super(props);
this.text = JSON.parse(props.dataset.hero);
this.box = props.querySelector('.control');
this.state = { paused: false, ready: false, cap: 0 };
this.stage = (el) => { this.el = el; };
this.toggle = () => {
const paused = !this.state.paused;
this.setState({ paused: paused });
this.paused = paused;
if (!paused) this.run();
};
}
componentDidMount() {
const el = this.el;
const gl = el && el.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
if (!gl) return;
const prog = gl.createProgram();
const parts = [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'], [gl.FRAGMENT_SHADER, FRAG]];
for (const part of parts) {
const sh = gl.createShader(part[0]);
gl.shaderSource(sh, part[1]);
gl.compileShader(sh);
if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(sh)); return; }
gl.attachShader(prog, sh);
}
gl.bindAttribLocation(prog, 0, 'p');
gl.linkProgram(prog);
gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
this.gl = gl;
this.u = {};
for (const n of ['R', 'T', 'A', 'S', 'Q', 'L', 'B', 'H', 'C']) this.u[n] = gl.getUniformLocation(prog, n);
this.time = 0;
this.seed();
this.visible = true;
this.mq = window.matchMedia('(prefers-reduced-motion: reduce)');
this.onMq = () => { if (this.mq.matches) { this.time = 14; this.setState({ cap: 0 }); this.draw(); } else this.run(); this.setState({ ready: !this.mq.matches }); };
this.mq.addEventListener('change', this.onMq);
this.io = new IntersectionObserver((es) => { this.visible = es[0].isIntersecting; if (this.visible) this.run(); });
this.io.observe(el);
this.ro = new ResizeObserver(() => this.draw());
this.ro.observe(el);
el.style.opacity = '1';
this.onMq();
}
seed() {
this.spin = new Int8Array(N * N);
this.val = new Float32Array(N * N);
this.J = new Int8Array(N * N * 3);
this.tex = new Uint8Array(N * N * 4);
for (let i = 0; i < N * N; i++) {
this.spin[i] = Math.random() < 0.5 ? 1 : -1;
this.val[i] = (this.spin[i] + 1) / 2;
for (let k = 0; k < 3; k++) {
this.J[i * 3 + k] = Math.random() < 0.55 ? 1 : -1;
this.tex[i * 4 + 1 + k] = this.J[i * 3 + k] > 0 ? 255 : 0;
}
}
this.left = 0;
}
sweep(count, temp, glass) {
const s = this.spin, J = this.J, M = N - 1;
let near = 0;
for (let y = -9; y < 9; y++) for (let x = -9; x < 9; x++) near += s[(y & M) * N + (x & M)];
const bias = glass ? 0 : -4 * near / 324;
for (let c = 0; c < count; c++) {
const x = (Math.random() * N) | 0, y = (Math.random() * N) | 0, i = y * N + x;
const xp = (x + 1) & M, xm = (x - 1) & M, yp = (y + 1) & M, ym = (y - 1) & M;
const a = y * N + xp, b = yp * N + x, d = ym * N + xp, e = y * N + xm, f = ym * N + x, g = yp * N + xm;
const h = glass ? J[i * 3] * s[a] + J[i * 3 + 1] * s[b] + J[i * 3 + 2] * s[d] + J[e * 3] * s[e] + J[f * 3 + 1] * s[f] + J[g * 3 + 2] * s[g]
: s[a] + s[b] + s[d] + s[e] + s[f] + s[g] + bias;
s[i] = Math.random() < 1 / (1 + Math.exp(-2 * h / temp)) ? 1 : -1;
}
}
advance(dt) {
const before = this.time;
this.time = (this.time + dt) % LOOP;
const t = this.time;
if (t < before) this.seed();
if (t > 17 && t < 43) {
const glass = t > 31.5;
const temp = (glass ? 3.4 - 3.1 * sm(32, 40, t) : 8 - 5 * sm(19, 27, t)) * (window.__heroTemp || 1); if (window.__heroQuench) { window.__heroQuench = false; this.seed(); }
this.left += dt * 18 * N * N;
const c = Math.floor(this.left);
this.left -= c;
this.sweep(c, temp, glass);
const k = 1 - Math.exp(-dt / 0.3);
for (let i = 0; i < N * N; i++) this.val[i] += ((this.spin[i] + 1) / 2 - this.val[i]) * k;
}
const cap = t < 19.5 || t > 43.5 ? 0 : t < 32.5 ? 1 : 2;
if (cap !== this.state.cap) this.setState({ cap: cap });
}
draw() {
const gl = this.gl, el = this.el;
if (!gl || !el) return;
const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
const cw = el.clientWidth, ch = el.clientHeight, t = this.time, u = this.u;
const w = Math.max(1, Math.round(cw * dpr)), h = Math.max(1, Math.round(ch * dpr));
if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
const narrow = cw < 720;
const back = sm(42, 45.2, t);
const S = sm(18, 21.5, t) * (1 - back);
const Q = sm(31, 34.5, t);
const zoom = 1 - 0.25 * sm(18, 24, t) + 0.95 * sm(30, 35.5, t) - 0.7 * sm(41.5, 45.6, t);
for (let i = 0; i < N * N; i++) this.tex[i * 4] = Math.round(this.val[i] * 255);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.tex);
gl.viewport(0, 0, w, h);
gl.uniform2f(u.R, w, h);
gl.uniform1f(u.T, t);
gl.uniform1f(u.A, Math.max(0.01, (t < 30 ? 0.035 + (Math.PI / 6 - 0.035) * sm(0, 13, t) : 0.035) + (window.__heroAngleOff || 0)));
gl.uniform1f(u.S, S);
gl.uniform1f(u.Q, Q);
gl.uniform1f(u.L, 1 - sm(31, 34, t) + back);
gl.uniform1f(u.B, 1 - sm(17.5, 21, t) + back);
gl.uniform1f(u.H, 1 - sm(35.5, 40.5, t));
if (narrow) gl.uniform3f(u.C, w * 0.6, h * 0.36, 34 * dpr * zoom);
else gl.uniform3f(u.C, w * 0.72, h * 0.5, Math.max(46, cw * 0.04) * dpr * zoom);
gl.drawArrays(gl.TRIANGLES, 0, 3);
}
run() {
if (this.raf || !this.gl) return;
let last = 0;
const step = (now) => {
this.raf = 0;
if (this.paused || !this.visible || this.mq.matches) return;
if (last) this.advance(Math.min(0.05, (now - last) / 1000));
last = now;
this.draw();
this.raf = requestAnimationFrame(step);
};
this.raf = requestAnimationFrame(step);
}
componentWillUnmount() {
if (this.raf) cancelAnimationFrame(this.raf);
if (this.io) this.io.disconnect();
if (this.ro) this.ro.disconnect();
if (this.mq) this.mq.removeEventListener('change', this.onMq);
this.gl = null;
}
}
const root = document.querySelector('[data-hero]');
if (root) {
const hero = new Hero(root);
hero.stage(root.querySelector('canvas'));
hero.box.lastElementChild.addEventListener('click', hero.toggle);
hero.componentDidMount();
}
