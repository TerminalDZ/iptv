// The Rust core runs in the tests just as it does in the browser.
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { initSync } from '@/wasm/firzan'

initSync({ module: readFileSync(join(import.meta.dirname, '../src/wasm/firzan_bg.wasm')) })
