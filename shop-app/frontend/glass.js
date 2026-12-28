/* Liquid glass: one WebGL picture behind the page. Every glass shape bends, blurs and lights the backdrop behind it. */
class Glass {
  static MAX = 18;
  /* the backdrop: deep teal with slow, overlapping folds of light. Drawn here, so there is no picture to load */
  static scene() {
    const W = 1600, H = 1000, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H;
    const lin = (a, b, d, e, s) => { const g = x.createLinearGradient(a, b, d, e); s.forEach(([p, k]) => g.addColorStop(p, k)); return g; }, glow = (a, b, r, k) => { const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, k); g.addColorStop(1, k.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g; x.fillRect(0, 0, W, H); };
    x.fillStyle = lin(0, 0, W, H, [[0, '#0e4a45'], [.5, '#0a322f'], [1, '#061f1e']]); x.fillRect(0, 0, W, H); glow(260, 60, 820, 'rgba(38,150,134,.55)'); glow(1500, 900, 760, 'rgba(24,120,108,.5)'); glow(1420, 80, 520, 'rgba(120,200,180,.16)');
    for (let i = 0; i < 6; i++) { // each fold: bright along its top edge, fading down
      const y = 250 + i * 135, k = i * 1.35, p = t => y + Math.sin(t * 2.6 + k) * 95 + Math.sin(t * 5.1 + k * 1.7) * 28 - t * 170; x.beginPath(); x.moveTo(-20, H + 20); for (let j = 0; j <= 80; j++) x.lineTo(-20 + (W + 40) * j / 80, p(j / 80)); x.lineTo(W + 20, H + 20); x.closePath();
      x.fillStyle = lin(0, y - 200, 0, y + 330, [[0, 'rgba(96,206,184,.17)'], [.35, 'rgba(30,122,110,.10)'], [1, 'rgba(4,26,25,.34)']]); x.fill(); x.beginPath(); for (let j = 0; j <= 80; j++) x.lineTo(-20 + (W + 40) * j / 80, p(j / 80)); x.strokeStyle = 'rgba(170,236,220,.13)'; x.lineWidth = 1.4; x.stroke();
    }
    const d = x.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = Math.random() * 5 - 2.5; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } x.putImageData(d, 0, 0); return c; // a little grain, so the soft colours do not show bands
  }
  constructor(canvas) { this.c = canvas; this.shapes = []; this.fade = 0; this.time = 0; this.ready = this.load(); }
  async load() {
    const im = this.im = Glass.scene();
    const g = this.g = this.c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!g) throw Error('no webgl');
    const vs = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', N = Glass.MAX;
    const fs = `precision highp float;uniform vec2 V,I;uniform float F,D;uniform sampler2D A,B,C;uniform vec4 R[${N}],P[${N}],W[${N}];uniform int n;
vec2 uv(vec2 p){float k=max(V.x/I.x,V.y/I.y);vec2 q=(p-V*.5)/(I*k)+.5;return clamp(q,.001,.999);}
float box(vec2 p,vec4 r,vec4 s,vec4 w){vec2 q=p-r.xy;float a=w.x;if(a>.01)q+=a*vec2(sin(q.y/r.w*2.7+w.y*6.)+.5*sin(q.y/r.w*5.1-w.y*4.),sin(q.x/r.z*2.9-w.y*5.)+.5*sin(q.x/r.z*4.6+w.y*7.));float c=min(s.x,min(r.z,r.w));vec2 d=abs(q)-r.zw+c;return length(max(d,0.))+min(max(d.x,d.y),0.)-c;}
vec3 soft(vec2 p,float b){vec2 u=uv(p);return b<.5?mix(texture2D(A,u).rgb,texture2D(B,u).rgb,b*2.):mix(texture2D(B,u).rgb,texture2D(C,u).rgb,b*2.-1.);}
void main(){vec2 p=vec2(gl_FragCoord.x,V.y*D-gl_FragCoord.y)/D;vec3 o=texture2D(A,uv(p)).rgb;
for(int i=0;i<${N};i++){if(i>=n)break;vec4 r=R[i],s=P[i],w=W[i];if(s.y<.004)continue;vec2 far=abs(p-r.xy)-r.zw;if(max(far.x,far.y)>60.)continue;float d=box(p,r,s,w);
if(w.z>0.){float q=clamp(1.-max(d,0.)/58.,0.,1.);float sh=q*q*q*w.z*step(0.,d);o*=1.-sh*s.y;}
if(d>1.5)continue;vec2 e=vec2(1.,0.);vec2 m=vec2(box(p+e.xy,r,s,w)-box(p-e.xy,r,s,w),box(p+e.yx,r,s,w)-box(p-e.yx,r,s,w));m/=max(length(m),.001);
float edge=s.w,k=clamp(1.+d/edge,0.,1.);k=k*k*k;vec2 b=-m*k*edge*1.9;float bl=w.w*(1.-k*.55);vec3 c;c.r=soft(p+b*.9,bl).r;c.g=soft(p+b,bl).g;c.b=soft(p+b*1.12,bl).b;
float t=s.z;bool dark=t>.5&&t<1.5||t>2.5&&t<3.5;if(t<.5)c=mix(c,vec3(.99,.996,.994),.975);else if(t<1.5)c=mix(c*.8,vec3(.03,.10,.095),.42);else if(t<2.5)c=mix(c,vec3(.945,.957,.954),.95);else if(t<3.5)c=mix(c*1.05,vec3(.35,.56,.52),.20);else if(t<4.5)c=vec3(1.);else c=mix(c,vec3(.90,.95,.94),.92);
float li=.30+.70*pow(abs(dot(m,normalize(vec2(-.55,-.83)))),1.6);float rim=exp(-abs(d+1.3)*.95);float glow=exp(-abs(d+edge*.34)/(edge*.17))*.34;
if(dark)c+=vec3(1.)*(rim*(t<1.5?.30:.62)+glow*.25)*li;else c-=vec3(1.)*(rim*.15+glow*.07)*li;float a=smoothstep(.9,-.9,d)*s.y;o=mix(o,c,a);}
gl_FragColor=vec4(mix(vec3(.040,.192,.180),o,F),1.);}`;
    const sh = (t, s) => { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); return x; }, p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, vs)); g.attachShader(p, sh(g.FRAGMENT_SHADER, fs)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error('link'); g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const at = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    this.u = Object.fromEntries(['V', 'I', 'F', 'D', 'A', 'B', 'C', 'R', 'P', 'W', 'n'].map(k => [k, g.getUniformLocation(p, k)]));
    [im, this.blur(im, 10), this.blur(im, 26)].forEach((s, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, g.createTexture()); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, s); });
    g.uniform1i(this.u.A, 0); g.uniform1i(this.u.B, 1); g.uniform1i(this.u.C, 2);
  }
  blur(im, px) { // on a small copy, so it is quick
    const w = 480, h = Math.round(w * im.height / im.width), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w; c.height = h; const r = px * w / 1536;
    if ('filter' in x) { x.filter = `blur(${r}px)`; x.drawImage(im, -r * 2, -r * 2, w + r * 4, h + r * 4); return c; }
    const s = document.createElement('canvas'), y = s.getContext('2d'); s.width = Math.max(8, w / r); s.height = Math.max(5, h / r); y.drawImage(im, 0, 0, s.width, s.height); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, w, h); return c;
  }
  draw(shapes) { // {x,y,w,h, r:corner, a:visible, kind, edge, wob, t, shadow, blur}
    const g = this.g; if (!g || g.isContextLost()) return; const D = Math.min(1.5, devicePixelRatio || 1), W = this.c.clientWidth, H = this.c.clientHeight, cw = Math.round(W * D), ch = Math.round(H * D); if (this.c.width !== cw || this.c.height !== ch) { this.c.width = cw; this.c.height = ch; g.viewport(0, 0, cw, ch); }
    const N = Glass.MAX, R = new Float32Array(N * 4), P = new Float32Array(N * 4), Q = new Float32Array(N * 4), l = shapes.slice(0, N);
    l.forEach((s, i) => { R.set([s.x + s.w / 2, s.y + s.h / 2, Math.max(.5, s.w / 2), Math.max(.5, s.h / 2)], i * 4); P.set([s.r, s.a, s.kind, s.edge], i * 4); Q.set([s.wob || 0, s.t || 0, s.shadow || 0, s.blur], i * 4); });
    g.uniform2f(this.u.V, W, H); g.uniform2f(this.u.I, this.im.width, this.im.height); g.uniform1f(this.u.F, this.fade); g.uniform1f(this.u.D, D); g.uniform4fv(this.u.R, R); g.uniform4fv(this.u.P, P); g.uniform4fv(this.u.W, Q); g.uniform1i(this.u.n, l.length); g.drawArrays(g.TRIANGLES, 0, 3);
  }
  free() { this.g?.getExtension('WEBGL_lose_context')?.loseContext(); this.g = null; }
}
