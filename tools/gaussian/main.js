import './style.css'
import { Box3, Color, Group, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark'
import { createDemo } from './demo.js'

const $ = id => document.getElementById(id)
const stage = $('stage'), viewport = $('viewport'), loading = $('loading'), warning = $('error')
const modelButtons = [...document.querySelectorAll('[data-view], #spin, #flip, #pitch')]
const maxBytes = 256 * 1024 * 1024
const maxSplats = 3_000_000
const names = new Intl.NumberFormat('zh-CN')
let renderer, spark, scene, camera, controls, pivot, model, resizeObserver
let size = new Vector3(2, 2, 2), extent = 1, angle = -1, working = false, contextLost = false, lastTime = 0
let mode = 'demo', flipped = false, pitch = false, fileDrag = 0
const view = { demo: [0.31, 1.39], local: [0, Math.PI / 2] }
const showError = message => { warning.textContent = message; warning.hidden = !message }
const setButtons = () => {
  for (const button of modelButtons) button.disabled = !model || working || contextLost
  for (const button of [$('open'), $('demo')]) button.disabled = !renderer || working || contextLost
}
function spin(enabled) {
  controls.autoRotate = enabled
  $('spin').setAttribute('aria-pressed', String(enabled))
}
function setPitch(enabled) {
  pitch = enabled
  controls.minPolarAngle = enabled ? .08 : view[mode][1]
  controls.maxPolarAngle = enabled ? Math.PI - .08 : view[mode][1]
  $('pitch').setAttribute('aria-pressed', String(enabled))
  controls.update()
}
function moveCamera(theta, phi, distance) {
  const s = Math.sin(phi) * distance
  camera.position.set(Math.sin(theta) * s, Math.cos(phi) * distance, Math.cos(theta) * s)
  controls.target.set(0, 0, 0)
  controls.update()
}
function framedDistance() {
  const halfTan = Math.tan(camera.fov * Math.PI / 360)
  return Math.max(size.y * .67 / halfTan, Math.max(size.x, size.z) * .66 / (halfTan * Math.max(.20, camera.aspect))) + .36 * extent
}
function reset() {
  spin(false); setPitch(false)
  moveCamera(...view[mode], framedDistance())
}
function setView(side) {
  if (side === 'reset') { reset(); return }
  spin(false)
  moveCamera(view[mode][0] + (side === 'back' ? Math.PI : 0), controls.getPolarAngle(), camera.position.length())
}
function keyControl(event) {
  if (!model || working) return
  const { key } = event, step = event.shiftKey ? Math.PI / 12 : Math.PI / 36
  if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','Home'].includes(key)) return
  event.preventDefault(); spin(false)
  if (key === 'Home') { reset(); return }
  let theta = controls.getAzimuthalAngle(), phi = controls.getPolarAngle(), distance = camera.position.length()
  if (key === 'ArrowLeft') theta -= step
  if (key === 'ArrowRight') theta += step
  if (key === 'ArrowUp' || key === 'ArrowDown') { if (!pitch) setPitch(true); phi += key === 'ArrowUp' ? -step : step }
  if (key === '+' || key === '=') distance *= .88
  if (key === '-') distance /= .88
  moveCamera(theta, Math.min(controls.maxPolarAngle, Math.max(controls.minPolarAngle, phi)), Math.min(controls.maxDistance, Math.max(controls.minDistance, distance)))
}
function resize() {
  const width = viewport.clientWidth, height = viewport.clientHeight
  if (!width || !height) return
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(2400000 / (width * height))))
  renderer.setSize(width, height, false)
  camera.aspect = width / height; camera.updateProjectionMatrix()
}
function draw(time) {
  if (contextLost || document.hidden) { lastTime = 0; return }
  controls.update(lastTime ? Math.min((time - lastTime) / 1000, .05) : 0)
  lastTime = time
  const current = (Math.round((controls.getAzimuthalAngle() - view[mode][0]) * 180 / Math.PI) % 360 + 360) % 360
  if (angle !== current) { angle = current; $('angle').textContent = `${String(angle).padStart(3, '0')}°` }
  renderer.render(scene, camera)
}
function setup() {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: false })
  if (!context) throw Error('当前浏览器未提供 WebGL 2。请用开启硬件加速的桌面浏览器打开。')
  renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: false })
  renderer.setClearColor(new Color(0), 0)
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault(); contextLost = true; loading.hidden = true; setButtons()
    showError('图形上下文已断开。请关闭占用显存的页面，刷新后重试。')
  })
  scene = new Scene()
  spark = new SparkRenderer({ renderer, enableLod: false })
  pivot = new Group(); scene.add(spark, pivot)
  camera = new PerspectiveCamera(39, 1, .015, 65)
  viewport.append(canvas)
  controls = new OrbitControls(camera, canvas)
  controls.enablePan = false; controls.enableDamping = false
  controls.autoRotateSpeed = .9; controls.zoomSpeed = .85
  controls.addEventListener('start', () => spin(false))
  resizeObserver = new ResizeObserver(resize); resizeObserver.observe(viewport); resize(); reset()
  renderer.setAnimationLoop(draw)
}
async function openModel(file) {
  if (!renderer || working || contextLost) return
  const supported = /\.(ply|splat|spz|ksplat|sog)$/i
  if (file && (!supported.test(file.name) || !file.size || file.size > maxBytes)) {
    showError('请选择非空的 3DGS 模型文件：PLY、SPLAT、SPZ、KSPLAT 或 SOG，单文件不超过 256 MiB。'); return
  }
  working = true; setButtons(); showError(''); loading.hidden = false
  loading.textContent = file ? '正在读取模型…' : '正在载入演示…'
  let next
  try {
    next = file ? new SplatMesh({ fileBytes: new Uint8Array(await file.arrayBuffer()), fileName: file.name, raycastable: false }) : createDemo()
    await next.initialized
    if (contextLost) throw Error('图形上下文已断开，请刷新后重试。')
    if (!next.numSplats || next.numSplats > maxSplats) throw Error('模型没有可用高斯点，或超过 300 万点，请先在导出工具中压缩。')
    const bounds = next.getBoundingBox(true)
    if (!(bounds instanceof Box3) || bounds.isEmpty()) throw Error('模型没有有效的三维范围。')
    const center = bounds.getCenter(new Vector3()), dimensions = bounds.getSize(new Vector3())
    const largest = Math.max(dimensions.x, dimensions.y, dimensions.z)
    if (!Number.isFinite(largest) || largest <= 1e-8) throw Error('模型没有有效的三维范围。')
    if (model) { pivot.remove(model); model.dispose() }
    mode = file ? 'local' : 'demo'; flipped = false
    const scale = 2.22 / largest
    next.position.copy(center).multiplyScalar(-scale); next.scale.setScalar(scale)
    // Most 3DGS exports use a camera convention with Y pointing down.
    pivot.rotation.set(file ? Math.PI : 0, 0, 0)
    size = dimensions.multiplyScalar(scale); extent = .5 * size.length()
    controls.minDistance = Math.max(.045, extent * .08); controls.maxDistance = Math.max(20, framedDistance() * 2.5)
    model = next; next = undefined; pivot.add(model); reset()
    $('flip').setAttribute('aria-pressed', 'false')
    $('model-name').textContent = file?.name ?? '夜航环 · 演示'
    $('model-source').textContent = file ? '本地文件' : '内置演示'
    $('model-count').textContent = names.format(model.numSplats)
    stage.dataset.ready = 'true'
  } catch (error) {
    next?.dispose()
    showError(contextLost ? '图形上下文已断开，请刷新后重试。' : (error?.message?.startsWith('模型') ? error.message : '无法读取这个模型。请确认它是有效的 3DGS 文件，普通 PLY 网格或点云不能直接查看。'))
  } finally { loading.hidden = true; working = false; setButtons() }
}

