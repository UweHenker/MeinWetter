import type { Snapshot, SnapshotSpeicher } from '../core/snapshots';

const DB_NAME = 'meinwetter';
const STORE = 'snapshots';

function anfrage<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function fertig(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Snapshot-Speicher in IndexedDB (MW-11). Wirft, wenn IndexedDB nicht verfügbar ist. */
export function indexedDbSnapshotSpeicher(idb: IDBFactory = indexedDB): SnapshotSpeicher {
  let db: Promise<IDBDatabase> | null = null;
  const oeffne = () => {
    db ??= new Promise((resolve, reject) => {
      const r = idb.open(DB_NAME, 1);
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains(STORE)) {
          r.result.createObjectStore(STORE, { keyPath: 'id' });
        }
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    return db;
  };
  return {
    async alle() {
      const d = await oeffne();
      return anfrage(d.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<Snapshot[]>);
    },
    async speichere(s) {
      const tx = (await oeffne()).transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(s);
      await fertig(tx);
    },
    async loesche(ids) {
      const tx = (await oeffne()).transaction(STORE, 'readwrite');
      for (const id of ids) tx.objectStore(STORE).delete(id);
      await fertig(tx);
    },
  };
}
