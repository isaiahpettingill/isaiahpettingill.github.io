let database;

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('portfolio-cms', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspaces');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

async function transaction(mode, operation) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspaces', mode);
    const request = operation(transaction.objectStore('workspaces'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const readWorkspace = (path) => transaction('readonly', (store) => store.get(path));
export const writeWorkspace = (path, state) => transaction('readwrite', (store) => store.put(state, path));
export const clearWorkspace = (path) => transaction('readwrite', (store) => store.delete(path));
