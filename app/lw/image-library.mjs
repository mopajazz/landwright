// The images page keeps added pictures in this browser.
export const IMAGE_DB='landwright-images',IMAGE_STORE='images';
let connection;
function imageDatabase() {
  if (!connection) connection = new Promise((resolve,reject) => {
    const request = indexedDB.open(IMAGE_DB,1);
    request.onupgradeneeded = () => request.result.createObjectStore(IMAGE_STORE,{keyPath:'id'});
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { connection = null; reject(request.error); };
  });
  return connection;
}
export async function saveLibraryImage(blob,name) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,360/Math.max(bitmap.width,bitmap.height));
  canvas.width = Math.max(1,Math.round(bitmap.width*scale));
  canvas.height = Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  const thumb = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  const db = await imageDatabase();
  return new Promise((resolve,reject) => {
    const tx=db.transaction(IMAGE_STORE,'readwrite');
    tx.objectStore(IMAGE_STORE).put({id:crypto.randomUUID(),name,created:Date.now(),blob,thumb:thumb||blob});
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error);
  });
}
export async function listLibraryImages() {
  const db = await imageDatabase();
  return new Promise((resolve,reject) => {
    const request=db.transaction(IMAGE_STORE).objectStore(IMAGE_STORE).getAll();
    request.onsuccess=()=>resolve(request.result.sort((a,b)=>b.created-a.created));
    request.onerror=()=>reject(request.error);
  });
}
