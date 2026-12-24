// Build the custom index from the exact set approved for this site.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { curateCostume } from './open-pose-costume-keywords.mjs'

const cacheAssets = process.argv.includes('--cache-assets')
const cacheDir = new URL('../tools/ai-pose/collections.local/open-pose-custom/', import.meta.url)
const approvedList = new URL('../tools/ai-pose/collections.local/图片待授权清单.json', import.meta.url)
const approved = new Set(JSON.parse(await readFile(approvedList, 'utf8')).map(row => row.编号))
assert(approved.size, 'No approved IDs in the local authorization list')

const origin = new URL('https://hongye007.github.io/open-pose-costume/')
const dataDir = new URL('../public/ai-pose/data/', import.meta.url)
const response = await fetch(new URL('data/catalog.json', origin), { redirect: 'error', signal: AbortSignal.timeout(30000) })
assert(response.ok, `Source catalog: HTTP ${response.status}`)
const { items } = await response.json()
assert(Array.isArray(items), 'Missing source items')
const read = async name => JSON.parse(await readFile(new URL(`${name}-zh.json`, dataDir), 'utf8'))
const normalize = text => String(text ?? '').normalize('NFKC').trim().toLowerCase()
const chinese = value => value?.zh ?? ''
const angleNames = { front: '正面', high: '俯视', low: '仰视', side: '侧面', diag: '斜侧' }
const hair = { short: '短发', medium: '中发', long: '长发', 'medium-long': '中长发' }
const season = { 春日穿搭: '春季穿搭', 夏日穿搭: '夏季穿搭', 秋日穿搭: '秋季穿搭', 冬日穿搭: '冬季穿搭', 内衣: '内衣・睡衣' }
const seed = { pose: await read('pose'), costume: (await Promise.all(['costume', 'costume-anime', 'costume-gia-anime', 'costume-shisei'].map(read))).flat(), character: await read('portrait') }
const output = { pose: [], costume: [], character: [] }
const ids = Object.fromEntries(Object.entries(seed).map(([kind, rows]) => [kind, new Set(rows.map(row => normalize(row.id)))]))
const imageKeys = new Set()
const outputHashes = new Set()
const existingPaths = new Set(Object.values(seed).flat().flatMap(row => [row.原图, row.预览图, row.缩略图].filter(Boolean)).map(value => {
  const url = new URL(value, origin)
  return `${url.origin}${url.pathname}`
}))
const source = 'Open Pose & Costume'
const assets = new Map()
const image = (kind, path, sha256) => {
  assert(typeof path === 'string', `Missing ${kind} path`)
  const url = new URL(path, origin)
  const relative = url.pathname.slice(origin.pathname.length)
  assert(url.origin === origin.origin && relative.startsWith(`custom/${kind}/`) && url.pathname.startsWith(origin.pathname) && !url.search && !url.hash && /^custom\/(pose|costume|character)\/(thumbnails|images|originals)\/[\w.-]+\.(png|webp|jpg|jpeg)$/i.test(relative), `Unexpected ${kind} asset path`)
  assets.set(url.href, { path: relative.replace(/^custom\//, 'img/open-pose-custom/'), sha256 })
  return url.href
}
function accept(kind, id, url, hash) {
  const key = normalize(id)
  const digest = /^[a-f0-9]{64}$/i.test(hash ?? '') ? `${kind}:${normalize(hash)}` : ''
  if (ids[kind].has(key) || existingPaths.has(url) || imageKeys.has(url) || (digest && outputHashes.has(digest))) return false
  ids[kind].add(key)
  imageKeys.add(url)
  if (digest) outputHashes.add(digest)
  return true
}
const groupViews = new Set()
for (const row of items) {
  const kind = row.kind
  if (row.collection !== 'custom' || row.source !== 'custom' || !Object.hasOwn(output, kind) || !approved.has(row.id)) continue
  approved.delete(row.id)
  assert(row.id && row.code && chinese(row.title) && Array.isArray(row.variants), 'Incomplete custom record')
  const common = { 来源: source, 检索: [row.code, chinese(row.title), chinese(row.category), chinese(row.keywords)].filter(Boolean).join(' ') }
  for (const view of row.variants) {
    const id = kind === 'pose' ? view.id : row.id
    assert(id, 'Missing source ID')
    const checksum = view.provenance?.originalSha256 ?? row.provenance?.originalSha256
    const original = image(kind, view.original, checksum)
    const groupView = `${row.id}:${view.angle}`
    if (kind === 'pose' && groupViews.has(groupView)) continue
    if (!accept(kind, id, original, checksum)) continue
    groupViews.add(groupView)
    const result = { id, ...common, 缩略图: image(kind, view.thumbnail), 原图: original }
    if (kind === 'pose') {
      const depth = view.depth ? { 缩略图: image(kind, view.depth.thumbnail), 原图: image(kind, view.depth.original, view.depth.provenance?.originalSha256) } : undefined
      const dimensions = view.provenance ?? row.provenance
      output.pose.push({ ...result, 体系: source, 姿势编号: row.code, 分类: chinese(row.category), 姿势名称: chinese(row.title), 角度: angleNames[view.angle] ?? chinese(view.label), 宽: dimensions?.width, 高: dimensions?.height, 深度图: depth })
    } else if (kind === 'costume') {
      const tags = Array.isArray(row.tags) ? row.tags : []
      const category = chinese(row.category)
      const outfit = curateCostume(chinese(row.title), chinese(row.keywords), category)
      output.costume.push({ ...result, source: 'open-pose-custom', 一级分类: tags.some(tag => tag.id === 'anime') ? '二次元' : '现实', 分类: season[category] ?? category, 服装名称: chinese(row.title), 标签: outfit.tags, 关键词: outfit.text, 检索: [row.code, category, outfit.text, ...outfit.tags].join(' '), 预览图: image(kind, view.image) })
    } else {
      const dimensions = view.provenance ?? row.provenance
      output.character.push({ ...result, 分区: row.portrait?.section === 'face' ? '正脸参考' : '造型氛围', 发长: hair[row.portrait?.hair] ?? '', 发型名称: '', 标题: chinese(row.title), 宽: dimensions?.width ?? 0, 高: dimensions?.height ?? 0, 字节数: 0, 精选: false, 热门: false })
    }
  }
}
assert(approved.size === 0, `Authorized IDs absent from source: ${[...approved].join(', ')}`)
assert(Object.values(output).every(rows => rows.length), 'Refusing to replace catalog with missing categories')
const groups = new Set(output.pose.map(x => x.姿势编号)).size
const counts = { poseGroups: groups, poseViews: output.pose.length, depthViews: output.pose.filter(x => x.深度图).length, costumes: output.costume.length, portraits: output.character.length }
const destination = new URL('open-pose-custom-zh.json', dataDir)

if (cacheAssets) {
  const used = new Set(Object.values(output).flat().flatMap(row => [row.缩略图, row.原图, row.预览图, row.深度图?.缩略图, row.深度图?.原图].filter(Boolean)))
  const pending = [...used]
  const manifest = []
  let totalBytes = 0
  async function sync() {
    while (pending.length) {
      const url = pending.pop()
      const { path, sha256 } = assets.get(url)
      const file = new URL(path, cacheDir)
      const png = path.endsWith('.png')
      const webp = path.endsWith('.webp')
      function valid(bytes) {
        const signature = png ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
          : webp ? bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
            : bytes[0] === 0xff && bytes[1] === 0xd8
        return signature && (!sha256 || createHash('sha256').update(bytes).digest('hex') === sha256.toLowerCase())
      }
      let bytes = await readFile(file).catch(error => { if (error.code !== 'ENOENT') throw error })
      if (bytes) {
        assert(valid(bytes), `Cached asset checksum or format mismatch: ${path}`)
      } else {
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          try {
            const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(25000) })
            assert(response.ok, `HTTP ${response.status}`)
            bytes = Buffer.from(await response.arrayBuffer())
            assert(valid(bytes), 'Image checksum or format mismatch')
            break
          } catch (error) {
            if (attempt === 3) throw new Error(`Could not verify ${path}`, { cause: error })
            await new Promise(resolve => setTimeout(resolve, 400 * attempt))
          }
        }
        await mkdir(new URL('./', file), { recursive: true })
        await writeFile(file, bytes, { flag: 'wx' })
      }
      totalBytes += bytes.length
      const blobHash = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
      manifest.push(`${blobHash} ${path}`)
      if (manifest.length % 200 === 0) console.log(`Verified ${manifest.length}/${used.size} images`)
    }
  }
  await Promise.all(Array.from({ length: 8 }, sync))
  await writeFile(new URL('gallery-assets.txt', cacheDir), manifest.sort().join('\n') + '\n')
  console.log({ verifiedAssets: manifest.length, totalBytes })
}
await writeFile(destination, JSON.stringify(output, null, 2) + '\n')
console.log(counts, fileURLToPath(destination))
