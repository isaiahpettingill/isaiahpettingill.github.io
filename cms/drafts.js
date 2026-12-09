let database;
const workspaceKey = (path) => 'portfolio-cms:workspace:' + path;
const inlineLimit = 128_000;

function localWorkspace(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function removeLocalWorkspace(key) {
  try { localStorage.removeItem(key); } catch { /* IndexedDB remains available. */ }
}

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

async function withStorageDeadline(operation) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Local draft storage timed out.')), 2000);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

export async function readWorkspace(path) {
  const local = localWorkspace(workspaceKey(path));
  if (local !== null) {
    try { return JSON.parse(local); } catch { /* Read the IndexedDB copy if this snapshot is invalid. */ }
  }
  return withStorageDeadline(transaction('readonly', (store) => store.get(path)));
}

export async function writeWorkspace(path, state) {
  const key = workspaceKey(path);
  // Checkpoint text edits synchronously so reloads cannot cut off queued writes.
  if ((state.entry?.quarto?.length ?? 0) <= inlineLimit && (state.entry?.markdown?.length ?? 0) <= inlineLimit) {
    const serialized = JSON.stringify(state);
    if (serialized.length <= inlineLimit) {
      try {
        localStorage.setItem(key, serialized);
        return;
      } catch { /* Larger drafts and restricted sessions use IndexedDB. */ }
    }
  }
  const previous = localWorkspace(key);
  await transaction('readwrite', (store) => store.put(state, path));
  if (localWorkspace(key) === previous) removeLocalWorkspace(key);
}

export async function clearWorkspace(path) {
  await withStorageDeadline(transaction('readwrite', (store) => store.delete(path)));
  removeLocalWorkspace(workspaceKey(path));
}