$('open').onclick = () => $('file').click()
$('file').onchange = event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void openModel(file) }
$('demo').onclick = () => void openModel()
$('spin').onclick = () => spin(!controls.autoRotate)
$('flip').onclick = () => { flipped = !flipped; pivot.rotation.x = (mode === 'local' ? Math.PI : 0) + (flipped ? Math.PI : 0); $('flip').setAttribute('aria-pressed', String(flipped)) }
$('pitch').onclick = () => setPitch(!pitch)
for (const button of document.querySelectorAll('[data-view]')) button.onclick = () => setView(button.dataset.view)
$('fullscreen').hidden = !stage.requestFullscreen || !document.fullscreenEnabled
$('fullscreen').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await stage.requestFullscreen() } catch { showError('当前浏览器不支持开启全屏。') } }
document.addEventListener('fullscreenchange', () => { const full = document.fullscreenElement === stage; $('fullscreen').textContent = full ? '退出全屏' : '全屏'; $('fullscreen').setAttribute('aria-pressed', String(full)) })
viewport.addEventListener('keydown', keyControl)
for (const type of ['dragenter','dragover','dragleave','drop']) stage.addEventListener(type, event => {
  if (!event.dataTransfer?.types.includes('Files')) return
  event.preventDefault()
  if (type === 'dragenter') fileDrag++
  if (type === 'dragleave') fileDrag = Math.max(0, fileDrag - 1)
  if (type === 'drop') { fileDrag = 0; if (event.dataTransfer.files.length !== 1) showError('请一次打开一个模型。'); else void openModel(event.dataTransfer.files[0]) }
  stage.classList.toggle('dropping', fileDrag > 0 && Boolean(renderer) && !working)
})
window.addEventListener('pagehide', event => {
  if (event.persisted) return
  renderer?.setAnimationLoop(null); resizeObserver?.disconnect(); controls?.dispose(); model?.dispose(); spark?.dispose(); renderer?.dispose()
})
try { setup(); void openModel() } catch (error) { loading.hidden = true; contextLost = true; setButtons(); showError(error?.message || '无法初始化 3D 查看器。') }
