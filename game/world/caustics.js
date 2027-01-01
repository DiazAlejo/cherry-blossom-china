// A scalar net of focused light, shared by match water and the hub basin.
const CAUSTIC_NET = `float causticNet(vec2 at,float t){
 vec2 p=mod(at*1.848,6.2832)-250.,i=p;float c=1.;for(int n=1;n<5;n++){float k=t*(1.-3.5/float(n));i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x));c+=1./length(vec2(p.x*.005/sin(i.x+k),p.y*.005/cos(i.y+k)));}
 c=pow(abs(1.17-pow(c*.2,1.4)),8.);return min(c,1.);}
`;
