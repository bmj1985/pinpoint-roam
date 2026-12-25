<script setup>
import { onMounted, onUnmounted, ref } from 'vue'

/**
 * A burst of confetti over the whole screen, once, for about three seconds. It can't be clicked, so nothing under it
 * waits for it. Never shown where the device asks for less motion: whoever shows it says the news in words too.
 */
const emit = defineEmits(['done'])
const canvas = ref(null)
const COLORS = ['#0f766e', '#f59e0b', '#7c3aed', '#db2777', '#2563eb', '#65a30d', '#dc2626']
const PIECES = 160
const LASTS = 3200 // ms
let frame

onMounted(() => {
  const el = canvas.value
  const ctx = el.getContext('2d')
  const ratio = window.devicePixelRatio || 1
  const [w, h] = [window.innerWidth, window.innerHeight]
  el.width = w * ratio
  el.height = h * ratio
  ctx.scale(ratio, ratio)
  // Thrown up and out from the middle of the screen, a little above centre, then falling.
  const reach = Math.min(w, h)
  const pieces = Array.from({ length: PIECES }, (_, i) => {
    const angle = Math.random() * Math.PI * 2
    const speed = reach * (0.35 + Math.random() * 0.9)
    return {
      x: w / 2, y: h * 0.4, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - reach * 0.5,
      size: 6 + Math.random() * 6, spin: Math.random() * Math.PI, turn: (Math.random() - 0.5) * 12, color: COLORS[i % COLORS.length],
    }
  })
  const started = performance.now()
  let last = started
  const draw = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const age = now - started
    ctx.clearRect(0, 0, w, h)
    ctx.globalAlpha = Math.max(0, Math.min(1, (LASTS - age) / 800)) // fades out at the end
    for (const p of pieces) {
      p.vx *= 1 - 1.6 * dt // the air slows it
      p.vy = p.vy * (1 - 1.6 * dt) + reach * 1.4 * dt // and it falls
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.spin += p.turn * dt
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.spin)
      ctx.fillStyle = p.color
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      ctx.restore()
    }
    if (age < LASTS) frame = requestAnimationFrame(draw)
    else emit('done')
  }
  frame = requestAnimationFrame(draw)
})
onUnmounted(() => cancelAnimationFrame(frame))
</script>

<template>
  <canvas ref="canvas" data-testid="confetti" aria-hidden="true" class="pointer-events-none fixed inset-0 z-40 size-full"></canvas>
</template>
