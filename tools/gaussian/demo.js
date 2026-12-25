import { Color, Quaternion, Vector3 } from 'three'
import { SplatMesh } from '@sparkjsdev/spark'

// Original procedural demo: solid nested rings, rivets and a floating mineral core.
export function createDemo() {
  const center = new Vector3(), size = new Vector3(), rotation = new Quaternion(), color = new Color()
  return new SplatMesh({ raycastable: false, maxSplats: 29_000, constructSplats(splats) {
    function emit(x, y, z, sx, sy, sz, rgb, shade = 1, opacity = 0.97) {
      center.set(x, y, z); size.set(sx, sy, sz)
      color.setRGB(...rgb).multiplyScalar(shade)
      splats.pushSplat(center, size, rotation, opacity, color)
    }
    const tau = 2 * Math.PI
    function ring({ radius, tube, tilt, phase, across, around, base, trim, slots = false }) {
      const c = Math.cos(tilt), s = Math.sin(tilt), p = Math.cos(phase), q = Math.sin(phase)
      for (let i = 0; i < around; i++) {
        const a = i * tau / around, ca = Math.cos(a), sa = Math.sin(a)
        const panel = Math.floor(a / tau * 12), gap = (i % (around / 12)) < 2
        for (let j = 0; j < across; j++) {
          if (slots && panel % 3 === 1 && gap) continue
          const b = j * tau / across, cb = Math.cos(b), sb = Math.sin(b)
          const r = radius + tube * cb
          const x = r * ca, y = r * sa * c - tube * sb * s, z = r * sa * s + tube * sb * c
          const light = 0.43 + 0.55 * Math.max(0, 0.5 + 0.32 * sa + 0.46 * sb) + 0.12 * Math.pow(Math.abs(sb), 8)
          const stripe = j % across === 0 || j === Math.floor(across * 0.51)
          emit(x*p+z*q, y, -x*q+z*p, slots ? .014 : .012, .012, .013, stripe ? trim : base, stripe ? 1.02 : light)
        }
      }
      if (!slots) return
      for (let i = 0; i < 24; i++) {
        const a = (i + .4) * tau / 24
        for (let j = 0; j < 12; j++) {
          const rr = radius + .044, a2 = a + .0038 * j
          const x = rr * Math.cos(a2), y = rr * Math.sin(a2) * c - (tube + .005) * s, z = rr * Math.sin(a2) * s + (tube + .005) * c
          emit(x*p+z*q, y, -x*q+z*p, .015,.014,.014, trim)
        }
      }
    }
    ring({ radius: 1.03, tube: .075, tilt: .28, phase: -.42, around: 384, across: 22, base:[.39,.30,.89], trim:[.84,.65,1], slots: true })
    ring({ radius: .79, tube: .058, tilt: -.98, phase: -.34, around: 336, across: 20, base:[.16,.68,.78], trim:[.46,1,.94], slots: true })
    ring({ radius: .58, tube: .042, tilt: 1.01, phase: .67, around: 288, across: 18, base:[.63,.29,.84], trim:[1,.58,.97] })
    // Eight triangular faces, sampled as surface splats with a separate rim color.
    for (const ax of [-1,1]) for (const ay of [-1,1]) for (const az of [-1,1]) {
      const brightness = .68 + .10 * ax + .18 * ay + .13 * az
      for (let i = 0; i <= 32; i++) for (let j = 0; j <= 32-i; j++) {
        const a = i/32, b = j/32, c = 1-a-b
        const x = ax * .34 * a, y = ay * .51 * b, z = az * .34 * c
        const edge = Math.min(a,b,c) < .04
        emit(x*.951 + z*.309, y, -x*.309 + z*.951, .014,.015,.014, edge ? [.86,.90,1] : [.65,.33,.92], edge ? .95 : brightness)
      }
    }
  } })
}
