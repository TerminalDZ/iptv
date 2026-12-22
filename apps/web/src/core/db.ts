// A small promise wrapper around IndexedDB. All user data lives here, on the
// user's own device, and nowhere else.
const NAME = 'firzan'
const VERSION = 1
export const STORES = ['kv', 'games', 'cards', 'attempts', 'lessons', 'activity'] as const
export type Store = (typeof STORES)[number]

let opening: Promise<IDBDatabase> | undefined

function open(): Promise<IDBDatabase> {
  return (opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      for (const store of STORES) {
        if (db.objectStoreNames.contains(store)) continue
        if (store === 'kv') db.createObjectStore(store)
        else if (store === 'attempts') db.createObjectStore(store, { keyPath: 'n', autoIncrement: true })
        else db.createObjectStore(store, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close()
        opening = undefined
      }
      resolve(request.result)
    }
    request.onerror = () => {
      opening = undefined
      reject(request.error)
    }
  }))
}

async function run<T>(
  store: Store,
  mode: IDBTransactionMode,
  work: (s: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T> {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode)
    const request = work(tx.objectStore(store))
    tx.oncomplete = () => resolve(request?.result as T)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// Vue proxies cannot be cloned into the database.
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

export const db = {
  get: <T>(store: Store, key: string) => run<T | undefined>(store, 'readonly', (s) => s.get(key)),
  all: <T>(store: Store) => run<T[]>(store, 'readonly', (s) => s.getAll()),
  put: (store: Store, value: unknown, key?: string) =>
    run(store, 'readwrite', (s) => void s.put(plain(value), key)),
  putAll: (store: Store, values: unknown[]) =>
    run(store, 'readwrite', (s) => values.forEach((v) => s.put(plain(v)))),
  remove: (store: Store, key: string) => run(store, 'readwrite', (s) => void s.delete(key)),
  clear: (store: Store) => run(store, 'readwrite', (s) => void s.clear()),
}

export interface Backup {
  app: 'firzan'
  version: 1
  created: string
  data: Record<string, unknown>
}

export async function exportAll(): Promise<Backup> {
  const data: Record<string, unknown> = {}
  for (const store of STORES) {
    if (store === 'kv') {
      const keys = await run<IDBValidKey[]>('kv', 'readonly', (s) => s.getAllKeys())
      const entries = await Promise.all(keys.map(async (k) => [k, await db.get('kv', String(k))]))
      data.kv = Object.fromEntries(entries)
    } else data[store] = await db.all(store)
  }
  return { app: 'firzan', version: 1, created: new Date().toISOString(), data }
}

export async function importAll(backup: unknown): Promise<void> {
  const b = backup as Backup
  if (b?.app !== 'firzan' || b.version !== 1 || typeof b.data !== 'object') {
    throw new Error('backup_format')
  }
  for (const store of STORES) {
    const content = b.data[store]
    if (!content) continue
    await db.clear(store)
    if (store === 'kv') {
      for (const [k, v] of Object.entries(content as Record<string, unknown>)) await db.put('kv', v, k)
    } else await db.putAll(store, content as unknown[])
  }
}

export async function eraseAll(): Promise<void> {
  for (const store of STORES) await db.clear(store)
}
