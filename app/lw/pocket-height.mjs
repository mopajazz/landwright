// Where the height number stands while a brush is working: beside the brush, a
// little above the finger. Never above the brush, because a hill grows straight up
// from the finger and the number would cover its top.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),GAP=14,LIFT=26,FAR=96;

// `reach` is how far the brush extends on screen, `area` the part of the screen the
// number may use. `side` is where it stood before, so that it doesn't hop about.
export function besideBrush(finger,reach,size,area,side='left'){
 const gap=Math.min(reach,FAR)+GAP,at={left:finger.x-gap-size.w,right:finger.x+gap};
 const fits=s=>at[s]>=area.x0&&at[s]+size.w<=area.x1,other=side==='left'?'right':'left';
 if(!fits(side))side=fits(other)?other:finger.x-area.x0>area.x1-finger.x?'left':'right';
 return {side,x:clamp(at[side],area.x0,area.x1-size.w),y:clamp(finger.y-size.h/2-LIFT,area.y0,area.y1-size.h)};
}
