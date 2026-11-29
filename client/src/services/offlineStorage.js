/**
 * Offline storage using IndexedDB for BoloHisaab
 * Stores work entries, payments, and pending sync queue
 */

const DB_NAME = 'bolohisaab_offline';
const DB_VERSION = 1;

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // Work entries store
      if (!db.objectStoreNames.contains('workEntries')) {
        const workStore = db.createObjectStore('workEntries', { keyPath: 'id' });
        workStore.createIndex('date', 'date', { unique: false });
        workStore.createIndex('synced', 'synced', { unique: false });
      }

      // Payments store
      if (!db.objectStoreNames.contains('payments')) {
        const payStore = db.createObjectStore('payments', { keyPath: 'id' });
        payStore.createIndex('date', 'date', { unique: false });
        payStore.createIndex('synced', 'synced', { unique: false });
      }

      // Sync queue
      if (!db.objectStoreNames.contains('syncQueue')) {
        const syncStore = db.createObjectStore('syncQueue', { keyPath: 'id', autoIncrement: true });
        syncStore.createIndex('type', 'type', { unique: false });
        syncStore.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
  });
}

const offlineStorage = {
  // Work Entries
  async saveWorkEntry(entry) {
    const db = await openDB();
    const tx = db.transaction('workEntries', 'readwrite');
    const store = tx.objectStore('workEntries');
    const entryWithMeta = {
      ...entry,
      id: entry.id || `offline_${Date.now()}`,
      synced: false,
      createdAt: new Date().toISOString(),
    };
    store.put(entryWithMeta);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(entryWithMeta);
      tx.onerror = () => reject(tx.error);
    });
  },

  async getWorkEntries() {
    const db = await openDB();
    const tx = db.transaction('workEntries', 'readonly');
    const store = tx.objectStore('workEntries');
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async deleteWorkEntry(id) {
    const db = await openDB();
    const tx = db.transaction('workEntries', 'readwrite');
    tx.objectStore('workEntries').delete(id);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  // Payments
  async savePayment(payment) {
    const db = await openDB();
    const tx = db.transaction('payments', 'readwrite');
    const store = tx.objectStore('payments');
    const paymentWithMeta = {
      ...payment,
      id: payment.id || `offline_${Date.now()}`,
      synced: false,
      createdAt: new Date().toISOString(),
    };
    store.put(paymentWithMeta);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve(paymentWithMeta);
      tx.onerror = () => reject(tx.error);
    });
  },

  async getPayments() {
    const db = await openDB();
    const tx = db.transaction('payments', 'readonly');
    const store = tx.objectStore('payments');
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  // Sync Queue
  async addToSyncQueue(action) {
    const db = await openDB();
    const tx = db.transaction('syncQueue', 'readwrite');
    const store = tx.objectStore('syncQueue');
    store.add({
      ...action,
      timestamp: new Date().toISOString(),
    });
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getSyncQueue() {
    const db = await openDB();
    const tx = db.transaction('syncQueue', 'readonly');
    const store = tx.objectStore('syncQueue');
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  },

  async clearSyncQueue() {
    const db = await openDB();
    const tx = db.transaction('syncQueue', 'readwrite');
    tx.objectStore('syncQueue').clear();
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getPendingSyncCount() {
    const queue = await this.getSyncQueue();
    return queue.length;
  },
};

export default offlineStorage;
