// Compiles the Rust core to WebAssembly and generates its JavaScript glue.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, 'apps/web/src/wasm')
const run = (cmd, args) => execFileSync(cmd, args, { cwd: root, stdio: 'inherit' })

const wanted = /wasm-bindgen = "=([\d.]+)"/.exec(
  readFileSync(resolve(root, 'crates/firzan-wasm/Cargo.toml'), 'utf8'),
)[1]
let found = ''
try {
  found = execFileSync('wasm-bindgen', ['--version'], { encoding: 'utf8' }).trim().split(' ')[1]
} catch {}
if (found !== wanted) {
  console.error(`wasm-bindgen ${wanted} is required. Install it with:\n  cargo install wasm-bindgen-cli --version ${wanted} --locked`)
  process.exit(1)
}

run('cargo', ['build', '--release', '-p', 'firzan-wasm', '--target', 'wasm32-unknown-unknown', '--target-dir', 'target/wasm'])
run('wasm-bindgen', ['--target', 'web', '--out-dir', out, '--out-name', 'firzan', 'target/wasm/wasm32-unknown-unknown/release/firzan_wasm.wasm'])

const wasm = resolve(out, 'firzan_bg.wasm')
if (existsSync(resolve(root, 'node_modules/binaryen'))) {
  const { default: binaryen } = await import('binaryen')
  const module = binaryen.readBinary(readFileSync(wasm))
  // Only what every browser since 2023 supports.
  const { MutableGlobals, SignExt, NontrappingFPToInt, BulkMemory, BulkMemoryOpt, SIMD128, ReferenceTypes, Multivalue } = binaryen.Features
  module.setFeatures(MutableGlobals | SignExt | NontrappingFPToInt | BulkMemory | BulkMemoryOpt | SIMD128 | ReferenceTypes | Multivalue)
  binaryen.setOptimizeLevel(3)
  binaryen.setShrinkLevel(1)
  module.optimize()
  writeFileSync(wasm, module.emitBinary())
}
console.log(`firzan_bg.wasm: ${(statSync(wasm).size / 1024).toFixed(0)} KB`)
