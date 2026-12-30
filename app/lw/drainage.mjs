// Priority flood from the perimeter. Earlier insertions break ties on flats,
// so every parent chain terminates even across a broad, level lake.
export function drainage(bed,w,h,sea){
 const count=w*h, surface=new Float32Array(count), parent=new Int32Array(count).fill(-2);
 const rank=new Int32Array(count),heap=new Int32Array(count);
 let len=0,num=0;
 const before=(i,j)=>surface[i]<surface[j]||surface[i]===surface[j]&&rank[i]<rank[j];
 function push(i,p){
  if(parent[i]!==-2)return;
  parent[i]=p;rank[i]=num++;surface[i]=Math.max(bed[i],p<0?sea:surface[p]);
  let n=len++;
  while(n){const a=(n-1)>>1;if(!before(i,heap[a]))break;heap[n]=heap[a];n=a}
  heap[n]=i;
 }
 for(let x=0;x<w;x++){push(x,-1);push(count-w+x,-1)}
 for(let y=1;y<h-1;y++){push(y*w,-1);push(y*w+w-1,-1)}
 const dirs=[1,-1,w,-w,w+1,w-1,1-w,-1-w];
 while(len){
  const i=heap[0],last=heap[--len];let n=0;
  while(n*2+1<len){
   let k=n*2+1;if(k+1<len&&before(heap[k+1],heap[k]))k++;
   if(!before(heap[k],last))break;
   heap[n]=heap[k];n=k;
  }
  heap[n]=last;
  for(const d of dirs){
   const j=i+d;
   if(j>=0&&j<count&&Math.abs(j%w-i%w)<=1)push(j,i);
  }
 }
 return {surface,parent};
}
