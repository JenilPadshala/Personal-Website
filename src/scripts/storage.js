let dbPromise;
function database() {
 if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
  const request = indexedDB.open('jenil-vault',1);
  request.onupgradeneeded = () => request.result.createObjectStore('files',{keyPath:'id'});
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => {dbPromise = undefined; reject(request.error);};
 });
 return dbPromise;
}
export async function localStore(operation,value) {
 const db = await database();
 return new Promise((resolve,reject) => {
  const tx = db.transaction('files',['getAll','get'].includes(operation) ? 'readonly' : 'readwrite');
  const request = tx.objectStore('files')[operation](...(value === undefined ? [] : [value]));
  tx.oncomplete = () => resolve(request.result);
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
 });
}
export async function loadLibrary() {
 const results = await Promise.allSettled([fetch('/manifest.json').then(response => {if (!response.ok) throw new Error('Library unavailable'); return response.json();}),localStore('getAll')]);
 const remote = results[0].status === 'fulfilled' ? results[0].value : [];
 const local = results[1].status === 'fulfilled' ? results[1].value : [];
 const removed = new Set(local.filter(item => item.deleted).map(item => item.id));
 return {files:[...remote,...local.filter(item => !item.deleted)].filter(item => !removed.has(item.id)), remoteError:results[0].status === 'rejected',localError:results[1].status === 'rejected'};
}
