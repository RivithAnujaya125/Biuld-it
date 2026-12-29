"use client"

import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import { cn } from '../../lib/utils'

function createBeam(width, height) {
  const angle = -35 + Math.random() * 10
  return {
    x: Math.random() * width * 1.5 - width * 0.25,
    y: Math.random() * height * 1.5 - height * 0.25,
    width: 30 + Math.random() * 60,
    length: height * 2.5,
    angle,
    speed: 0.6 + Math.random() * 1.2,
    opacity: 0.12 + Math.random() * 0.16,
    hue: 190 + Math.random() * 70,
    pulse: Math.random() * Math.PI * 2,
    pulseSpeed: 0.02 + Math.random() * 0.03,
  }
}

const MINIMUM_BEAMS = 20

const opacityMap = {
  subtle: 0.7,
  medium: 0.85,
  strong: 1,
}

export function BeamsBackground({ className, children, intensity = 'strong' }) {
  const canvasRef = useRef(null)
  const beamsRef = useRef([])
  const animationFrameRef = useRef(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const updateCanvasSize = () => {
      const dpr = window.devicePixelRatio || 1
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      canvas.style.width = `${window.innerWidth}px`
      canvas.style.height = `${window.innerHeight}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const totalBeams = MINIMUM_BEAMS * 1.5
      beamsRef.current = Array.from({ length: totalBeams }, () => createBeam(canvas.width, canvas.height))
    }

    updateCanvasSize()
    window.addEventListener('resize', updateCanvasSize)

    function resetBeam(beam, index, totalBeams) {
      if (!canvas) return beam
      const column = index % 3
      const spacing = canvas.width / 3
      beam.y = canvas.height + 100
      beam.x = column * spacing + spacing / 2 + (Math.random() - 0.5) * spacing * 0.5
      beam.width = 100 + Math.random() * 100
      beam.speed = 0.5 + Math.random() * 0.4
      beam.hue = 190 + (index * 70) / totalBeams
      beam.opacity = 0.2 + Math.random() * 0.1
      return beam
    }

    function drawBeam(beam) {
      const pulsingOpacity =
        beam.opacity *
        (opacityMap[intensity] ?? 1) *
        (0.8 + 0.2 * Math.sin(beam.pulse))

      ctx.save()
      ctx.translate(beam.x, beam.y)
      ctx.rotate((beam.angle * Math.PI) / 180)

      // Horizontal soft feathering + vertical fade avoids expensive per-frame blur filters
      const grad = ctx.createLinearGradient(-beam.width / 2, 0, beam.width / 2, 0)
      grad.addColorStop(0, 'rgba(237, 237, 235, 0)')
      grad.addColorStop(0.5, `rgba(237, 237, 235, ${pulsingOpacity * 0.45})`)
      grad.addColorStop(1, 'rgba(237, 237, 235, 0)')

      ctx.fillStyle = grad
      ctx.fillRect(-beam.width / 2, 0, beam.width, beam.length)
      ctx.restore()
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let lastDraw = 0

    function drawFrame() {
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      beamsRef.current.forEach((beam) => drawBeam(beam))
    }

    function animate(now = 0) {
      if (reducedMotion) {
        drawFrame()
        return
      }
      // Pace background beams gently (~20fps) to keep foreground UI & WebGL silky smooth
      if (now - lastDraw >= 48) {
        lastDraw = now
        const totalBeams = beamsRef.current.length
        beamsRef.current.forEach((beam, index) => {
          beam.y -= beam.speed * 1.4
          beam.pulse += beam.pulseSpeed * 1.4
          if (beam.y + beam.length < -100) resetBeam(beam, index, totalBeams)
        })
        drawFrame()
      }
      animationFrameRef.current = requestAnimationFrame(animate)
    }

    drawFrame()
    if (!reducedMotion) {
      animationFrameRef.current = requestAnimationFrame(animate)
    }

    return () => {
      window.removeEventListener('resize', updateCanvasSize)
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
    }
  }, [intensity])

  return (
    <div className={cn('relative min-h-screen w-full overflow-x-clip bg-neutral-950', className)}>
      {/* Fixed ambient beams canvas (soft gradients — no expensive CSS/backdrop blur over WebGL) */}
      <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-80" />
      <motion.div
        className="pointer-events-none fixed inset-0 z-[1] bg-neutral-950/10"
        animate={{ opacity: [0.08, 0.2, 0.08] }}
        transition={{ duration: 10, ease: 'easeInOut', repeat: Number.POSITIVE_INFINITY }}
      />
      {children ?? (
        <div className="relative z-10 flex min-h-screen w-full items-center justify-center">
          <div className="flex flex-col items-center justify-center gap-6 px-4 text-center">
            <motion.h1
              className="text-6xl font-semibold tracking-tighter text-white md:text-7xl lg:text-8xl"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              Beams
              <br />
              Background
            </motion.h1>
            <motion.p
              className="text-lg tracking-tighter text-white/70 md:text-2xl lg:text-3xl"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              For your pleasure
            </motion.p>
          </div>
        </div>
      )}
    </div>
  )
}
