/* Saved packs and files are kept in this browser's database. It resolves once the change is complete. */
export function store<T>(name: 'packs' | 'files', mode: IDBTransactionMode, run: (records: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open('stickerkeep', 2);

    /* An older database already has some of these. */
    open.onupgradeneeded = () => {
      for (const missing of ['packs', 'files'].filter((other) => !open.result.objectStoreNames.contains(other))) {
        open.result.createObjectStore(missing);
      }
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const transaction = open.result.transaction(name, mode);
      const request = run(transaction.objectStore(name));

      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
      open.result.close();
    };
  });
}
