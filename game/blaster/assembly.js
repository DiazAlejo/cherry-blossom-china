'use strict';
// A loaded dart is the blaster's own half-length kind: the same shape with 36 mm taken out of the straight foam and the cup squeezed to the bore
const SHORT=.036,loadGeo=(()=>{const g=dartGeo.clone(),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),k=min(1,DART.r/(hypot(x,y)||1));p.setXYZ(i,x*k,y*k,z>.04?z-(DART.len-SHORT):z)}return g})();
function blaster({way}){const g=new THREE.Group(),mat=gunMats[way],P={g},add=(geo,m=mat,to=g)=>{const o=new THREE.Mesh(geo,m);to.add(o);return o};
  add(GG.body);add(GG.marks,marksOf[way]);P.bolt=add(GG.bolt);P.charge=add(GG.charge);P.trigger=add(GG.trigger);add(GG.glass,glassMat).renderOrder=4;
  // the magazine turns about its own middle when it drops, so its parts hang from there
  const mag=P.mag=new THREE.Group(),smoke=ARMS.ways[way].colors[slotOfGun('smoked_polycarbonate')];g.add(mag);mag.position.copy(MAGC);
  const foam=P.foam=new THREE.InstancedMesh(loadGeo,dartMat,LOAD),shell=add(GG.smoke,Std({color:new Col(...smoke),roughness:.1,transparent:true,opacity:.4,depthWrite:false},'plain'),mag);shell.renderOrder=3;add(GG.mag,mat,mag);P.follower=add(GG.follower,mat,mag);mag.add(foam);foam.frustumCulled=false;
  for(const o of mag.children)if(o!==P.follower&&o!==foam)o.position.copy(MAGC).negate();
  const hang=(o,[f,y,a],x=0)=>{o.position.set(x-MAGC.x,y-MAGC.y,-f-MAGC.z);o.rotation.x=a},A=new THREE.Object3D(),B=new THREE.Object3D();
  // n darts of a team's color in the magazine, each staying in its own column; rise 0..1 is how far they have climbed to the feed lips
  P.showDarts=(n,rise=1,team=0)=>{if(n===P.shown&&rise===P.rise&&team===P.team)return;if(team!==P.team){P.round.setColorAt(0,FOAM[team]);P.round.instanceColor.needsUpdate=true}P.shown=n;P.rise=rise;P.team=team;foam.count=n;const S=ARMS.stack,F=ARMS.followerAt,next=i=>S[min(i+1,LOAD-1)];for(let i=0;i<n;i++){const side=(LOAD-n+i)%2?-1:1;hang(A,S[i],side*abs(S[i][3]));hang(B,next(i),side*abs(next(i)[3]));A.position.lerp(B.position,1-rise);A.quaternion.slerp(B.quaternion,1-rise);A.translateZ(-SHORT/2);A.updateMatrix();foam.setMatrixAt(i,A.matrix);foam.setColorAt(i,FOAM[team])}foam.instanceMatrix.needsUpdate=true;if(foam.instanceColor)foam.instanceColor.needsUpdate=true;
    hang(P.follower,F[n]);if(rise<1){hang(B,F[n+1]);P.follower.position.lerp(B.position,1-rise)}};
  P.round=new THREE.InstancedMesh(loadGeo,dartMat,1);P.round.setMatrixAt(0,new M4());P.round.frustumCulled=false;g.add(P.round);
  P.showDarts(LOAD);return P}
const vmG=BL.map(b=>{const P=blaster(b);P.g.visible=false;vmScene.add(P.g);return P});
