import * as THREE from './vendor/three.module.min.js';
(function(){
  const host=document.getElementById('compStage3d');
  if(!host) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  let renderer,scene,camera,group,model,raf,mounted=false,built=-1;
  let yaw=0.5,pitch=0.05,velY=0,velX=0,dragging=false,lastX=0,lastY=0,downT=0,moved=0,idle=0,reactT=0,baseScale=1,sick=false;
  let pendingStage=0,pendingSick=false,bodyMats=[],accentMat,accentLight,shellMat;
  let vitality=1,eggMat=null,speckleMats=[],speckleBase=[];
  let sparks=[],visible=true,attempted=false;
  let eyes=[],blinkT=2.4;
  let greetT=1.4,greeting=0;
  let mouths=[],eatT=0;const EAT_DUR=1.1;

  function accentColor(){
    const v=getComputedStyle(host).getPropertyValue('--comp-glow').trim()||'#ff8c5a';
    try{return new THREE.Color(v)}catch(e){return new THREE.Color('#ff8c5a')}
  }
  function S(r,mat){return new THREE.Mesh(new THREE.SphereGeometry(r,28,20),mat)}
  // procedural skin: cream base + soft warm mottle + scattered freckles, so the body reads as a
  // textured creature (front AND back) instead of a flat matte sphere
  let _skin=null;
  function skinTex(){
    if(_skin)return _skin;
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
    x.fillStyle='#fff1de';x.fillRect(0,0,256,256);
    for(let i=0;i<44;i++){const gx=Math.random()*256,gy=Math.random()*256,rr=20+Math.random()*46;
      const g=x.createRadialGradient(gx,gy,0,gx,gy,rr);
      g.addColorStop(0,'rgba(255,210,165,0.16)');g.addColorStop(1,'rgba(255,210,165,0)');
      x.fillStyle=g;x.beginPath();x.arc(gx,gy,rr,0,6.2832);x.fill();}
    const fc=['#f1b187','#e7a071','#ffd2a4','#f7c08f'];
    for(let i=0;i<78;i++){x.globalAlpha=0.28+Math.random()*0.45;x.fillStyle=fc[i%fc.length];
      const fr=0.8+Math.random()*2.4;x.beginPath();x.arc(Math.random()*256,Math.random()*256,fr,0,6.2832);x.fill();}
    x.globalAlpha=1;
    const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;try{t.anisotropy=4;}catch(_){}
    _skin=t;return t;
  }
  function newBody(){const m=new THREE.MeshStandardMaterial({color:0xfff1de,map:skinTex(),roughness:.6,metalness:0,emissive:0x2a1c10,emissiveIntensity:.05});bodyMats.push(m);return m}
  // eggshell speckle map: white base (so the gold colour shows through) + scattered warm spots,
  // so the cracked shell carries the SAME speckled detail as the stage-0 egg
  let _shellTex=null;
  function shellTex(){
    if(_shellTex)return _shellTex;
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');
    x.fillStyle='#ffffff';x.fillRect(0,0,256,256);
    const spots=['#b9824a','#d29a5a','#e6916a','#a86a38','#caa05c'];
    for(let i=0;i<24;i++){x.globalAlpha=0.4+Math.random()*0.4;x.fillStyle=spots[i%spots.length];
      const r=3+Math.random()*9;x.beginPath();x.arc(Math.random()*256,Math.random()*256,r,0,6.2832);x.fill();}
    x.globalAlpha=1;
    const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;try{t.anisotropy=4;}catch(_){}
    _shellTex=t;return t;
  }
  const matBlush=()=>new THREE.MeshStandardMaterial({color:0xff9e7d,roughness:.6,transparent:true,opacity:.85});
  const matLeaf=()=>new THREE.MeshStandardMaterial({color:0x8fd9a8,roughness:.5});
  const matWhite=()=>new THREE.MeshStandardMaterial({color:0xfffaf2,roughness:.55});

  const matEye=()=>new THREE.MeshStandardMaterial({color:0x241712,roughness:.1,metalness:.15});
  const matMouth=()=>new THREE.MeshStandardMaterial({color:0x6b4536,roughness:.5});
  const matMouthDark=()=>new THREE.MeshStandardMaterial({color:0x5a2a26,roughness:.6});
  const matTongue=()=>new THREE.MeshStandardMaterial({color:0xff8a7a,roughness:.5});
  const matSpec=()=>new THREE.MeshBasicMaterial({color:0xfffaf2});
  // cute face: big glossy eyes + double catchlights + coral blush + a content smile (the personality)
  function addFace(g,o){
    const ex=o.ex,ez=o.ez,er=o.eyeR;
    for(const sx of [-1,1]){
      const eye=S(er,matEye());eye.scale.set(1,1.12,0.85);eye.userData.baseSY=1.12;eye.position.set(sx*ex,o.eyeY,ez);
      const c1=new THREE.Mesh(new THREE.SphereGeometry(er*0.34,10,8),matSpec());c1.position.set(-sx*er*0.2,er*0.42,er*1.05);eye.add(c1);
      const c2=new THREE.Mesh(new THREE.SphereGeometry(er*0.15,8,6),matSpec());c2.position.set(sx*er*0.26,-er*0.24,er*1.0);eye.add(c2);
      g.add(eye);eyes.push(eye);
      const b=S(er*1.0,matBlush());b.scale.set(1.3,0.66,0.4);b.position.set(sx*o.blushX,o.blushY,(o.blushZ||ez*0.95));g.add(b);
    }
    const sm=new THREE.Mesh(new THREE.TorusGeometry(o.smileR,o.smileR*0.17,8,20,Math.PI),matMouth());
    sm.rotation.z=Math.PI;sm.position.set(0,o.smileY,(o.smileZ||ez));g.add(sm);
    // openable mouth so she can eat: a dark cavity + tongue, hidden behind the smile until she chews
    const my=o.smileY-o.smileR*0.18,mz=(o.smileZ||ez)+0.01;
    const mo=new THREE.Mesh(new THREE.SphereGeometry(o.smileR*0.95,16,12),matMouthDark());
    mo.scale.set(1.0,0.05,0.6);mo.position.set(0,my,mz);g.add(mo);
    const tg=new THREE.Mesh(new THREE.SphereGeometry(o.smileR*0.5,12,10),matTongue());
    tg.scale.set(1,0.5,0.7);tg.position.set(0,my-o.smileR*0.1,mz+0.01);tg.visible=false;g.add(tg);
    mouths.push({smile:sm,mouth:mo,tongue:tg});
  }
  function face(g,r,eyeY){
    addFace(g,{ex:r*0.36,ez:r*0.84,eyeR:r*0.16,eyeY:eyeY,smileR:r*0.17,smileY:eyeY-r*0.34,smileZ:r*0.86,blushX:r*0.6,blushY:eyeY-r*0.32});
  }
  function sprout(g,y){
    const stem=new THREE.Mesh(new THREE.CylinderGeometry(0.025,0.04,0.32,8),matLeaf());stem.position.set(0,y+0.14,0);g.add(stem);
    const leaf=S(0.12,matLeaf());leaf.scale.set(0.5,1.1,0.25);leaf.position.set(0.08,y+0.26,0);leaf.rotation.z=-0.5;g.add(leaf);
  }
  function arms(g,r){
    const aL=S(r*0.22,newBody());aL.position.set(-r*0.95,-r*0.15,r*0.25);g.add(aL);
    const aR=S(r*0.22,newBody());aR.position.set(r*0.95,-r*0.15,r*0.25);g.add(aR);
  }
  function feet(g,r){
    const fL=S(r*0.26,newBody());fL.scale.set(1,0.55,1.2);fL.position.set(-r*0.42,-r*0.92,r*0.15);g.add(fL);
    const fR=S(r*0.26,newBody());fR.scale.set(1,0.55,1.2);fR.position.set(r*0.42,-r*0.92,r*0.15);g.add(fR);
  }
  // back detail so the rear isn't bare when she's spun around: a small curled tail + spine freckles
  function tail(g,r){
    const t=S(r*0.27,newBody());t.scale.set(0.8,0.78,1.15);t.position.set(0,-r*0.5,-r*0.86);g.add(t);
    const tip=S(r*0.14,newBody());tip.position.set(0,-r*0.34,-r*1.06);g.add(tip);
  }
  function backMarks(g,r){
    const mk=()=>new THREE.MeshStandardMaterial({color:0xf1b187,roughness:.6,transparent:true,opacity:.5});
    for(const a of [[r*0.34,0.10],[r*0.04,0.13],[-r*0.26,0.09]]){
      const d=new THREE.Mesh(new THREE.SphereGeometry(r*a[1],12,10),mk());
      d.position.set(0,a[0],-r*0.93);d.scale.set(1.5,1.0,0.4);g.add(d);
    }
  }
  function spark(g,x,y,z,s){const m=new THREE.Mesh(new THREE.OctahedronGeometry(s||0.1),accentMat);m.position.set(x,y,z);g.add(m);}

  function disposeModel(){
    if(!model)return;
    model.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material&&o.material.dispose)o.material.dispose();});
    group.remove(model);model=null;
  }
  function build(st){
    bodyMats=[];eyes=[];mouths=[];
    const ac=accentColor();
    accentMat=new THREE.MeshStandardMaterial({color:ac,roughness:.3,emissive:ac,emissiveIntensity:.45,metalness:.2});
    shellMat=new THREE.MeshStandardMaterial({color:0xffbf3d,map:shellTex(),roughness:.5,metalness:.04,emissive:0xffbf3d,emissiveIntensity:.06}); // GOLD speckled eggshell — colour AND speckle detail consistent with the stage-0 egg, for every broken-shell piece (hatchling + critter)
    if(accentLight)accentLight.color.set(ac);
    disposeModel();
    const m=model=new THREE.Group();
    if(st===0){
      speckleMats=[];speckleBase=[];
      eggMat=new THREE.MeshStandardMaterial({color:0xfff1de,roughness:.5,metalness:.04,emissive:0x000000,emissiveIntensity:.05});
      const egg=new THREE.Mesh(new THREE.SphereGeometry(1,40,30),eggMat);egg.scale.set(0.86,1.12,0.86);m.add(egg);
      // patterned shell: spots spread over the surface (fibonacci), warm palette + accent
      const palette=[0xff9e7d,0xffce7a,0xc98a5a];
      const N=15;
      for(let i=0;i<N;i++){
        const yy=1-(i/(N-1))*2,rad=Math.sqrt(Math.max(0,1-yy*yy)),th=i*2.399963;
        const dir=new THREE.Vector3(Math.cos(th)*rad,yy,Math.sin(th)*rad);
        const sz=0.05+((i*37)%5)*0.013;
        const baseC=(i%4===0)?ac.clone():new THREE.Color(palette[i%palette.length]);
        const mat=new THREE.MeshStandardMaterial({color:baseC.clone(),roughness:.55,transparent:true,opacity:.8});
        speckleMats.push(mat);speckleBase.push(baseC);
        const dot=new THREE.Mesh(new THREE.SphereGeometry(sz,12,10),mat);
        dot.position.set(dir.x*0.86*0.99,dir.y*1.12*0.99,dir.z*0.86*0.99);
        dot.lookAt(0,0,0);dot.scale.set(1,1,0.45);
        m.add(dot);
      }
    } else if(st===1){
      // HATCHLING — she pips the shell: her head peeks out the cracked-open top (just a part of her)
      const R=0.96,phiCut=Math.PI*0.40,sx=0.92,sy=1.16;
      const cup=new THREE.Mesh(new THREE.SphereGeometry(R,40,28,0,Math.PI*2,phiCut,Math.PI-phiCut),shellMat);
      cup.scale.set(sx,sy,sx);m.add(cup);
      const rimR=R*Math.sin(phiCut)*sx, rimY=R*Math.cos(phiCut)*sy;
      // jagged broken rim around the shell mouth (shared eggshell colour)
      for(let i=0;i<14;i++){const a=i/14*Math.PI*2;
        const tooth=new THREE.Mesh(new THREE.ConeGeometry(R*0.13,R*0.2,6),shellMat);
        tooth.position.set(Math.cos(a)*rimR,rimY+R*0.02,Math.sin(a)*rimR);m.add(tooth);}
      // her head emerging — face peeks above the rim
      const head=S(R*0.74,newBody());head.position.set(0,rimY+R*0.40,0);m.add(head);
      addFace(m,{ex:R*0.27,ez:R*0.62,eyeR:R*0.135,eyeY:rimY+R*0.50,smileR:R*0.12,smileY:rimY+R*0.30,smileZ:R*0.66,blushX:R*0.46,blushY:rimY+R*0.40,blushZ:R*0.6});
      sprout(m,rimY+R*0.98);
      // the popped-off lid leaning against the side
      const lid=new THREE.Mesh(new THREE.SphereGeometry(R*0.55,24,16,0,Math.PI*2,0,Math.PI*0.55),shellMat);
      lid.scale.set(sx*0.85,sy*0.7,sx*0.85);lid.position.set(R*0.82,rimY-R*0.02,R*0.16);lid.rotation.set(0.4,0,-1.05);m.add(lid);
    } else if(st===2){
      // CRITTER — hatched: the FACE is unlocked (eyes + blush + smile). No limbs yet.
      const r=0.86,b=S(r,newBody());b.scale.set(1,0.96,1);m.add(b);
      face(m,r,0.12);sprout(m,r*0.9);backMarks(m,r);
      const shell=new THREE.Mesh(new THREE.SphereGeometry(r*1.06,28,18,0,Math.PI*2,Math.PI*0.55,Math.PI*0.45),shellMat);
      shell.position.y=-r*0.2;m.add(shell);
    } else if(st===3){
      // COMPANION — limbs unlocked: arms + feet
      const r=0.92,b=S(r,newBody());m.add(b);
      face(m,r,0.1);arms(m,r);feet(m,r);sprout(m,r*0.94);tail(m,r);backMarks(m,r);
    } else {
      const r=1.0,b=S(r,newBody());m.add(b);
      face(m,r,0.1);arms(m,r);feet(m,r);tail(m,r);
      const eL=S(r*0.32,newBody());eL.position.set(-r*0.5,r*0.92,0);m.add(eL);
      const eR=S(r*0.32,newBody());eR.position.set(r*0.5,r*0.92,0);m.add(eR);
      const crown=new THREE.Mesh(new THREE.TorusGeometry(r*0.42,r*0.07,10,24),accentMat);crown.position.set(0,r*1.15,0);crown.rotation.x=Math.PI/2;m.add(crown);
      for(let i=0;i<5;i++){const cs=new THREE.Mesh(new THREE.ConeGeometry(r*0.09,r*0.22,8),accentMat);const a=i/5*Math.PI*2;cs.position.set(Math.cos(a)*r*0.42,r*1.28,Math.sin(a)*r*0.42);m.add(cs);}
      const wL=S(r*0.5,matWhite());wL.scale.set(0.18,0.9,0.6);wL.position.set(-r*1.05,r*0.1,-r*0.3);wL.rotation.z=0.5;m.add(wL);
      const wR=S(r*0.5,matWhite());wR.scale.set(0.18,0.9,0.6);wR.position.set(r*1.05,r*0.1,-r*0.3);wR.rotation.z=-0.5;m.add(wR);
      spark(m,r*1.2,r*0.6,r*0.4,0.1);spark(m,-r*1.1,r*0.9,r*0.2,0.08);spark(m,r*0.2,r*1.5,r*0.5,0.07);
    }
    // recenter on bounding box + normalize size: consistent framing, gentle growth per stage
    const box=new THREE.Box3().setFromObject(m);
    const c=box.getCenter(new THREE.Vector3());
    m.position.set(-c.x,-c.y,-c.z);
    const size=box.getSize(new THREE.Vector3());
    const maxd=Math.max(size.x,size.y,size.z)||1;
    const TARGET=[2.0,2.15,2.35,2.55,2.8][st];
    baseScale=TARGET/maxd;
    group.add(m);group.scale.setScalar(baseScale);
    built=st;applySick();
  }
  // contrast curve (smoothstep): makes small day-to-day hp drift read as a clear color swing
  function steep(v){v=Math.max(0,Math.min(1,v));return v*v*(3-2*v);}
  // egg base hue drifts with vitality (hp): neglected washed grey-khaki -> cream -> thriving rich gold
  function eggBaseColor(v){
    const low=new THREE.Color(0xc4bca8),mid=new THREE.Color(0xfff1de),hi=new THREE.Color(0xffbf3d);
    const c=new THREE.Color();
    if(v>=0.5)c.copy(mid).lerp(hi,(v-0.5)/0.5);else c.copy(low).lerp(mid,Math.max(0,v)/0.5);
    return c;
  }
  // recolor the egg shell + speckle pattern from current vitality/sick (no rebuild -> smooth daily drift)
  function applyEggState(){
    if(built!==0)return;
    const v=steep(Math.max(0,Math.min(1,vitality))); // steepened so behaviour shifts read dramatically
    const base=eggBaseColor(v);
    if(sick)base.lerp(new THREE.Color(0x9fb074),0.6);
    if(eggMat){eggMat.color.copy(base);eggMat.roughness=0.72-0.34*v;eggMat.emissive.copy(base);eggMat.emissiveIntensity=(sick?0.02:0.04)+0.16*v;}
    const grey=new THREE.Color(0x8f897d),sickC=new THREE.Color(0x7e8a5f);
    const vivid=sick?0.12:(0.12+0.88*v);
    speckleMats.forEach((m,i)=>{const col=(speckleBase[i]||new THREE.Color(0xffffff)).clone().lerp(grey,1-vivid);if(sick)col.lerp(sickC,0.45);m.color.copy(col);m.opacity=0.28+0.62*v;});
  }
  function applySick(){
    bodyMats.forEach(m=>{m.color.setRGB(sick?0.86:1,sick?0.85:0.945,sick?0.83:0.87);m.emissiveIntensity=sick?0.02:0.05;});
    if(accentLight)accentLight.intensity=sick?0.25:0.9;
    if(accentMat)accentMat.emissiveIntensity=sick?0.12:0.45;
    if(built===0)applyEggState();
  }
  // ---- battery: run the render loop only while on-screen and tab-visible ----
  function setRunning(){if(mounted&&visible&&!document.hidden&&!raf)raf=requestAnimationFrame(animate);}
  // ---- celebration sparkles: reward pop on feed / streak / evolution ----
  function initSparks(){
    const ac=accentColor(),geo=new THREE.OctahedronGeometry(0.11);
    for(let i=0;i<16;i++){
      const mat=new THREE.MeshStandardMaterial({color:ac.clone(),emissive:ac.clone(),emissiveIntensity:1.0,roughness:0.2,metalness:0.2,transparent:true,opacity:0,depthWrite:false});
      const mesh=new THREE.Mesh(geo,mat);mesh.visible=false;scene.add(mesh);
      sparks.push({mesh,vx:0,vy:0,vz:0,spin:0.15,life:0,max:1});
    }
  }
  // bloom a tight ring of sparks IN FRONT of the egg so they read on a small stage and never hide behind it
  function celebrate(intensity){
    if(!mounted||!sparks.length)return;
    intensity=Math.max(0,Math.min(1,typeof intensity==='number'?intensity:0.5));
    const ac=accentColor(),n=Math.round(7+intensity*(sparks.length-7)),speed=0.6+intensity*0.7;
    for(let i=0;i<n;i++){
      const s=sparks[i];
      const a=(i/n)*Math.PI*2+Math.random()*0.5,rad=0.45+Math.random()*0.35;
      s.mesh.position.set(Math.cos(a)*rad,Math.sin(a)*rad*0.95,0.45+Math.random()*0.45);
      const sp=speed*(0.7+Math.random()*0.6);
      s.vx=Math.cos(a)*sp;s.vy=Math.sin(a)*sp+0.45;s.vz=Math.random()*0.25;
      s.spin=0.12+Math.random()*0.3;s.life=s.max=0.6+intensity*0.35+Math.random()*0.18;
      s.mesh.material.color.copy(ac);s.mesh.material.emissive.copy(ac);
      s.mesh.scale.setScalar(0.85+Math.random()*0.7);s.mesh.material.opacity=1;s.mesh.visible=true;
    }
    idle=0;reactT=Math.max(reactT,0.55);setRunning();
  }
  function updateSparks(dt){
    for(const s of sparks){
      if(s.life<=0)continue;
      s.life-=dt;
      s.mesh.position.x+=s.vx*dt;s.mesh.position.y+=s.vy*dt;s.mesh.position.z+=s.vz*dt;
      s.vy-=1.4*dt;s.vx*=0.985;s.vz*=0.985;
      s.mesh.rotation.x+=s.spin;s.mesh.rotation.y+=s.spin*0.8;
      const t=Math.max(0,s.life/s.max);s.mesh.material.opacity=t;s.mesh.scale.setScalar(0.45+0.7*t);
      if(s.life<=0)s.mesh.visible=false;
    }
  }
  function sizeRenderer(){
    if(!renderer)return;
    const w=host.clientWidth||220,h=host.clientHeight||220;
    renderer.setSize(w,h,false);
    if(camera){camera.aspect=w/h;camera.updateProjectionMatrix();}
  }
  function bindPointer(){
    host.addEventListener('pointerdown',e=>{dragging=true;host.classList.add('dragging','touched');lastX=e.clientX;lastY=e.clientY;downT=Date.now();moved=0;velY=0;velX=0;try{host.setPointerCapture(e.pointerId)}catch(_){}});
    host.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-lastX,dy=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);yaw+=dx*0.01;pitch+=dy*0.008;velY=dx*0.01;velX=dy*0.008;idle=0});
    host.addEventListener('pointerup',()=>{if(!dragging)return;dragging=false;host.classList.remove('dragging');idle=0;const dt=Date.now()-downT;if(moved<7&&dt<350&&window.openCompPop)window.openCompPop();});
    host.addEventListener('pointercancel',()=>{dragging=false;host.classList.remove('dragging')});
  }
  function animate(){
    if(!mounted||!visible||document.hidden){raf=null;return;} // battery: self-pause off-screen / tab hidden
    raf=requestAnimationFrame(animate);
    if(!dragging){yaw+=velY;pitch+=velX;velY*=0.93;velX*=0.93;idle+=1/60;}
    pitch=Math.max(-0.55,Math.min(0.55,pitch));
    // idle "hello": a friendly wave-tilt + little hop on a timer (replaces the old auto-spin)
    let gz=0,ghop=0;
    if(!reduce){
      if(!dragging){greetT-=1/60;if(greetT<=0&&greeting<=0&&eatT<=0){
        if(Math.random()<0.55)greeting=1.3;else eatT=EAT_DUR; // alternate idle: wave hello / have a nibble
        greetT=3.4+Math.random()*2.8;}}
      if(greeting>0){greeting-=1/60;const p=1-Math.max(0,greeting)/1.3,env=Math.sin(p*Math.PI);
        gz=Math.sin(p*Math.PI*4)*0.22*env;ghop=Math.abs(Math.sin(p*Math.PI*2))*0.11*env;}
    }
    // eating: chew the mouth open/closed and flash the tongue (feed feedback + idle nibbles)
    if(mouths.length){
      let open=0;
      if(eatT>0){eatT-=1/60;const p=1-Math.max(0,eatT)/EAT_DUR,env=Math.sin(Math.max(0,Math.min(1,p))*Math.PI);
        open=(0.5+0.5*Math.sin(p*Math.PI*6))*env;}
      for(const mt of mouths){mt.mouth.scale.y=0.05+open*0.95;mt.tongue.visible=open>0.3;mt.smile.visible=open<0.2;}
    }
    if(group){
      group.rotation.y=yaw;group.rotation.x=pitch;group.rotation.z=gz;
      group.position.y=(reduce?0:Math.sin(performance.now()/700)*0.06)+ghop;
      if(built===0&&model)model.rotation.z=reduce?0:Math.sin(performance.now()/560)*0.06*(0.12+0.88*steep(vitality));
      let k=1;if(reactT>0){reactT-=1/60;k=1+Math.sin((1-Math.max(0,reactT)/0.5)*Math.PI)*0.16;}
      group.scale.setScalar(baseScale*k);
    }
    if(!reduce&&eyes.length){blinkT-=1/60;let sy=1;if(blinkT<0){const bt=-blinkT;if(bt<0.12){sy=1-Math.sin(bt/0.12*Math.PI)*0.9;}else{blinkT=2.2+Math.random()*3.6;}}for(const e of eyes){e.scale.y=e.userData.baseSY*sy;}}
    updateSparks(1/60);
    renderer.render(scene,camera);
  }
  function initScene(){
    try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});}catch(e){return false}
    if(!renderer||!renderer.getContext())return false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    renderer.setClearColor(0x000000,0);
    host.appendChild(renderer.domElement);
    scene=new THREE.Scene();
    camera=new THREE.PerspectiveCamera(38,1,0.1,100);camera.position.set(0,0,5.0);camera.lookAt(0,0,0);
    scene.add(new THREE.AmbientLight(0xffffff,0.78));
    const key=new THREE.DirectionalLight(0xffffff,1.05);key.position.set(2,3,2.5);scene.add(key);
    const fill=new THREE.DirectionalLight(0xffe9d6,0.35);fill.position.set(-2,-1,1);scene.add(fill);
    accentLight=new THREE.PointLight(accentColor(),0.9,12);accentLight.position.set(-1.6,1.1,1.8);scene.add(accentLight);
    group=new THREE.Group();scene.add(group);
    sizeRenderer();initSparks();build(pendingStage);bindPointer();
    window.addEventListener('resize',sizeRenderer);
    document.addEventListener('visibilitychange',setRunning);
    host.classList.add('has-3d');return true;
  }
  window.mochiko3d={
    setStage(st,s,hp){pendingStage=Math.max(0,Math.min(4,st|0));pendingSick=!!s;sick=pendingSick;if(typeof hp==='number')vitality=Math.max(0,Math.min(1,hp/100));if(mounted){if(built!==pendingStage)build(pendingStage);else applySick();setRunning();}},
    react(){idle=0;reactT=0.5;eatT=EAT_DUR;celebrate(0.4);},
    celebrate(n){celebrate(n);}
  };
  const io=new IntersectionObserver((es)=>{es.forEach(e=>{
    if(e.isIntersecting&&!attempted){attempted=true;mounted=initScene();}
    visible=e.isIntersecting;setRunning(); // pause off-screen, resume on scroll-in
  });},{rootMargin:'200px'});
  io.observe(host);
})();
