let database;

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('portfolio-cms', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspaces');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The local draft database is blocked.'));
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

export async function readWorkspace(path) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Local draft recovery timed out.')), 2000);
  });
  try {
    return await Promise.race([transaction('readonly', (store) => store.get(path)), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
export const writeWorkspace = (path, state) => transaction('readwrite', (store) => store.put(state, path));
export const clearWorkspace = (path) => transaction('readwrite', (store) => store.delete(path));
