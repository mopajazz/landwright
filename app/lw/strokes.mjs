// One stroke of Raise, Lower, Smooth or Flatten, from press to release, the same
// in Pocket and Studio. A stroke knows its
//   tool ('raise', 'lower', 'smooth' or 'flatten'), brush, r (reach) and strength,
//   pre (the ground before it), floor and ceiling, for Flatten target and edges,
//   steepest, on a map whose hills do not depend on its size (see raiseGround),
//   line (it is a straight one), start, moved and dragged (see holdAmount),
//   q (where the pointer is on the map, null when it is off it).
// The app turns each dab(p, amount, from) into a call of sculpt.
import {flattenGround,raiseGround,smoothGround,tipOf} from 'lw/brush-shapes.mjs'
import {holdAmount,LONGEST_FRAME,sampleBlend,sweepRidge} from 'lw/sculpt.mjs'

const mix=(a,b,t)=>a+(b-a)*t

export const raises=({tool})=>tool==='raise'||tool==='lower'
// A soft ridge grows behind the moving tip. The tail stays tapered when it stops.
export const feathered=stroke=>raises(stroke)&&stroke.brush.kind==='soft'&&!stroke.line

// How far apart the dabs of Smooth and Flatten lie. Seen from afar (see brushShape)
// they lie farther apart, so a drag across the screen takes no more of them.
const spacing=({r,brush})=>Math.min(3*(brush.grain||1),r*.6)

// Works heights a, on map n, at p or all the way there from another point.
export function sculpt(a,n,stroke,p,amount=1,from=p){
 const {tool,brush,r,strength,pre,floor,ceiling,target,edges,steepest}=stroke,push=strength*amount
 if(raises(stroke))raiseGround(a,n,p,r,{brush,dir:tool==='raise'?1:-1,push,pre,floor,ceiling,from,taper:feathered(stroke),steepest})
 else if(tool==='smooth')smoothGround(a,n,p,r,{push,from,grain:brush.grain})
 else flattenGround(a,n,p,r,{brush,push,from,target:Math.max(floor,Math.min(ceiling,target)),edges})
}

// What the pointer passed on its way from a to b.
export function sculptAlong(stroke,a,b,dab){
 if(feathered(stroke)){stroke.tip??=tipOf(stroke.brush,stroke.r);sweepRidge(stroke,a,b,dab)}
 else if(raises(stroke))dab(b,1,a)
 else sampleBlend(a,b,stroke.r,dab,spacing(stroke))
}

// What a brush adds because it is still down. Call this once per frame.
export function keepSculpting(stroke,now,dt,dab){
 const {q}=stroke
 if(!q){stroke.built=null;return}
 if(raises(stroke)){
  // Spread along the path since the last frame, so that a quick drag stays smooth.
  const amount=holdAmount(stroke,now,dt),from=stroke.built||q
  stroke.built=q
  if(!amount)return
  const n=Math.max(1,Math.ceil(Math.hypot(q.x-from.x,q.y-from.y)/Math.max(1,stroke.r*.25)))
  for(let j=1;j<=n;j++)dab({x:mix(from.x,q.x,j/n),y:mix(from.y,q.y,j/n)},amount/n,null)
  return
 }
 const rest=now-(stroke.moved||stroke.start)-180
 if(rest<=0)return
 stroke.credit=(stroke.credit||0)+Math.min(rest,dt,LONGEST_FRAME)*.06
 for(;stroke.credit>=1;stroke.credit--)dab(q)
}

// How many dabs' worth a straight line lays at once. Smooth and Flatten do as much
// to each spot as a pass by hand would.
export const linePass=stroke=>raises(stroke)?1:2*stroke.r/spacing(stroke)
