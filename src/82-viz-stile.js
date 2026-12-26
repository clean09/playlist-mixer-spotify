  // ---------------------------------------------------------------------------
  // Weitere Visualizer-Stile (je ein eigener Shader)
  // ---------------------------------------------------------------------------
  const VIZ_STYLES = { neon: "Neon · Auto", neonr: "Neon · Tubes", neong: "Neon · Laser grid", neonz: "Neon · Signs", neonk: "Neon · Circles", lava: "Lava", regen: "Rain on the window", glut: "Ember waves", feuer: "Fire", retro: "Retro equalizer", mosaik: "Cover mosaic", wirbel: "Star whirl", strahlen: "Light storm", netz: "Star network", oszi: "Ring oscilloscope", spektrum: "Spectrum", tunnel: "Neon tunnel", horizont: "Horizon", traum: "Dream", skulptur: "Chrome sculpture", "3d": "3D rooms" };
  // Nur flache Stile kommen in die Auto-Auswahl, in den Stilwechsel bei Drops und als Ziel bei Übergängen (Skulptur und 3D nur manuell)
  const NEON_VARS = ["neonr", "neong", "neonz", "neonk"]; // "Neon · Auto" wählt pro Song eine Variante aus dem Seed
  const isNeon = (st) => st === "neon" || NEON_VARS.includes(st);
  const VIZ_AUTO_STYLES = ["neon", "lava", "regen", "glut", "feuer", "retro", "mosaik", "wirbel", "strahlen", "netz", "oszi", "spektrum", "tunnel", "horizont", "traum"];
  // Gruppen im Stil-Menü
  const VIZ_GROUPS = [["Neon", ["neon", "neonr", "neong", "neonz", "neonk"]], ["Mood", ["lava", "regen", "glut", "feuer", "mosaik"]], ["Light & particles", ["wirbel", "strahlen", "netz"]],
    ["Signal", ["oszi", "spektrum", "retro"]], ["Journey", ["tunnel", "horizont"]], ["Dream", ["traum"]], ["Experimental", ["skulptur", "3d"]]];
  // trail = Länge der Bewegungsspur, warp/zoom/rot/hue = Rückkopplung, kal = Kaleidoskop erlaubt, overlay = Linien/Effekte darüber,
  // maxW = höchste Rechenbreite in Pixeln (Regen in voller Auflösung bis 4K)
  const STYLE_CFG = {
    "3d": { trail: 0.15, kal: false, overlay: false, maxW: 1900 },
    neon: { trail: 0.3, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, glow: 0.9, fx: true, maxW: 1700 },
    mosaik: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, maxW: 1900 },
    lava: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, noGlow: true, maxW: 1900 },
    regen: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, noGlow: true, maxW: 3840 },
    glut: { trail: 0.1, zoom: 1.0, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, glow: 0.55, maxW: 2200 },
    feuer: { trail: 0.08, zoom: 1.0, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, maxW: 1900 },
    retro: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, maxW: 2200 },
    skulptur: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, maxW: 2000 },
  };
  Object.assign(STYLE_CFG, {
    wirbel: { trail: 0.3, zoom: 1.006, rot: 0.003, warp: 0, hue: 0, kal: false, overlay: false, glow: 0.8, fx: true, maxW: 1700 },
    strahlen: { trail: 0.34, zoom: 1.03, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, glow: 0.9, fx: true, maxW: 1700 },
    netz: { trail: 0.22, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, glow: 0.8, maxW: 1900 },
    oszi: { trail: 0.4, zoom: 1.02, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, glow: 0.8, fx: true, maxW: 1900 },
    spektrum: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, glow: 0.8, maxW: 2200 },
    tunnel: { trail: 0.08, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, glow: 0.9, fx: true, maxW: 1700 },
    horizont: { trail: 0, zoom: 1, rot: 0, warp: 0, hue: 0, kal: false, overlay: false, noChroma: true, glow: 0.7, maxW: 2200 },
    traum: { trail: 0.12, zoom: 1.006, rot: 0.001, warp: 0.3, hue: 0, kal: false, overlay: false, noChroma: true, glow: 0.6, fx: true, maxW: 1700 },
  });
  for (const k of NEON_VARS) STYLE_CFG[k] = STYLE_CFG.neon;
  STYLE_CFG.glut.fx = true; STYLE_CFG.feuer.fx = true;
  const FS_STYLE_HEAD = `precision highp float;varying vec2 uv;
uniform vec2 res;uniform float time,low,mid,high,voc,pulse,shock,energy,rainAmt;uniform vec3 c1,c2,c3,cbg;
uniform sampler2D hist;uniform sampler2D spec;uniform sampler2D cover;uniform sampler2D coverBlur;uniform vec4 blobs[10];uniform vec4 shape;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 hash2(vec2 p){return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
`;
  const FS_STYLES = {
    // Chrom-Skulptur: flüssige Chromform (Bass = große Wellen, Mitten = mittlere, Höhen = Kräuseln), spiegelt das Cover wie im
    // Fotostudio; ringsum Frequenzbalken, außen die Bass-Spur der letzten Sekunden, Beats senden eine Lichtwelle aus.
    skulptur: `mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float T;
float sdf(vec3 p){
  p.y-=.06*sin(T*1.3);
  p.xz*=rot(T*.5*shape.z);p.xy*=rot(T*.21);
  p.xz*=rot(p.y*shape.y*1.3);
  float f=shape.x;
  float a1=sin(p.x*2.1*f+T*1.7)*sin(p.y*2.3*f-T*1.3)*sin(p.z*1.9*f+T);
  float a2=sin(p.x*4.6*f-T*2.1)*sin(p.y*5.1*f+T*1.6)*sin(p.z*4.3*f+T*2.4);
  float a3=sin(p.x*9.*f+T*4.)*sin(p.y*9.5*f-T*3.2)*sin(p.z*8.7*f+T*5.);
  return length(p)-.62-a1*(.09+.2*low+.08*pulse)-a2*(.025+.08*mid)-a3*(.004+.016*high);}
vec3 nrm(vec3 p){vec2 e=vec2(.002,-.002);
  return normalize(e.xyy*sdf(p+e.xyy)+e.yyx*sdf(p+e.yyx)+e.yxy*sdf(p+e.yxy)+e.xxx*sdf(p+e.xxx));}
vec3 pal(float x){return mix(mix(c1,c2,smoothstep(0.,.55,x)),c3,smoothstep(.5,1.,x));}
vec3 env(vec3 d){
  vec2 m=vec2(atan(d.z,d.x)/6.2832+.5,d.y*.5+.5);
  vec3 col=cbg*.1+texture2D(coverBlur,m).rgb*.2*smoothstep(-.4,.7,d.y);
  col+=vec3(1.)*smoothstep(.07,0.,abs(d.x+.45))*smoothstep(-.15,.45,d.y)*1.7;
  col+=vec3(1.,.96,.9)*smoothstep(.82,.97,d.y)*1.5;
  col+=c2*smoothstep(.05,0.,abs(d.x-.6))*smoothstep(-.25,.3,d.y)*1.4;
  col+=c1*smoothstep(.22,0.,abs(d.y+.05))*(.2+low*.9);
  col+=c3*pow(max(-d.z,0.),6.)*.45;
  return col;}
vec3 shade(vec3 pp,vec3 rd){
  vec3 n=nrm(pp),v=-rd;float nv=max(dot(n,v),0.);
  float fr=.04+.96*pow(1.-nv,5.);
  vec3 base=env(reflect(rd,n));
  vec3 film=pal(fract(nv*1.4+n.y*.25+time*.02));
  vec3 c=base*mix(vec3(.78),film*1.3,.28+.25*voc)*(.55+.45*fr)+base*fr*.6;
  float ao=clamp(.5+.5*sdf(pp+n*.12)/.12,0.,1.);
  c*=.4+.6*ao;
  c+=c1*pow(1.-nv,3.)*(.2+low*.7);
  return c;}
float hitSculpt(vec3 ro,vec3 rd,out float t){
  t=0.;float b=dot(ro,rd),cc=dot(ro,ro)-1.44,disc=b*b-cc;
  if(disc<0.)return 0.;
  t=max(0.,-b-sqrt(disc));float te=-b+sqrt(disc);
  for(int i=0;i<84;i++){float d=sdf(ro+rd*t);if(d<.0007*(1.+t))return 1.;t+=d*.7;if(t>te)break;}
  return 0.;}
void main(){
  float A=res.x/res.y;T=time*.3;
  vec2 q=(uv-.5)*vec2(A,1.);
  vec2 c0=vec2(A>1.3?A*.5-.56:0.,.02);
  vec2 p=q-c0;float r=length(p),ang=atan(p.y,p.x);
  vec2 drift=vec2(sin(time*.07),cos(time*.053))*.035;
  vec3 col=mix(cbg*.16,cbg*.38,uv.y)+vec3(.004,.004,.01);
  col+=mix(c3,c1,.3)*.16*exp(-length(p-vec2(0.,.08))*2.4)*(.7+.3*low);
  for(int L=0;L<3;L++){float fl=float(L);vec2 g=(q+drift*(1.+fl*2.))*(9.-fl*2.5)+vec2(0.,time*(.015+fl*.012));
    vec2 id=floor(g),fp=fract(g)-.5;vec2 h=hash2(id+fl*17.);
    if(h.x>.8){float rr=.06+.16*h.y+fl*.08;float bk=smoothstep(rr,rr*(.15+fl*.35),length(fp-(h-.5)*.4));
      col+=pal(h.y)*bk*(.03+fl*.02)*(.65+.35*sin(time*.4+h.x*40.));}}
  vec3 ro=vec3(drift*2.,3.4)+vec3(0.,.3,0.);
  vec3 ww=normalize(vec3(0.,-.06,0.)-ro),uu=normalize(cross(ww,vec3(0.,1.,0.))),vv=cross(uu,ww);
  vec3 rd=normalize(p.x*uu+p.y*vv+1.25*ww);
  float tf=rd.y<-.001?(-.92-ro.y)/rd.y:1e9;
  if(tf<30.){
    vec3 fp=ro+rd*tf;float dist=length(fp.xz);
    vec3 fl=cbg*.07+vec3(.006);
    fl*=.35+.65*smoothstep(.1,1.3,dist);
    vec3 rr=reflect(rd,vec3(0.,1.,0.));float t2;
    if(hitSculpt(fp,rr,t2)>.5)fl+=shade(fp+rr*t2,rr)*.32*exp(-dist*.3);
    fl+=mix(c1,c3,.5)*.06*exp(-abs(dist-1.45)*2.5)*(.4+low);
    fl+=pal(fract(dist*.12))*.018*smoothstep(.02,0.,abs(fract(dist*1.6)-.5)-.47)*exp(-dist*.25);
    col=mix(col,fl,exp(-tf*.1)*.92);}
  float R0=.25,N=96.;
  float u=ang/6.2832+.5;float bi=floor(u*N),bf=fract(u*N);
  float sidx=abs(fract((bi+.5)/N+.25)*2.-1.);
  vec4 sp=texture2D(spec,vec2((floor(sidx*19.99)+.5)/32.,.5));
  float r1=R0+.05,len=.008+sp.r*.11;
  float wbar=smoothstep(.36,.24,abs(bf-.5));
  float inBar=wbar*smoothstep(r1-.002,r1+.002,r)*smoothstep(r1+len+.002,r1+len-.002,r);
  float along=clamp((r-r1)/max(len,1e-3),0.,1.);
  col+=mix(c3*.5,pal(sidx)*1.2,along)*inBar*(.45+.75*along)*(.75+.45*energy);
  col+=pal(sidx)*.14*exp(-abs(r-(r1+len))*110.)*step(r1,r)*wbar;
  col+=vec3(.95)*wbar*exp(-abs(r-(r1+.006+sp.g*.11))*700.)*.4;
  col+=mix(c1,c2,sidx)*.22*exp(-abs(r-(R0+.034))*420.);
  float idx=abs(fract(u+.25)*2.-1.);vec4 hh=texture2D(hist,vec2(idx*.98+.01,.5));
  float wr=R0+.2+hh.r*.045;
  col+=mix(c2,c1,idx)*(exp(-abs(r-wr)*320.)*.5+exp(-abs(r-wr)*40.)*.05);
  col+=c3*exp(-abs(r-(R0+.06+(1.-pulse)*.5))*90.)*pulse*pulse*.45;
  float t;
  if(hitSculpt(ro,rd,t)>.5){vec3 pp=ro+rd*t;if(pp.y>-.92)col=shade(pp,rd);}
  col*=1.-.4*smoothstep(.5,1.3,length(q*vec2(.8,1.)));
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  gl_FragColor=vec4(col,1.);}`,
    // Feuer: verwirbeltes (domain-warped) Rauschen statt gestapelter Ebenen, scharfe Flammenzungen, Glut und Funken
    feuer: `void main(){
  vec2 p=uv;float A=res.x/res.y;vec2 q=vec2((p.x-.5)*A,p.y);float t=time*2.4;
  vec2 w=vec2(fbm(q*1.8+vec2(0.,-t*.9)),fbm(q*1.8+vec2(5.2,-t*1.1)));
  vec2 r=q*vec2(2.6,1.5)+w*1.6+vec2(0.,-t*1.5);
  float n=fbm(r);
  float tongue=1.-abs(fbm(r*1.6+3.7)*2.-1.);
  float h=.5+.38*low+.12*pulse;
  float f=n*.8+tongue*.5-p.y*(1.3/h)+.2;
  f=max(f,0.);
  vec3 col=vec3(.45,.03,0.)*smoothstep(0.,.3,f)+vec3(1.25,.48,.08)*pow(min(f,1.2),1.6)+vec3(1.,.86,.55)*pow(max(f-.55,0.),1.6)*2.2;
  col+=vec3(.55,.12,.01)*pow(1.-p.y,3.)*(.25+low*.5);
  for(int k=0;k<3;k++){float fk=float(k);vec2 g=q*(12.+fk*8.);g.y-=t*(1.1+fk*.5);g.x+=sin(g.y*.35+fk*2.)*.6;
    vec2 id=floor(g),fr=fract(g)-.5;vec2 o=(hash2(id+fk*13.)-.5)*.7;float r0=hash(id+fk*7.);
    float e=step(.82-.06*high,r0)*smoothstep(.07+.025*fk,0.,length(fr-o))*(.55+.45*sin(time*11.+r0*50.));
    col+=vec3(1.,.58,.18)*e*smoothstep(1.,.15,p.y)*(1.-fk*.25)*(.5+high);}
  col*=.9+.25*pulse;col=mix(col,col*c1*1.5,.12);
  gl_FragColor=vec4(col,1.);}`,
    // Retro-Equalizer ohne Rahmen, Farben aus dem Cover, luftiger
    retro: `void main(){
  vec2 p=uv;float A=res.x/res.y;
  vec2 s=vec2((p.x-.06)/.88,(p.y-.1)/.8);
  vec3 col=cbg*.35+vec3(.012);
  col+=cbg*.25*smoothstep(.9,0.,length((p-vec2(.5,.35))*vec2(A,1.)));
  if(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.){
    float N=20.,S=18.;float bi=floor(s.x*N),fx=fract(s.x*N),si=floor(s.y*S),fy=fract(s.y*S);
    vec4 sp=texture2D(spec,vec2((bi+.5)/32.,.5));
    float led=smoothstep(.16,.22,fx)*smoothstep(.84,.78,fx)*smoothstep(.16,.22,fy)*smoothstep(.84,.78,fy);
    float lit=step(si+.5,sp.r*S);
    float pk=step(abs(si-floor(sp.g*S-.001)),.4)*step(.04,sp.g);
    vec3 lc=mix(c2,c3,si/S)*1.3;
    col+=led*lc*(lit*1.1+pk*.9)+led*lc*.035;
    col+=led*lc*lit*.25*smoothstep(.5,0.,length(vec2(fx,fy)-.5));}
  gl_FragColor=vec4(col,1.);}`,
    // Glut-Wellen: Landschaft aus dichten, senkrechten Glutlinien mit hellen Kämmen (vorne verdeckt hinten)
    glut: `float surf(float x,float z){
  vec4 h=texture2D(hist,vec2(z*.8+.02,.5));
  float s=h.r*1.05*exp(-pow((x+.12*sin(z*3.+time*.25))*1.3,2.))+h.g*.8*exp(-pow((x-.85)*1.8,2.))+h.g*.75*exp(-pow((x+.9)*2.,2.))
    +h.b*.22*sin(x*5.+z*7.+time*.8)*exp(-x*x*.5);
  return s*(.6+energy*.3)+.04*sin(x*1.7+z*5.+time*.4);}
void main(){
  vec2 p=uv;float A=res.x/res.y;float sx=(p.x-.5)*A*2.;vec3 col=vec3(0.);float occ=0.;
  for(int i=0;i<40;i++){float z=float(i)/39.;float ps=1./(1.+z*2.4);
    float x=sx/ps*.55;float h=surf(x,z);
    float base=.1+(1.-ps)*.58,top=base+max(h,0.)*.62*ps;
    float lines=smoothstep(.5,0.,abs(fract(x*34.)-.5)*2.*(1.+z*2.));
    float inside=step(base,p.y)*step(p.y,top);
    float g=clamp((p.y-base)/max(top-base,1e-3),0.,1.);
    float crest=exp(-abs(p.y-top)*(500.*ps));
    vec3 cc=mix(c3*.6,mix(c1,c2,g),g);
    float a=(inside*lines*(.08+.92*g*g)+crest*(1.4+pulse))*(1.-occ)*(.3+.7*ps);
    col+=cc*a*1.25;
    occ=max(occ,inside*.9);}
  col+=c3*.04*smoothstep(.6,0.,p.y);
  gl_FragColor=vec4(col,1.);}`,
    // Lava: Metaballs mit Tiefe – Höhenfeld aus den Blasen, daraus Normale für Licht, Glanzlicht und Randlicht in Coverfarben
    lava: `float fld(vec2 p){float f=0.;for(int i=0;i<10;i++){vec4 b=blobs[i];vec2 d=p-b.xy;float q=b.z*b.z*.85/(dot(d,d)+.0006);f+=q*q;}return f;}
float hgt(vec2 p){return sqrt(clamp(fld(p)-1.,0.,6.));}
void main(){
  vec2 p=(uv-.5)*vec2(res.x/res.y,1.);
  vec3 bg=cbg*.6+vec3(.015,0.,.03)+texture2D(coverBlur,uv).rgb*.08;
  bg*=mix(.7,1.,smoothstep(1.3,.2,length(p)));
  float f=fld(p);
  vec3 acc=vec3(0.);float ws=0.;
  for(int i=0;i<10;i++){vec4 b=blobs[i];vec2 d=p-b.xy;float q=b.z*b.z*.85/(dot(d,d)+.0006);q*=q;acc+=mix(c1,c2,b.w)*q;ws+=q;}
  vec3 bc=acc/max(ws,1e-3);
  float e=.003;
  float hx=hgt(p+vec2(e,0.))-hgt(p-vec2(e,0.)),hy=hgt(p+vec2(0.,e))-hgt(p-vec2(0.,e));
  vec3 n=normalize(vec3(-.3*hx/(2.*e),-.3*hy/(2.*e),1.));
  vec3 L=normalize(vec3(-.45,.55,.7));
  float dif=clamp(dot(n,L),0.,1.);
  float spc=pow(clamp(dot(reflect(-L,n),vec3(0.,0.,1.)),0.,1.),46.);
  float rim=pow(1.-n.z,2.2);
  vec3 base=bc*(.3+.7*dif)+vec3(1.,.97,.92)*spc*.55+bc*rim*.55;
  float m=smoothstep(.97,1.04,f);
  vec3 col=mix(bg,base,m);
  col+=bc*.14*smoothstep(.45,1.,f)*(1.-m);
  gl_FragColor=vec4(col,1.);}`,
    // Neon-Varianten: flach, gesättigte Leuchtfarben auf tiefem Schwarz, heller Kern mit weichem Hof (additiv), reagieren auf Bass/Beat/Höhen
    neonr: `float sg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}\nvec3 nglow(float d,vec3 c,float w){float core=exp(-d*d/(w*w*.5));float halo=exp(-d/(w*2.6));float fa=exp(-d/(w*9.))*.035;return c*(halo*.38+fa)+mix(c,vec3(1.),.7)*core*1.0;}\nvoid main(){
  float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.);
  vec3 col=vec3(0.);
  for(int i=0;i<5;i++){
    float fi=float(i);
    float b=i<2?low:(i<4?mid:high);
    float amp=.035+.17*b+.04*pulse;
    float fr=1.9+fi*.8;
    float ph=time*(.8+fi*.22)+fi*2.1;
    float y0=(fi-2.)*.19;
    float f=y0+amp*sin(p.x*fr+ph)+amp*.35*sin(p.x*fr*2.3-ph*1.4);
    float df=amp*fr*cos(p.x*fr+ph)+amp*.35*fr*2.3*cos(p.x*fr*2.3-ph*1.4);
    float d=abs(p.y-f)/sqrt(1.+df*df);
    vec3 c=(i==0||i==3)?c1:((i==1||i==4)?c2:c3);
    col+=nglow(d,c,.0045+.004*b+.003*pulse)*(.7+.7*b);
  }
  col+=nglow(abs(p.y),vec3(1.),.0025)*voc*.8*smoothstep(1.,.2,abs(p.x)/A*1.6);
  float bx=(fract(time*.37)-.5)*2.*A;
  col+=c3*exp(-abs(p.x-bx)*36.)*pulse*.45;
  gl_FragColor=vec4(col*1.3,1.);}`,
    neong: `float sg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}\nvec3 nglow(float d,vec3 c,float w){float core=exp(-d*d/(w*w*.5));float halo=exp(-d/(w*2.6));float fa=exp(-d/(w*9.))*.035;return c*(halo*.38+fa)+mix(c,vec3(1.),.7)*core*1.0;}\nvoid main(){
  float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.);
  float hz=.06;vec3 col=vec3(0.);
  col+=c2*exp(-abs(p.y-hz)*16.)*(.2+low*.6);
  if(p.y<hz){
    float z=1./(hz-p.y+.002);
    float lx=abs(fract(p.x*z*.6)-.5),lz=abs(fract(z*.9-time*(1.6+low*1.2))-.5);
    float dX=lx/(z*.6),dZ=lz/(.9*z*z);
    float fog=clamp((hz-p.y)*4.5,0.,1.);
    col+=nglow(min(dX,dZ),c1,.0035)*fog*(.55+.9*low+pulse*.5);
  } else {
    for(int i=0;i<6;i++){
      float fi=float(i);
      float ang=(fi-2.5)*.24+(.35+mid*.5)*sin(time*(.5+fi*.13)+fi*1.3);
      vec2 o=vec2((fi-2.5)*A*.2,hz),dir=vec2(sin(ang),cos(ang)),q=p-o;
      float along=dot(q,dir),d=abs(dot(q,vec2(dir.y,-dir.x)));
      vec3 c=mod(fi,2.)<.5?c2:c3;
      col+=nglow(d,c,.0028+.004*high)*(.4+high*1.2+pulse*.4)*step(0.,along)*exp(-along*.7);
    }
    col+=nglow(abs(length(p-vec2(0.,hz))-(.24+.045*low+.04*pulse)),c1,.005)*(.8+low);
  }
  gl_FragColor=vec4(col*1.3,1.);}`,
    neonz: `float sg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}\nvec3 nglow(float d,vec3 c,float w){float core=exp(-d*d/(w*w*.5));float halo=exp(-d/(w*2.6));float fa=exp(-d/(w*9.))*.035;return c*(halo*.38+fa)+mix(c,vec3(1.),.7)*core*1.0;}\nvoid main(){
  float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.);
  vec3 col=vec3(0.);
  float fl=mix(1.,.72+.28*step(.14,hash(vec2(floor(time*13.),3.1))),.5*(1.-min(1.,pulse*1.5)));
  float rt=time*.22;mat2 R=mat2(cos(rt),-sin(rt),sin(rt),cos(rt));vec2 q=R*p;
  float rs=.36+.07*low+.05*pulse;
  vec2 v0=vec2(0.,rs),v1=vec2(-rs*.866,-rs*.5),v2=vec2(rs*.866,-rs*.5);
  col+=nglow(min(sg(q,v0,v1),min(sg(q,v1,v2),sg(q,v2,v0))),c1,.0055+.003*low)*fl*1.1;
  vec2 q2=mat2(cos(-rt*1.7),-sin(-rt*1.7),sin(-rt*1.7),cos(-rt*1.7))*p;float rs2=rs*.5;
  vec2 w0=vec2(0.,-rs2),w1=vec2(-rs2*.866,rs2*.5),w2=vec2(rs2*.866,rs2*.5);
  col+=nglow(min(sg(q2,w0,w1),min(sg(q2,w1,w2),sg(q2,w2,w0))),c3,.004)*fl*.8;
  col+=nglow(abs(length(p)-(.22+.05*mid)),c2,.005+.003*mid)*(.7+mid)*fl;
  float dz=1e3;
  for(int i=0;i<6;i++){float fi=float(i);
    vec2 a=vec2(mix(-A*.42,A*.42,fi/6.),-.34+(mod(fi,2.)*2.-1.)*(.03+.09*high));
    vec2 b=vec2(mix(-A*.42,A*.42,(fi+1.)/6.),-.34+(mod(fi+1.,2.)*2.-1.)*(.03+.09*high));
    dz=min(dz,sg(p,a,b));}
  col+=nglow(dz,c3,.0045)*(.6+high*1.4);
  float cs=.035+.03*pulse;float dc=1e3;
  for(int k=0;k<4;k++){vec2 cn=vec2(mod(float(k),2.)*2.-1.,floor(float(k)*.5)*2.-1.)*vec2(A*.34,.3);vec2 r=p-cn;
    dc=min(dc,min(sg(r,vec2(-cs,0.),vec2(cs,0.)),sg(r,vec2(0.,-cs),vec2(0.,cs))));}
  col+=nglow(dc,c2,.0035)*(.5+pulse*1.2)*fl;
  col+=nglow(length(p),vec3(1.),.006)*voc*.9;
  gl_FragColor=vec4(col*1.3,1.);}`,
    neonk: `float sg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}\nvec3 nglow(float d,vec3 c,float w){float core=exp(-d*d/(w*w*.5));float halo=exp(-d/(w*2.6));float fa=exp(-d/(w*9.))*.035;return c*(halo*.38+fa)+mix(c,vec3(1.),.7)*core*1.0;}\nvoid main(){
  float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.);
  float r=length(p),a=atan(p.y,p.x);vec3 col=vec3(0.);
  for(int i=0;i<7;i++){
    float fi=float(i);
    float ph=fract(time*.07+fi/7.);
    float rr=.05+ph*ph*.95;
    float b=i<3?low:(i<5?mid:high);
    float wob=(.006+.022*b)*sin(a*(3.+fi)+time*(1.2+fi*.3));
    float d=abs(r-rr-wob-low*.03*(1.-ph));
    vec3 c=mod(fi,3.)<.5?c1:(mod(fi,3.)<1.5?c2:c3);
    col+=nglow(d,c,.0045+.0045*b)*(1.-ph*.85)*smoothstep(0.,.08,ph)*(.6+b*1.3);
  }
  col+=nglow(abs(r-(.06+.035*pulse)),vec3(1.),.004)*.8;
  for(int j=0;j<6;j++){float fj=float(j);
    float ang=time*(.6+fj*.15)*(mod(fj,2.)*2.-1.)+fj*1.047;
    vec2 q=vec2(cos(ang),sin(ang))*(.16+.075*fj);
    col+=nglow(length(p-q),mod(fj,2.)<.5?c3:c2,.006+.004*high)*(.5+high);}
  gl_FragColor=vec4(col*1.3,1.);}`,
    // Cover-Mosaik: das Albumcover als Raster aus flachen Kacheln; auf Beats und Bass rücken die Kacheln auseinander,
    // schrumpfen und hellen auf, danach setzen sie sich wieder zum Bild zusammen (kein 3D, nur Verschieben und Skalieren)
    mosaik: `void main(){
  float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.);
  vec2 pc=p;if(A>1.3)pc.x-=.2*A; // bei breitem Fenster rechts, damit die Lyrics links frei bleiben
  float S=.78,N=8.,cs=S/N;
  vec3 bg=cbg*.5+texture2D(coverBlur,uv).rgb*.3;
  bg*=mix(.55,1.,smoothstep(1.3,.1,length(p)));
  vec3 col=bg;
  vec2 q=pc/cs+N*.5;vec2 base=floor(q);float best=-1.;
  float sh=max(shock*.9,pulse*.9);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 c=base+vec2(float(i),float(j));
    if(c.x<0.||c.y<0.||c.x>=N||c.y>=N)continue;
    float h=hash(c+7.3),h2=hash(c+31.1);
    vec2 cen=c+.5;
    float act=clamp((sh*(.5+h)+low*.22*h2-.1)*1.25,0.,1.);
    vec2 dv=cen-N*.5+(hash2(c)-.5)*2.+.001;
    vec2 off=normalize(dv)*act*(.3+.55*h2)+vec2(sin(time*.9+h*6.28),cos(time*.8+h2*6.28))*.05*(.3+mid);
    vec2 tc=cen+off;
    float sc=1.-.2*act*(.3+h);
    float hs=.5*sc*.95;
    vec2 d=q-tc;
    if(abs(d.x)<hs&&abs(d.y)<hs){
      float z=act+h*.01;
      if(z>best){best=z;
        vec3 t=texture2D(cover,(cen+d/sc)/N).rgb;
        t=t*(1.05+act*.5+high*.15)+c1*.05*(1.+act);
        float edge=min(hs-abs(d.x),hs-abs(d.y));
        t+=c2*smoothstep(.06,0.,edge)*(.18+act*.6);
        col=t;}
    }
  }
  gl_FragColor=vec4(col,1.);}`,
    // Regen an einer beschlagenen Glasscheibe: dahinter das Cover (unscharf), Tropfen brechen das Bild scharf und gespiegelt
    regen: `vec2 coverUV(vec2 u){float A=res.x/res.y;vec2 c=u-.5;if(A>1.)c.y/=A;else c.x*=A;
  return c/1.06+.5+vec2(.006*sin(time*.05),.005*cos(time*.04));}
// herablaufende Tropfen: xy = Brechung, z = Tropfen/Perlen, w = freigewischte Spur
vec4 slideLayer(vec2 q,float A,float t,float cols,float speed,float seed){
  // Spalten über die ganze Bildhöhe: jeder Tropfen läuft von über dem oberen Rand bis unten aus dem Bild
  float gx=q.x*cols/A;float gid=floor(gx),gst=fract(gx);
  vec4 o=vec4(0.);
  for(int k=-1;k<=1;k++){
    float id=gid+float(k);float stx=gst-float(k);
    for(int j=0;j<2;j++){
      float fj=float(j);
      float n1=hash(vec2(id,seed+fj*3.1)),n2=hash(vec2(id+.5,seed+7.1+fj)),n3=hash(vec2(id,seed+13.7+fj*5.));
      if(n1>.2+.6*rainAmt)continue;
      float ph=fract(t*speed*(.55+n2*.9)+n3+fj*.5);
      float y=1.18-(ph+.035*sin(ph*23.+n1*6.))*1.36;                       // immer abwärts, mit leichtem Stocken
      float x=.2+.6*n2+.06*sin(q.y*9.+n3*30.)+.03*sin(q.y*23.+n1*9.);       // Schlängeln entlang der Bahn
      float r=(.013+.016*n3)*(.85+.35*rainAmt);
      vec2 dv=vec2((stx-x)/cols*A,q.y-y);
      vec2 dd=dv;if(dd.y>0.)dd.y*=.62;                                       // nach oben spitz zulaufend
      float m=smoothstep(1.,.82,length(dd)/r);
      o.xy+=dv/r*m;o.z=max(o.z,m);
      float above=q.y-y;
      float tr=step(0.,above)*smoothstep(r*.9,r*.25,abs(dv.x))*smoothstep(.45+.3*n1,0.,above); // nasse Spur dahinter
      o.w=max(o.w,tr);
      float row=floor(q.y*24.);float by=fract(q.y*24.)-.5;                   // kleine Perlen in der Spur
      float has=step(.45,hash(vec2(id*3.1+row,seed+fj)));
      vec2 bv=vec2(dv.x,by/24.);float br=r*(.28+.25*hash(vec2(row,id+fj)));
      float bead=smoothstep(1.,.7,length(bv)/br)*tr*has;
      o.xy+=bv/br*bead*.8;o.z=max(o.z,bead);}}
  return o;}
// stehende Tröpfchen, die langsam wachsen und verdunsten
vec3 staticDrops(vec2 q,float t,float sc,float seed,float dens){
  vec2 g=q*sc+vec2(hash(vec2(floor(q.y*sc),seed))*.5,0.);vec2 id=floor(g),st=fract(g)-.5;
  vec2 hh=hash2(id+seed);float n=hash(id+seed+3.3);
  vec3 o=vec3(0.);
  if(n>dens)return o;
  float life=fract(t*.015*(.5+hh.x)+hh.y);
  float r=(.06+.19*hh.y*hh.y)*smoothstep(0.,.2,life)*smoothstep(1.,.55,life);
  vec2 dv=st-(hh-.5)*.5;float l=length(dv)/max(r,1e-3);
  float m=smoothstep(1.,.8,l);
  o.xy=dv/max(r,1e-3)*m*.7;o.z=m;return o;}
void main(){
  float A=res.x/res.y;vec2 q=vec2(uv.x*A,uv.y);float t=time*3.;
  vec4 L1=slideLayer(q,A,t,7.,.11,0.),L2=slideLayer(q,A,t,12.,.16,3.7),L3=slideLayer(q,A,t,19.,.22,8.1);
  vec3 S1=staticDrops(q,t,22.,1.,.08+.3*rainAmt),S2=staticDrops(q,t,46.,5.,.05+.22*rainAmt);
  vec2 off=L1.xy+L2.xy*.85+L3.xy*.7+S1.xy+S2.xy*.6;
  float m=clamp(max(max(L1.z,L2.z),max(L3.z,max(S1.z,S2.z*.8))),0.,1.);
  float wipe=clamp(L1.w+L2.w*.8+L3.w*.6,0.,1.);
  vec2 cu=coverUV(uv);
  vec3 blurC=texture2D(coverBlur,cu).rgb,sharpC=texture2D(cover,cu).rgb;
  vec3 fog=mix(blurC,blurC*.75+vec3(.07),.45);                       // beschlagene Scheibe
  vec3 bg=mix(fog,mix(blurC,sharpC,.35)*.95,wipe*.85);               // Spuren wischen frei
  for(int i=0;i<6;i++){float fi=float(i);vec2 bp=vec2(.5+.45*sin(time*.025*(1.+fi*.3)+fi*2.1),.55+.3*cos(time*.02*(1.+fi*.2)+fi*1.3));
    float bd=length((uv-bp)*vec2(A,1.));float br=.05+.04*hash(vec2(fi,1.));
    bg+=mix(c1,c3,hash(vec2(fi,4.)))*smoothstep(br,br*.5,bd)*(.05+high*.12)*(1.-wipe*.5);}
  vec3 lens=texture2D(cover,cu-off*vec2(.035,.05)+vec2(0.,.004)).rgb; // Linse: scharf und gespiegelt
  vec3 col=mix(bg,lens*1.1+.03,m);
  vec3 nrm=normalize(vec3(-off*.9,1.));
  col+=pow(max(dot(nrm,normalize(vec3(-.45,.7,.9))),0.),70.)*m*1.1;  // Glanzpunkt
  col*=1.-.4*m*smoothstep(.55,1.05,length(off));                     // dunkler Rand
  col*=.93+.1*low;
  gl_FragColor=vec4(col,1.);}`,
  };

  // Shader im Hintergrund übersetzen (sonst stockt das Bild beim ersten Umschalten für einige Sekunden)
  function glProgramAsync(gl, vs, fs) {
    const ext = gl.getExtension("KHR_parallel_shader_compile");
    const mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
    const v = mk(gl.VERTEX_SHADER, vs), f = mk(gl.FRAGMENT_SHADER, fs);
    const p = gl.createProgram();
    gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    let done = null;
    const ready = () => {
      if (done) return done;
      if (ext && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) return null;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error((gl.getShaderInfoLog(f) || "") + (gl.getProgramInfoLog(p) || ""));
      const u = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
      return (done = { p, u });
    };
    ready.parallel = !!ext;
    return ready;
  }
  // "Neon · Auto": Variante pro Song aus dem Seed
  // weich abgetastetes Spektrum (20 Bänder in der Textur spec), x = 0 Bass … 1 Höhen
  const FS_SP = "float sp(float x){x=clamp(x,0.,1.)*19.;float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(texture2D(spec,vec2((i+.5)/32.,.5)).r,texture2D(spec,vec2((min(i+1.,19.)+.5)/32.,.5)).r,f);}\n";
  Object.assign(FS_STYLES, {
    // Sternwirbel: leuchtende Teilchen auf drei Spiralarmen um einen hellen Kern, Bass lässt den Kern aufblühen
    wirbel: `float h1(float n){return fract(sin(n*91.345)*47453.5453);}
void main(){float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.)*2.;float r=length(p),a=atan(p.y,p.x);
  vec3 col=vec3(0.);float sw=time*.22;
  vec2 g=p*13.;vec2 gi=floor(g);float hh=hash(gi);vec2 off=(hash2(gi)-.5)*.7;
  col+=mix(c1,c3,hh)*smoothstep(.05,0.,length(fract(g)-.5-off))*step(.6,hh)*(.5+.5*sin(time*(1.+hh*3.)+hh*30.))*.5;
  for(int i=0;i<120;i++){float fi=float(i);float h=h1(fi),h2=h1(fi+31.7);
    float t=fract(h+time*(.025+.045*h2)*(1.+energy));
    float th=t*8.5+floor(h2*3.)*2.0944+sw+low*.35+(h-.5)*.5;
    float rad=.07+t*t*1.55+.025*sin(time*1.7+fi);
    vec2 q=vec2(cos(th),sin(th))*rad;
    float sz=(.00006+.00042*h2*h2)*(1.+pulse*1.4+high*1.1)*(.4+t);
    float d=dot(p-q,p-q);
    float gl=sz/(d+sz);col+=(mix(c1,c2,h)*gl*exp(-d*70.)*1.5+vec3(1.)*gl*gl*gl*.9)*smoothstep(0.,.07,t)*smoothstep(1.,.72,t);}
  col+=mix(c1,vec3(1.),.65)*.016/(r*r+.01)*(.45+low*1.3+pulse*.5)*.3;
  float ray=pow(abs(sin(a*3.+time*.2)),30.)+.6*pow(abs(sin(a*5.-time*.13+1.)),50.);
  col+=mix(c2,vec3(1.),.4)*ray*exp(-r*2.6)*(.2+pulse*.9+shock*.6);
  float ring=.3+low*.12+shock*.3;col+=c3*.003/(abs(r-ring)+.006)*(.3+mid*.9);
  gl_FragColor=vec4(col,1.);}`,
    // Lichtsturm: Lichtbahnen schießen aus der Mitte nach außen, bei harten Schlägen zucken Blitze
    strahlen: `void main(){float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.)*2.;p+=vec2(sin(time*.21),cos(time*.17))*.07;
  float r=length(p),a=atan(p.y,p.x)/6.2831853+.5;vec3 col=vec3(0.);
  for(int i=0;i<4;i++){float fi=float(i);float k=16.+fi*21.;float x=a*k+fi*.37+time*.012*(fi-1.5);float id=floor(x);float h=hash(vec2(id,fi*7.1));
    float w=abs(fract(x)-.5);
    float on=step(.58-energy*.22-low*.15,h);
    float ph=r*(1.4+h*2.2)-time*(2.+h*5.+energy*3.)*.35+h*20.;
    float dash=smoothstep(.5,.95,sin(ph)*.5+.5);
    float thin=smoothstep(.5,0.,w/(.04+.3*h*r));
    float beam=thin*dash*on*smoothstep(.04,.3,r)*(.3+r*.9);
    col+=mix(c1,c2,h)*beam*(.45+.6*high+.5*pulse)*(fi<1.5?1.:.6);
    col+=vec3(1.)*beam*thin*thin*.22;}
  float tq=floor(time*9.);float jn=noise(vec2(r*11.,tq*3.7))-.5;
  float lw=abs(fract(a*3.+jn*.05+hash(vec2(tq,1.)))-.5)/3.*6.2831853*r;
  col+=mix(c3,vec3(1.),.6)*smoothstep(.012,0.,lw)*shock*smoothstep(.06,.2,r)*1.4;
  col+=mix(c1,vec3(1.),.5)*.02/(r*r+.02)*(.35+low+pulse*.6)*.5;
  gl_FragColor=vec4(col,1.);}`,
    // Sternennetz: treibende Lichtpunkte, die sich mit feinen Linien verbinden; jeder Punkt hört auf ein eigenes Frequenzband
    netz: `vec2 npos(vec2 id){vec2 h=hash2(id);return id+.5+.36*vec2(sin(time*(.3+h.x*.5)+h.y*6.28),cos(time*(.25+h.y*.5)+h.x*6.28));}
float seg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.));}
void main(){float A=res.x/res.y;vec2 sc=(uv-.5)*vec2(A,1.);vec2 p=sc*5.2+vec2(time*.06,sin(time*.1)*.3);
  vec2 id=floor(p);vec3 col=cbg*.16+c1*.03*smoothstep(1.,0.,length(sc));vec2 c0=npos(id);
  float wave=smoothstep(.22,0.,abs(length(sc)-fract(time*.45)*1.3))*shock;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 o=vec2(float(i),float(j));vec2 q=npos(id+o);float h=hash(id+o+3.3);
    float e=texture2D(spec,vec2((floor(h*19.)+.5)/32.,.5)).r;
    float d=length(p-q);vec3 cc=mix(c1,c2,h);
    col+=cc*(.0011/(d*d+.0011))*(.22+e*1.7+pulse*.3+wave);
    col+=mix(cc,vec3(1.),.7)*smoothstep(.035+e*.03,0.,d)*(.5+e);
    if(i!=0||j!=0){float ds=seg(p,c0,q);float L=length(q-c0);
      col+=cc*(smoothstep(.014,0.,ds)+.25*exp(-ds*60.))*smoothstep(1.3,.55,L)*(.14+e*.8+wave*.5);}}
  gl_FragColor=vec4(col,1.);}`,
    // Ring-Oszilloskop: das Spektrum als leuchtender, gespiegelter Ring; innen läuft der Bass der letzten Sekunden nach
    oszi: FS_SP + `void main(){float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.)*2.;float r=length(p);float m=abs(atan(p.x,-p.y)/3.14159265);
  float s=sp(m);float R0=.4+pulse*.03;
  float ring=R0+s*.36*(.7+energy*.5)+.01*sin(m*44.+time*3.)*high;
  float d=abs(r-ring);vec3 cc=mix(c1,c2,m);
  vec3 col=cbg*.22*smoothstep(1.7,0.,r);
  col+=cc*(.0035/(d+.0035))*1.1+cc*.22*exp(-d*18.);
  col+=mix(cc,vec3(1.),.65)*smoothstep(.006,0.,d);
  float fill=step(R0,r)*step(r,ring);col+=cc*fill*.13*(1.-(r-R0)/max(ring-R0,1e-3)*.6);
  float hb=texture2D(hist,vec2(m*.9+.02,.5)).r;float d2=abs(r-(.22+hb*.11));col+=c3*(.002/(d2+.003))*.8;
  float tk=smoothstep(.35,0.,abs(fract(m*42.)-.5))*step(ring+.03,r)*step(r,ring+.045+s*.13);col+=cc*tk*.45;
  col+=c3*.03/(r*r+.05)*(low*.6+shock*.5)*.25;
  gl_FragColor=vec4(col,1.);}`,
    // Spektrum: weiche, gespiegelte Balken mit hellen Kappen und Spiegelung auf dem Boden (Bass in der Mitte)
    spektrum: FS_SP + `void main(){vec2 p=uv;float x=abs(p.x-.5)*2.;float N=36.;float bi=floor(x*N),fx=fract(x*N);float xs=(bi+.5)/N;
  float s=sp(xs*.95);float pk=texture2D(spec,vec2((floor(xs*.95*19.)+.5)/32.,.5)).g;
  float base=.36;float hgt=s*.52*(.8+energy*.4)+.004;float pkh=max(pk*.52*(.8+energy*.4),hgt)+.014;
  float gap=smoothstep(.1,.2,fx)*smoothstep(.9,.8,fx);
  vec3 cc=mix(c1,c2,x);vec3 col=cbg*.3*smoothstep(1.,0.,abs(p.y-base)*1.5)+vec3(.008);
  float y=p.y-base;
  if(y>=0.){float g=y/hgt;col+=cc*gap*step(y,hgt)*(.3+.8*g*g);
    col+=mix(cc,vec3(1.),.6)*gap*smoothstep(.01,0.,abs(y-hgt))*1.2;
    col+=c3*gap*smoothstep(.005,0.,abs(y-pkh))*.9;
    col+=cc*exp(-max(y-hgt,0.)*20.)*.2*s;}
  else{float yy=-y;col+=cc*gap*step(yy,hgt*.6)*.24*exp(-yy*7.);col+=cc*exp(-yy*30.)*.1;}
  col+=mix(cc,vec3(1.),.3)*smoothstep(.004,0.,abs(y))*.5;
  gl_FragColor=vec4(col,1.);}`,
    // Neon-Tunnel: Flug durch einen Tunnel aus Lichtringen; jeder Beat läuft als Lichtwelle in die Tiefe
    tunnel: `void main(){float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.)*2.;p+=vec2(sin(time*.3),cos(time*.23))*.12;
  float r=length(p)+1e-4,a=atan(p.y,p.x)/6.2831853;float z=.5/r;
  float tw=a+.02*sin(z*.6+time*.3)+time*.02;float zz=z*3.+time*(1.6+energy*3.);
  vec3 hv=texture2D(hist,vec2(clamp(z*.07,0.,1.)*.9+.02,.5)).rgb;
  float ringL=abs(fract(zz)-.5),spoke=abs(fract(tw*12.)-.5);
  float g1=.004/(ringL*.667*r*r+.004),g2=.003/(spoke*.5236*r+.003);
  float fog=smoothstep(.05,.45,r);
  vec3 cr=mix(c1,c2,fract(floor(zz)*.37));
  vec3 col=cr*g1*(.3+hv.r*1.7+pulse*.3)*fog+c3*g2*(.2+hv.b*.9)*fog;
  vec2 cell=vec2(floor(tw*12.),floor(zz));float hc=hash(cell);
  col+=mix(c2,c3,hc)*step(.84-energy*.14,hc)*(.5+.5*sin(time*4.+hc*40.))*.06*fog*(.3+hv.g*2.)*smoothstep(.5,.35,max(ringL,spoke));
  col+=mix(c1,vec3(1.),.5)*.012/(r*r+.012)*(.45+low*.9+shock);
  gl_FragColor=vec4(col,1.);}`,
    // Horizont: Sonne über einem Lichtgitter, das auf einen zufährt; die Berge am Horizont sind das Spektrum
    horizont: FS_SP + `void main(){float A=res.x/res.y;vec2 p=uv;float hz=.42;vec3 col;float x=(p.x-.5)*A;
  if(p.y>hz){float y=p.y-hz;
    col=mix(c1*.3,cbg*.1+vec3(.012,0.,.03),smoothstep(0.,.58,y));
    vec2 g=vec2(x,y)*36.;vec2 gi=floor(g);float h=hash(gi);
    col+=vec3(1.)*step(.94,h)*smoothstep(.12,0.,length(fract(g)-.5-(hash2(gi)-.5)*.6))*(.4+.6*sin(time*2.+h*50.))*smoothstep(.06,.3,y);
    vec2 sc=vec2(x,y-.27);float sr=.21+pulse*.012+low*.02;float sd=length(sc);
    float cut=step(fract((.1-sc.y)*21.-time*.25),clamp((.1-sc.y)*2.6,.08,.62))*step(sc.y,.1);
    float sun=smoothstep(sr,sr-.004,sd)*(1.-cut);
    col=mix(col,mix(c2,c3,clamp(sc.y/sr*.5+.5,0.,1.))*1.25,sun);
    col+=c2*.03/(sd*sd+.06)*(.45+low*.6);
    float mh=sp(abs(x)/(A*.5))*.2*(.7+energy*.5)+.012+.02*noise(vec2(x*9.,1.));
    col=mix(col,cbg*.08+c1*.05,smoothstep(mh+.003,mh,y));
    col+=c3*smoothstep(.006,0.,abs(y-mh))*1.1;}
  else{float y=hz-p.y;float z=.25/(y+.004);float gx=x*z*1.6,gz=z+time*(1.2+energy*2.);
    float lx=abs(fract(gx)-.5),lz=abs(fract(gz)-.5);
    float gzl=.003/(lz*y*y*4.+.003),gxl=.0025/(lx*y*2.5+.0025);
    float beat=texture2D(hist,vec2(clamp(z*.035,0.,1.)*.9+.02,.5)).r;
    col=cbg*.07+c1*.05*max(0.,1.-y*2.);
    col+=c2*(gzl*(.45+beat*1.5)+gxl*.55)*smoothstep(0.,.05,y)*.9;
    col+=c2*.3*exp(-y*30.);
    col+=c3*.14*exp(-abs(x)*5.)*exp(-y*6.)*(.6+.4*sin(y*140.-time*3.));}
  gl_FragColor=vec4(col,1.);}`,
  });

  // Traum: ein kleines neuronales Netz (8 Neuronen breit, 3 Schichten) malt das Bild. Eingang ist der Ort im Bild und ein
  // Zustand aus Zeit und Musik; die Gewichte kommen aus dem Song und wandern langsam. Kein Training, kein Download, läuft im Shader.
  FS_STYLES.traum = `uniform mat4 nw[14];
vec4 act(vec4 x){return x/(1.+abs(x));}
void main(){float A=res.x/res.y;vec2 p=(uv-.5)*vec2(A,1.)*2.;
  vec4 a=vec4(p*1.9,length(p)*2.,1.);
  vec4 z=vec4(sin(time*.11),cos(time*.07),low*1.6-.4,mid*1.6-.4);
  vec4 hA=sin(nw[0]*a+nw[1]*z),hB=act(nw[2]*a+nw[3]*z);
  vec4 nA=act(nw[4]*hA+nw[5]*hB),nB=sin(nw[6]*hA+nw[7]*hB);
  hA=act(nw[8]*nA+nw[9]*nB)+hA*.3;hB=sin(nw[10]*nA+nw[11]*nB);
  vec4 o=.5+.5*sin(nw[12]*hA+nw[13]*hB+vec4(0.,2.1,4.2,1.));
  vec3 col=(c1*o.x+c2*o.y+c3*o.z)/(o.x+o.y+o.z+.25);
  float br=smoothstep(.3,.9,o.w);float iso=abs(fract(o.w*5.+hA.x*.8+hB.y*.5)-.5);float ln=smoothstep(.035,0.,iso)*smoothstep(.15,.5,o.w);
  col=mix(col,vec3(1.),smoothstep(.93,1.,o.w)*.5*(.4+high))*br;
  col=col*.8+mix(col,vec3(1.),.45)*ln*(.5+high*.8+pulse*.4);col+=cbg*.3*(1.-br);
  col*=.8+pulse*.35+energy*.2;
  gl_FragColor=vec4(col,1.);}`;
  function vizDreamWeights(S, d) {
    const key = d?.uri || "x";
    if (viz.nnKey !== key) {
      viz.nnKey = key;
      let h = [...key].reduce((q, ch) => (q * 31 + ch.charCodeAt(0)) >>> 0, 9);
      const rnd = () => { h = (h + 0x6d2b79f5) >>> 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const gauss = () => (rnd() + rnd() + rnd() + rnd() - 2) * 1.2;
      const N = 14 * 16;
      viz.nnBase = new Float32Array(N); viz.nnPh = new Float32Array(N); viz.nnSp = new Float32Array(N); viz.nnW = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const layer = Math.floor(i / 16);
        viz.nnBase[i] = gauss() * (layer < 4 ? 1.7 : layer < 12 ? 1.15 : 1.3);
        viz.nnPh[i] = rnd() * 6.283; viz.nnSp[i] = 0.03 + rnd() * 0.1;
      }
    }
    const amp = 0.3 + (S.lowA ?? S.low ?? 0) * 0.35, t = S.time;
    for (let i = 0; i < viz.nnW.length; i++) viz.nnW[i] = viz.nnBase[i] + amp * Math.sin(t * viz.nnSp[i] + viz.nnPh[i]);
    return viz.nnW;
  }

  function vizShaderKey(style, d) {
    if (style !== "neon") return style;
    const seed = [...(d?.uri || "x")].reduce((a, ch) => (a * 17 + ch.charCodeAt(0)) >>> 0, 3);
    return NEON_VARS[seed % NEON_VARS.length];
  }
  function vizStyleProg(style) {
    viz.styleProgs = viz.styleProgs || {};
    if (!viz.styleProgs[style]) viz.styleProgs[style] = glProgramAsync(viz.gl, VS_QUAD, FS_STYLE_HEAD + FS_STYLES[style]);
    return viz.styleProgs[style]();
  }

  // Cover analysieren: lebendige Hauptfarben, Hintergrundfarbe, Helligkeit/Sättigung + scharfe und unscharfe Textur
  async function vizCover(url) {
    if (!url) return null;
    const im = new Image();
    im.crossOrigin = "anonymous";
    const ok = await new Promise((r) => { im.onload = () => r(true); im.onerror = () => r(false); im.src = url; });
    if (!ok) return null;
    const c = document.createElement("canvas");
    c.width = c.height = 48;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(im, 0, 0, 48, 48);
    const px = x.getImageData(0, 0, 48, 48).data;
    const buckets = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    let lum = 0, sat = 0, n = 0, dr = 0, dg = 0, db = 0;
    for (let i = 0; i < px.length; i += 4) {
      const hx = "#" + [px[i], px[i + 1], px[i + 2]].map((v) => v.toString(16).padStart(2, "0")).join("");
      const h = hexToHsl(hx);
      lum += h.l; sat += h.s; n++;
      dr += px[i]; dg += px[i + 1]; db += px[i + 2];
      const w = (h.s / 100) * (1 - Math.abs(h.l - 55) / 55);
      if (w <= 0.05) continue;
      const bk = buckets[Math.floor(h.h / 30) % 12];
      bk.w += w; bk.r += px[i] * w; bk.g += px[i + 1] * w; bk.b += px[i + 2] * w;
    }
    const best = buckets.filter((b) => b.w > 0).sort((a, b) => b.w - a.w).map((b) => [b.r / b.w / 255, b.g / b.w / 255, b.b / b.w / 255]);
    const avg = [dr / n / 255, dg / n / 255, db / n / 255];
    const boost = (c, l) => { const h = hexToHsl("#" + c.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")); return hsl(h.h, Math.max(55, h.s), l); };
    const main = best[0] || avg;
    const info = {
      img: im,
      c1: boost(main, 58), c2: boost(best[1] || main, 66), c3: boost(best[2] || best[1] || main, 74),
      bg: boost(avg, 14), lum: lum / n, sat: sat / n, hue: hexToHsl("#" + main.map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("")).h,
    };
    // unscharfe Fassung für Hintergründe
    const bc = document.createElement("canvas");
    bc.width = bc.height = 256;
    const bx = bc.getContext("2d");
    bx.filter = "blur(18px) saturate(1.15)";
    bx.drawImage(im, -24, -24, 304, 304);
    info.blur = bc;
    return info;
  }
  function vizUploadCover(info, sfx = "") {
    const gl = viz.gl;
    const up = (unit, src, key) => {
      if (!viz[key]) viz[key] = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, viz[key]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      if (src) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 30, 255]));
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    };
    up(3, info?.img, "coverTex" + sfx);
    up(4, info?.blur, "coverBlurTex" + sfx);
    gl.activeTexture(gl.TEXTURE0);
  }

  // Auto-Stil: passend zu Song (Energie, Stimmung, akustisch, tanzbar) und Cover (Farbe, Helligkeit) – pro Song gleich
  function vizThemeKey(d) { return viz.themeChoice === "auto" ? d?.autoTheme : viz.themeChoice === "none" ? null : viz.themeChoice; }
  // Auswahl-Töpfe: nur flache Stile (Skulptur und 3D nie automatisch), jeder Topf hat mindestens zwei verschiedene Stile
  function vizStylePool(d = viz.data, themeKey = viz.themeKey) {
    const f = d?.feat || {};
    const cv = d?.coverInfo;
    const e = f.energy ?? 0.5, v = f.valence ?? 0.5, ac = f.acoustic ?? 0.3, dn = f.dance ?? 0.5;
    const warm = cv ? cv.hue < 55 || cv.hue > 330 : false, vivid = cv ? cv.sat > 35 : false, dark = cv ? cv.lum < 30 : false;
    let pool;
    if (viz.mode === "calm") pool = ["lava", "regen", "glut"];
    else if (ac > 0.6 || e < 0.35) pool = v < 0.5 ? ["regen", "regen", "glut"] : ["lava", "regen"];
    else if (e > 0.75 && dn > 0.65) pool = vivid ? ["neon", "retro", "mosaik"] : ["neon", "feuer", "mosaik"];
    else if (warm && e > 0.55) pool = ["feuer", "glut", "lava"];
    else if (v < 0.35) pool = dark ? ["regen", "glut"] : ["regen", "lava"];
    else pool = vivid ? ["mosaik", "lava", "neon", "retro"] : ["mosaik", "lava", "glut", "regen"];
    const thStyles = themeKey && VIZ_THEMES[themeKey]?.styles;
    if (thStyles) {
      pool = thStyles.slice();
      if (viz.mode === "calm") { const c = pool.filter((x) => ["lava", "regen", "glut"].includes(x)); if (c.length >= 2) pool = c; }
    }
    const extra = viz.mode === "calm" ? ["netz"] : [...(e > 0.7 ? ["strahlen", "tunnel"] : e > 0.4 ? ["wirbel", "netz"] : ["netz"]), ...(dn > 0.6 ? ["spektrum", "oszi"] : []),
      ...(["retro", "stadt", "nacht"].includes(themeKey) ? ["horizont"] : []), ...(themeKey === "weltraum" ? ["wirbel", "strahlen"] : [])];
    pool = pool.concat(extra.filter((x) => !pool.includes(x)));
    if (!cv) pool = pool.filter((x) => x !== "mosaik"); // Mosaik braucht das Cover
    for (const fb of ["lava", "glut", "regen"]) if (new Set(pool).size < 2 && !pool.includes(fb)) pool.push(fb);
    return pool;
  }
  // Auto-Stil: passend zu Song (Energie, Stimmung, akustisch, tanzbar) und Cover (Farbe, Helligkeit) – pro Song gleich
  const vizLikes = () => store("vizLikes") || {};
  const vizLikeW = (st, L = vizLikes()) => { const v = L[st] || 0; return v <= -3 ? 0 : Math.max(0.1, 1 + v * 0.35); };
  // wählt aus dem Vorrat nach Gewicht; r = Zufallszahl 0…1 (pro Song fest oder frei)
  function vizWeighted(pool, r) {
    const L = vizLikes();
    let ws = pool.map((st) => vizLikeW(st, L));
    if (!ws.some((w) => w > 0)) ws = pool.map(() => 1); // alles abgewählt: trotzdem etwas zeigen
    let x = r * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) if ((x -= ws[i]) < 0) return pool[i];
    return pool[pool.length - 1];
  }
  function vizPickStyle(d = viz.data, themeKey = viz.themeKey) {
    const pool = [...new Set(vizStylePool(d, themeKey))];
    const seed = [...(d?.uri || "x")].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    return vizWeighted(pool, (seed % 9973) / 9973);
  }
  // Daumen hoch/runter für den gezeigten Stil (Tasten + und -)
  function vizLike(delta) {
    const st = delta > 0 ? viz.xf?.style || viz.style : viz.style, L = vizLikes(); // Daumen runter gilt dem Stil, der gerade geht
    L[st] = Math.max(-3, Math.min(3, (L[st] || 0) + delta));
    if (!L[st]) delete L[st];
    store("vizLikes", L);
    const v = L[st] || 0, name = VIZ_STYLES[st] || st;
    vizToast(delta > 0 ? `${name} · more often (${v > 0 ? "+" : ""}${v})` : v <= -3 ? `${name} · no longer picked automatically` : `${name} · less often (${v})`);
    if (delta < 0 && viz.styleChoice === "auto" && !viz.xf && !viz.ghost) vizStartXf(vizAltStyle(st), 1.2);
  }
  // anderer, passender Stil (für den Wechsel bei Drops)
  function vizAltStyle(cur) {
    let pool = [...new Set(vizStylePool())].filter((x) => x !== cur);
    if (!pool.length) pool = VIZ_AUTO_STYLES.filter((x) => x !== cur && (x !== "mosaik" || viz.data?.coverInfo));
    return vizWeighted(pool, Math.random());
  }

  // Werte pro Bild: Equalizer-Balken (aus Bass/Mitten/Höhen + Verlauf) und Lava-Blasen
  function vizUpdateStyleData(s, dt) {
    const gl = viz.gl;
    if (!viz.specBytes) {
      viz.specBytes = new Uint8Array(32 * 4);
      viz.peaks = new Float32Array(32);
      viz.specTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, viz.specTex);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      viz.blobState = Array.from({ length: 10 }, (_, i) => ({ ph: Math.random() * 100, sp: 0.15 + Math.random() * 0.3, r: 0.07 + Math.random() * 0.1, c: i / 9 }));
      viz.blobArr = new Float32Array(40);
    }
    const H = s.hist;
    for (let i = 0; i < 20; i++) {
      const x = i / 19;
      const lag = (k) => H[k][Math.min(H[k].length - 1, Math.floor(i * 1.5))];
      let v = lag("low") * Math.pow(1 - x, 1.4) * 0.95 + lag("mid") * Math.exp(-((x - 0.45) ** 2) / 0.06) * 0.8 + lag("high") * Math.pow(x, 1.1) * 0.75;
      v *= 0.72 + 0.4 * (0.5 + 0.5 * Math.sin(i * 2.3 + s.time * 3.1) * Math.sin(i * 0.7 - s.time * 1.7));
      v = Math.min(1, Math.pow(Math.max(0, v), 1.45) * 0.85 + s.pulse * 0.1 * (1 - x)); // luftiger
      viz.peaks[i] = Math.max(v, viz.peaks[i] - dt * 0.35);
      viz.specBytes[i * 4] = v * 255;
      viz.specBytes[i * 4 + 1] = viz.peaks[i] * 255;
      viz.specBytes[i * 4 + 3] = 255;
    }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, viz.specTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, viz.specBytes);
    gl.activeTexture(gl.TEXTURE0);
    const A = viz.W / viz.H;
    viz.blobState.forEach((b, i) => {
      const band = i % 3 === 0 ? s.lowA ?? s.low : i % 3 === 1 ? s.midA ?? s.mid : s.highA ?? s.high;
      const t = s.time * b.sp + b.ph;
      viz.blobArr[i * 4] = Math.sin(t * 0.9) * A * 0.42 + Math.sin(t * 2.1) * 0.08;
      viz.blobArr[i * 4 + 1] = Math.cos(t * 0.7) * 0.32 + Math.sin(t * 1.7) * 0.06;
      viz.blobArr[i * 4 + 2] = b.r * (0.75 + band * 0.7 + s.pulse * 0.1);
      viz.blobArr[i * 4 + 3] = b.c;
    });
  }

