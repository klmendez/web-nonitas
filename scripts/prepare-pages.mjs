import { copyFile, mkdir } from 'node:fs/promises'

const dist = new URL('../dist/', import.meta.url)
const entry = new URL('index.html', dist)
await mkdir(new URL('admin/', dist), { recursive: true })
await Promise.all([
  copyFile(entry, new URL('admin/index.html', dist)),
  copyFile(entry, new URL('404.html', dist)),
])
