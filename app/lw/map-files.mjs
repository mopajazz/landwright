// The files a map can be downloaded as, besides a picture.

// The page has the shape of the map, so there is no paper to choose. In points,
// 72 to the inch, it fits inside the margins of both Letter and A4.
const SHORT=7.5*72,LONG=10*72;
function pageFor(wide,high){
 const [w,h]=wide>high?[LONG,SHORT]:[SHORT,LONG],fit=Math.min(w/wide,h/high);
 return [wide*fit,high*fit].map(side=>+side.toFixed(2));
}
// How many dots across the picture needs to print sharply.
export const printDots=(wide,high)=>Math.round(pageFor(wide,high)[0]/72*300);

const hex=text=>[...'\uFEFF'+text].flatMap(c=>c.length>1?[c[0],c[1]]:[c]).map(c=>c.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0')).join('');

// One page filled by the picture. `jpeg` is the picture's file as it is.
export function mapPdf(jpeg,{wide,high,title}){
 const [w,h]=pageFor(wide,high),draw=`q ${w} 0 0 ${h} 0 0 cm /Map Do Q`;
 const objects=[
  ['<< /Type /Catalog /Pages 2 0 R >>'],
  ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
  [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Map 4 0 R >> >> /Contents 5 0 R >>`],
  [`<< /Type /XObject /Subtype /Image /Width ${wide} /Height ${high} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,jpeg,'\nendstream'],
  [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`],
  [`<< /Title <${hex(title)}> /Creator (Landwright) >>`]
 ];
 const parts=[],starts=[];let length=0;
 const add=part=>{parts.push(part);length+=part.length};
 add('%PDF-1.4\n');
 objects.forEach((object,i)=>{starts.push(length);add(`${i+1} 0 obj\n`);object.forEach(add);add('\nendobj\n')});
 const index=length,row=(at,kind,use)=>`${String(at).padStart(10,'0')} ${kind} ${use}\r\n`;
 add(`xref\n0 ${objects.length+1}\n${row(0,'65535','f')}${starts.map(at=>row(at,'00000','n')).join('')}`);
 add(`trailer\n<< /Size ${objects.length+1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${index}\n%%EOF\n`);
 return new Blob(parts,{type:'application/pdf'});
}

// Heights run from 0 to 255, one row of the map per line, starting in the north-west.
export function heightmapText({name,width,height,heights,sea}){
 const rows=Array.from({length:height},(_,y)=>JSON.stringify(Array.from(heights.subarray(y*width,(y+1)*width),h=>+h.toFixed(3))));
 return `{\n"name":${JSON.stringify(name)},\n"width":${width},\n"height":${height},\n"seaLevel":${sea},\n"heights":[\n${rows.join(',\n')}\n]\n}\n`;
}

// The ground from such a file, or null when it is some other kind of file.
export function groundFrom(data){
 if(!Array.isArray(data?.heights)||!Array.isArray(data.heights[0]))return null;
 const {name,seaLevel:sea,heights:rows}=data,width=rows[0].length;
 if(!rows.every(row=>Array.isArray(row)&&row.length===width))throw Error('Invalid project');
 return {name,width,height:rows.length,sea,heights:rows.flat()};
}
