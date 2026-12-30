import {dims} from 'lw/grid.mjs';
export const MAX_WATER_DROPS = 32;

// Reuse the same flood-fill buffers for each drop. Commit to the water
// field only after confirming that no below-level path reaches the edge.
export function createBasinFill(grid) {
  const {w: size, h: rows} = dims(grid);
  const seen = new Uint8Array(size * rows);
  const queue = new Int32Array(size * rows);

  return function fillBasin(bed, seed, level, field, at = seed) {
    if (!(bed[seed] < level)) return false;
    seen.fill(0);
    queue[0] = seed;
    seen[seed] = 1;
    let tail = 1;

    function visit(i) {
      if (seen[i] || !(bed[i] < level)) return;
      seen[i] = 1;
      queue[tail++] = i;
    }

    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % size;
      if (x === 0 || x === size - 1 || i < size || i >= bed.length - size) return false;
      visit(i - 1);
      visit(i + 1);
      visit(i - size);
      visit(i + size);
    }

    if (field) for (let i = 0; i < tail; i++) {
      const cell = queue[i];
      field[cell] = Math.max(field[cell], level);
    }
    return !!seen[at];
  };
}

// A deliberate cut supplies water even inland. Visit only below-sea components
// touched by this stroke. Open water refills from the edge on load. Closed
// water uses the same saved basin and drain controls as a manual basin fill.
export function floodCuts(bed, grid, sea, seeds, field, drops, pours) {
  const {w,h}=dims(grid), seen=new Uint8Array(bed.length), queue=new Int32Array(bed.length)
  const existing=new Set(drops.filter(d=>d.level===sea).map(d=>d.cell))
  let filled=0
  for(const seed of seeds){
    if(seen[seed]||bed[seed]>=sea)continue
    let count=0,open=false,saved=false,deepest=seed
    const visit=i=>{
      if(!seen[i]&&bed[i]<sea){seen[i]=1;queue[count++]=i}
    }
    visit(seed)
    for(let head=0;head<count;head++){
      const i=queue[head],x=i%w
      if(existing.has(i))saved=true
      if(bed[i]<bed[deepest])deepest=i
      if(!x||x===w-1||i<w||i>=w*(h-1))open=true
      if(x)visit(i-1)
      if(x+1<w)visit(i+1)
      if(i>=w)visit(i-w)
      if(i<w*(h-1))visit(i+w)
    }
    if(!open&&!saved&&drops.length<MAX_WATER_DROPS){
      drops.push({cell:deepest,level:sea})
      saved=true
    }
    for(let j=0;j<count;j++){
      const i=queue[j],room=sea-bed[i]-field.depth[i]
      if(room>0){field.add(i,room);filled++}
      // After the basin limit, store a finite pour using the existing format.
      if(!open&&!saved)pours[i]=Math.max(pours[i],sea-bed[i])
    }
  }
  return filled
}
