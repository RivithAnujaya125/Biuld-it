import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// Pre-allocated scratch math helpers — zero GC inside the render loop
const _mat4 = new THREE.Matrix4()
const _quat = new THREE.Quaternion()
const _pos = new THREE.Vector3()
const _scale = new THREE.Vector3()
const _euler = new THREE.Euler()
const _color = new THREE.Color()
const _raycaster = new THREE.Raycaster()
const _ndc = new THREE.Vector2()

/**
 * Detects software WebGL rasterizers (SwiftShader, llvmpipe, WARP)
 * from the GPU renderer string so rendering cost stays responsive
 * while scene content, lighting, and geometry stay identical.
 */
function detectSoftwareGl() {
  try {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2') || probe.getContext('webgl')
    if (!gl) return true
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER
    const gpu = String(gl.getParameter(param) || '')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu)
  } catch {
    return false
  }
}

/** Procedural brushed metallic roughness map (linear space) */
function createBrushedTexture(size = 256) {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  let seed = 4219
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let y = 0; y < size; y++) {
    const v = 104 + Math.floor(rand() * 44)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(0, y, size, 1)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(2, 1)
  return tex
}

/** Procedural engraved azimuth tick dial texture for the outer gimbal ring */
function createDialTexture(maxAnisotropy = 1) {
  const w = 1024
  const h = 128
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#141923'
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(237, 237, 235, 0.5)'
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * w
    const major = i % 8 === 0
    const mid = i % 4 === 0
    ctx.lineWidth = major ? 3 : mid ? 2 : 1
    ctx.strokeStyle = major ? 'rgba(237, 237, 235, 0.85)' : 'rgba(194, 194, 189, 0.35)'
    const len = major ? 34 : mid ? 22 : 12
    ctx.beginPath()
    ctx.moveTo(x, (h - len) / 2)
    ctx.lineTo(x, (h + len) / 2)
    ctx.stroke()
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = maxAnisotropy
  return tex
}

/** Procedural soft radial contact shadow texture */
function createContactShadowTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2)
  g.addColorStop(0, 'rgba(12, 12, 14, 0.65)')
  g.addColorStop(0.45, 'rgba(24, 24, 26, 0.3)')
  g.addColorStop(0.75, 'rgba(226, 226, 222, 0.07)')
  g.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** Procedural beveled code bracket shape ("<") extruded for orbiting hero emblems */
function createBracketGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0.32, 0.56)
  s.lineTo(0.14, 0.56)
  s.lineTo(-0.32, 0.06)
  s.lineTo(-0.32, -0.06)
  s.lineTo(0.14, -0.56)
  s.lineTo(0.32, -0.56)
  s.lineTo(0.32, -0.4)
  s.lineTo(-0.08, 0)
  s.lineTo(0.32, 0.4)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3,
    curveSegments: 8,
  })
  geo.center()
  return geo
}

/** Procedural chamfered cube plate for the core chassis */
function createChamferPlateGeometry() {
  const s = new THREE.Shape()
  const r = 0.22
  const w = 0.62
  s.moveTo(-w + r, -w)
  s.lineTo(w - r, -w)
  s.lineTo(w, -w + r)
  s.lineTo(w, w - r)
  s.lineTo(w - r, w)
  s.lineTo(-w + r, w)
  s.lineTo(-w, w - r)
  s.lineTo(-w, -w + r)
  s.closePath()
  const hole = new THREE.Path()
  const h = 0.34
  hole.moveTo(-h, -h)
  hole.lineTo(h, -h)
  hole.lineTo(h, h)
  hole.lineTo(-h, h)
  hole.closePath()
  s.holes.push(hole)
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 2,
  })
  geo.center()
  return geo
}

/**
 * Interactive 3D Build-Core Gyroscopic Artifact built with Three.js:
 * - Composite 9-part procedural assembly (beveled core, emissive lattice,
 *   machined gimbal rings, beveled </> bracket wings, cardinal anchor pins,
 *   optical glass halo, instanced waypoint nodes, grounded blueprint pedestal).
 * - RoomEnvironment IBL + ACESFilmicToneMapping + warm/cool studio rig.
 * - Software WebGL safe pacing + exponential damping + full GPU cleanup.
 */
export default function HeroScene3D({ className = '' }) {
  const mountRef = useRef(null)

  const stateRef = useRef({
    explode: 0,
    targetScale: 1,
  })

  useEffect(() => {
    const container = mountRef.current
    if (!container) return undefined

    const isSoftwareGl = detectSoftwareGl()
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(0x0a0e16, 0.07)

    const width = Math.max(1, container.clientWidth)
    const height = Math.max(1, container.clientHeight)

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60)
    camera.position.set(0, 0.98, 7.1)
    camera.lookAt(0, 0, 0)

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    })
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.shadowMap.enabled = !isSoftwareGl
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    container.appendChild(renderer.domElement)

    // Studio IBL reflections via RoomEnvironment (procedural, zero external HDR)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = envTarget.texture
    pmrem.dispose()

    const maxAniso = renderer.capabilities.getMaxAnisotropy()
    const brushedTex = createBrushedTexture(256)
    const dialTex = createDialTexture(maxAniso)
    const shadowTex = createContactShadowTexture()

    // Warm/cool studio three-point lighting rig
    const hemi = new THREE.HemisphereLight(0xe2e2de, 0x0b1019, 0.85)
    scene.add(hemi)

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2)
    keyLight.position.set(4.5, 6.2, 5.0)
    if (!isSoftwareGl) {
      keyLight.castShadow = true
      keyLight.shadow.mapSize.set(1024, 1024)
      keyLight.shadow.camera.near = 1
      keyLight.shadow.camera.far = 20
      const d = 3.6
      keyLight.shadow.camera.left = -d
      keyLight.shadow.camera.right = d
      keyLight.shadow.camera.top = d
      keyLight.shadow.camera.bottom = -d
      keyLight.shadow.bias = -0.0005
      keyLight.shadow.normalBias = 0.02
    }
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xededeb, 2.0)
    rimLight.position.set(-4.5, 2.2, -3.5)
    scene.add(rimLight)

    const fillPoint = new THREE.PointLight(0xc2c2bd, 1.4, 12, 2)
    fillPoint.position.set(0, -1.8, 3.2)
    scene.add(fillPoint)

    // Material palette with deliberate roughness/metalness contrast
    const darkTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0x1e2634,
      metalness: 0.88,
      roughness: 0.34,
      roughnessMap: brushedTex,
    })

    const brushedSteelMat = new THREE.MeshStandardMaterial({
      color: 0xa9a9a5,
      metalness: 0.94,
      roughness: 0.2,
      roughnessMap: brushedTex,
    })

    const matteCeramicMat = new THREE.MeshStandardMaterial({
      color: 0x121720,
      metalness: 0.08,
      roughness: 0.72,
    })

    const dialRingMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      metalness: 0.65,
      roughness: 0.38,
    })

    const cyanAccentMat = new THREE.MeshStandardMaterial({
      color: 0xededeb,
      emissive: 0xc2c2bd,
      emissiveIntensity: 0.9,
      metalness: 0.3,
      roughness: 0.22,
    })

    const glassHaloMat = new THREE.MeshPhysicalMaterial({
      color: 0xd6d6d2,
      metalness: 0.0,
      roughness: 0.08,
      transparent: true,
      opacity: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      depthWrite: false,
      side: THREE.DoubleSide,
    })

    const disposables = [
      brushedTex,
      dialTex,
      shadowTex,
      envTarget,
      darkTitaniumMat,
      brushedSteelMat,
      matteCeramicMat,
      dialRingMat,
      cyanAccentMat,
      glassHaloMat,
    ]
    const trackGeo = (g) => {
      disposables.push(g)
      return g
    }

    // Grounded contact shadow & architectural coordinate base
    const baseGroup = new THREE.Group()
    baseGroup.position.set(0, -1.58, 0)
    scene.add(baseGroup)

    const shadowGeo = trackGeo(new THREE.PlaneGeometry(4.2, 4.2))
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
    disposables.push(shadowMat)
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat)
    shadowPlane.rotation.x = -Math.PI / 2
    baseGroup.add(shadowPlane)

    const baseRingGeo = trackGeo(new THREE.RingGeometry(1.24, 1.28, 64))
    const baseRingMat = new THREE.MeshBasicMaterial({
      color: 0xe2e2de,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    disposables.push(baseRingMat)
    const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat)
    baseRing.rotation.x = -Math.PI / 2
    baseRing.position.y = 0.02
    baseGroup.add(baseRing)

    // Master levitating hero assembly
    const artifact = new THREE.Group()
    artifact.position.set(0, 0.14, 0)
    scene.add(artifact)

    // Part 1: Inner emissive geodesic energy core
    const coreGeo = trackGeo(new THREE.OctahedronGeometry(0.46, 1))
    const coreMesh = new THREE.Mesh(coreGeo, cyanAccentMat)
    artifact.add(coreMesh)

    const coreWireGeo = trackGeo(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.68, 0)))
    const coreWireMat = new THREE.LineBasicMaterial({
      color: 0xc2c2bd,
      transparent: true,
      opacity: 0.6,
    })
    disposables.push(coreWireMat)
    const coreWire = new THREE.LineSegments(coreWireGeo, coreWireMat)
    artifact.add(coreWire)

    // Part 2: 6 chamfered modular chassis plates (explode radially!)
    const plateGeo = trackGeo(createChamferPlateGeometry())
    const plates = []
    const plateNormals = [
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, -1, 0),
    ]
    const plateRots = [
      [0, 0, 0],
      [0, Math.PI, 0],
      [0, Math.PI / 2, 0],
      [0, -Math.PI / 2, 0],
      [-Math.PI / 2, 0, 0],
      [Math.PI / 2, 0, 0],
    ]
    plateNormals.forEach((n, idx) => {
      const mesh = new THREE.Mesh(plateGeo, idx % 2 === 0 ? darkTitaniumMat : matteCeramicMat)
      mesh.position.copy(n).multiplyScalar(0.62)
      mesh.rotation.set(plateRots[idx][0], plateRots[idx][1], plateRots[idx][2])
      mesh.castShadow = true
      mesh.receiveShadow = true
      artifact.add(mesh)
      plates.push({ mesh, normal: n, baseDist: 0.62 })
    })

    // Part 3: Primary outer machined azimuth gimbal ring (Lathe profile)
    const lathePts = [
      new THREE.Vector2(1.42, -0.14),
      new THREE.Vector2(1.56, -0.14),
      new THREE.Vector2(1.61, -0.09),
      new THREE.Vector2(1.61, 0.09),
      new THREE.Vector2(1.56, 0.14),
      new THREE.Vector2(1.42, 0.14),
      new THREE.Vector2(1.38, 0.08),
      new THREE.Vector2(1.38, -0.08),
      new THREE.Vector2(1.42, -0.14),
    ]
    const outerGimbalGroup = new THREE.Group()
    const outerRingGeo = trackGeo(new THREE.LatheGeometry(lathePts, 64))
    const outerRingMesh = new THREE.Mesh(outerRingGeo, dialRingMat)
    outerRingMesh.castShadow = true
    outerGimbalGroup.add(outerRingMesh)

    const outerTrimGeo = trackGeo(new THREE.TorusGeometry(1.61, 0.022, 16, 72))
    const outerTrim = new THREE.Mesh(outerTrimGeo, brushedSteelMat)
    outerTrim.rotation.x = Math.PI / 2
    outerGimbalGroup.add(outerTrim)
    artifact.add(outerGimbalGroup)

    // Part 4: Secondary inner counter-rotating titanium gimbal ring
    const innerGimbalGroup = new THREE.Group()
    const innerRingGeo = trackGeo(new THREE.TorusGeometry(1.22, 0.048, 20, 64))
    const innerRingMesh = new THREE.Mesh(innerRingGeo, brushedSteelMat)
    innerRingMesh.castShadow = true
    innerGimbalGroup.add(innerRingMesh)

    // Optical translucent cyan containment ring
    const haloRingGeo = trackGeo(new THREE.TorusGeometry(1.22, 0.085, 16, 64))
    const haloRingMesh = new THREE.Mesh(haloRingGeo, glassHaloMat)
    haloRingMesh.renderOrder = 2
    innerGimbalGroup.add(haloRingMesh)
    artifact.add(innerGimbalGroup)

    // Part 5: 4 precision cardinal anchor pins bridging ring axes
    const pinGeo = trackGeo(new THREE.CylinderGeometry(0.045, 0.06, 0.34, 16))
    const pins = []
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2
      const pin = new THREE.Mesh(pinGeo, cyanAccentMat)
      pin.position.set(Math.cos(angle) * 1.49, 0, Math.sin(angle) * 1.49)
      pin.rotation.z = Math.PI / 2
      pin.rotation.y = -angle
      outerGimbalGroup.add(pin)
      pins.push({ pin, angle })
    }

    // Part 6: Beveled orbiting code-bracket wings ("<" and ">")
    const bracketGeo = trackGeo(createBracketGeometry())
    const leftBracket = new THREE.Mesh(bracketGeo, cyanAccentMat)
    leftBracket.position.set(-2.05, 0.08, 0.15)
    leftBracket.scale.setScalar(0.78)
    artifact.add(leftBracket)

    const rightBracket = new THREE.Mesh(bracketGeo, cyanAccentMat)
    rightBracket.position.set(2.05, -0.08, -0.15)
    rightBracket.rotation.y = Math.PI
    rightBracket.scale.setScalar(0.78)
    artifact.add(rightBracket)

    // Part 7: Instanced orbital waypoint nodes (72 crisp micro-markers)
    const nodeCount = 72
    const nodeGeo = trackGeo(new THREE.OctahedronGeometry(0.032, 0))
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.4,
      roughness: 0.3,
    })
    disposables.push(nodeMat)
    const nodesMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount)
    const nodeSeeds = []
    let seed = 9001
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < nodeCount; i++) {
      const radius = 2.0 + rand() * 0.95
      const theta = rand() * Math.PI * 2
      const phi = (rand() - 0.5) * 1.35
      const scale = 0.65 + rand() * 0.95
      nodeSeeds.push({ radius, theta, phi, speed: 0.08 + rand() * 0.14, scale })
      _color.setHex(i % 3 === 0 ? 0xf0f0ee : i % 3 === 1 ? 0xc2c2bd : 0x6c6c68)
      nodesMesh.setColorAt(i, _color)
    }
    if (nodesMesh.instanceColor) nodesMesh.instanceColor.needsUpdate = true
    nodesMesh.frustumCulled = false
    scene.add(nodesMesh)

    // Invisible inner hit proxy so hollow cutouts inside the core still count as hovering the object
    const hitGeo = trackGeo(new THREE.SphereGeometry(1.28, 12, 10))
    const hitMat = new THREE.MeshBasicMaterial({ visible: false })
    disposables.push(hitMat)
    const hitProxy = new THREE.Mesh(hitGeo, hitMat)
    artifact.add(hitProxy)

    const hitTestObject = (clientX, clientY) => {
      const rect = container.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return false
      _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1
      _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1
      _raycaster.setFromCamera(_ndc, camera)
      return _raycaster.intersectObject(artifact, true).length > 0
    }

    // Pointer drag + hover + raycasted wheel zoom targets
    const pointer = {
      targetX: 0,
      targetY: 0,
      dragging: false,
      hoveringObject: false,
      lastX: 0,
      lastY: 0,
      dragRotY: 0,
      dragRotX: 0,
    }
    let smoothExplode = 0
    let smoothScale = 1
    let smoothDragX = 0
    let smoothDragY = 0
    let smoothParallaxX = 0
    let smoothParallaxY = 0
    let elapsedTime = 0
    let frameId = 0
    let isDisposed = false
    let isVisible = true
    container.dataset.scale = '100'
    container.dataset.explode = '0'

    const updateCursor = () => {
      if (pointer.dragging) container.style.cursor = 'grabbing'
      else if (pointer.hoveringObject) container.style.cursor = 'grab'
      else container.style.cursor = 'default'
    }

    const onPointerDown = (e) => {
      pointer.hoveringObject = hitTestObject(e.clientX, e.clientY)
      if (!pointer.hoveringObject) return
      pointer.dragging = true
      pointer.lastX = e.clientX
      pointer.lastY = e.clientY
      updateCursor()
    }
    const onPointerMove = (e) => {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        pointer.targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2
        pointer.targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2
        const overCanvas =
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        if (!pointer.dragging) {
          pointer.hoveringObject = overCanvas ? hitTestObject(e.clientX, e.clientY) : false
          updateCursor()
        }
      }
      if (pointer.dragging) {
        const dx = e.clientX - pointer.lastX
        const dy = e.clientY - pointer.lastY
        pointer.dragRotY += dx * 0.008
        pointer.dragRotX = THREE.MathUtils.clamp(pointer.dragRotX + dy * 0.006, -0.75, 0.75)
        pointer.lastX = e.clientX
        pointer.lastY = e.clientY
      }
    }
    const onPointerUp = () => {
      if (!pointer.dragging) return
      pointer.dragging = false
      updateCursor()
    }
    const onPointerLeave = () => {
      pointer.dragging = false
      pointer.hoveringObject = false
      pointer.targetX = 0
      pointer.targetY = 0
      updateCursor()
    }

    // Only intercept wheel events when directly over the 3D object; otherwise let the page scroll normally
    const onWheel = (e) => {
      const hits = hitTestObject(e.clientX, e.clientY)
      if (!hits) return
      e.preventDefault()
      e.stopPropagation()
      const rawDelta =
        e.deltaMode === 1 ? e.deltaY * 18 : e.deltaMode === 2 ? e.deltaY * 240 : e.deltaY

      const scaleStep = THREE.MathUtils.clamp(rawDelta * 0.0012, -0.18, 0.18)
      const explodeStep = THREE.MathUtils.clamp(rawDelta * 0.0032, -0.45, 0.45)

      const nextScale = THREE.MathUtils.clamp(stateRef.current.targetScale - scaleStep, 0.52, 1.18)
      const nextExplode = THREE.MathUtils.clamp(stateRef.current.explode - explodeStep, 0, 1)

      stateRef.current.targetScale = nextScale
      stateRef.current.explode = nextExplode

      container.dataset.scale = String(Math.round(nextScale * 100))
      container.dataset.explode = String(Math.round(nextExplode * 100))
      if (prefersReduced) tick()
    }

    container.addEventListener('pointerdown', onPointerDown)
    container.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
    container.addEventListener('pointerleave', onPointerLeave)

    const onResize = () => {
      if (isDisposed) return
      const w = Math.max(1, container.clientWidth)
      const h = Math.max(1, container.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    const resizeObserver = new ResizeObserver(onResize)
    resizeObserver.observe(container)

    const visibilityObserver = new IntersectionObserver((entries) => {
      isVisible = Boolean(entries[0]?.isIntersecting)
    })
    visibilityObserver.observe(container)

    // Pre-warm shaders on real GPUs
    if (!isSoftwareGl) {
      renderer.compile(scene, camera)
    }

    // Software WebGL safe pacing via fenceSync + 80ms pause
    function afterDraw(cb) {
      const gl = renderer.getContext()
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 160)
        return
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      const poll = () => {
        if (isDisposed) return
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS)
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 16)
        } else {
          if (sync) gl.deleteSync(sync)
          frameId = window.setTimeout(cb, 160)
        }
      }
      frameId = window.setTimeout(poll, 16)
    }

    const updateInstances = (t, exp) => {
      const rBoost = 1 + exp * 0.45
      for (let i = 0; i < nodeCount; i++) {
        const s = nodeSeeds[i]
        const angle = s.theta + t * s.speed
        const r = s.radius * rBoost
        _pos.set(
          Math.cos(angle) * Math.cos(s.phi) * r,
          Math.sin(s.phi) * r * 0.65 + Math.sin(t * 0.9 + i) * 0.06,
          Math.sin(angle) * Math.cos(s.phi) * r
        )
        _euler.set(t * 0.6 + i, t * 0.4 + i, 0)
        _quat.setFromEuler(_euler)
        _scale.setScalar(s.scale)
        _mat4.compose(_pos, _quat, _scale)
        nodesMesh.setMatrixAt(i, _mat4)
      }
      nodesMesh.instanceMatrix.needsUpdate = true
    }

    let prevNow = performance.now()
    const tick = () => {
      if (isDisposed) return
      const now = performance.now()
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000))
      prevNow = now

      if (!prefersReduced && isVisible) {
        elapsedTime += dt
      }

      smoothExplode = THREE.MathUtils.damp(smoothExplode, stateRef.current.explode, 6.5, dt)
      smoothScale = prefersReduced
        ? stateRef.current.targetScale
        : THREE.MathUtils.damp(smoothScale, stateRef.current.targetScale, 8.0, dt)
      smoothDragX = THREE.MathUtils.damp(smoothDragX, pointer.dragRotX, 7.5, dt)
      smoothDragY = THREE.MathUtils.damp(smoothDragY, pointer.dragRotY, 7.5, dt)
      smoothParallaxX = THREE.MathUtils.damp(smoothParallaxX, pointer.targetX * 0.35, 4.5, dt)
      smoothParallaxY = THREE.MathUtils.damp(smoothParallaxY, pointer.targetY * 0.2, 4.5, dt)

      // Gentle levitation, orientation & scroll-driven maximize/minimize scale
      artifact.position.y = 0.14 + Math.sin(elapsedTime * 1.15) * 0.08
      artifact.scale.setScalar(smoothScale)
      artifact.rotation.y = elapsedTime * 0.24 + smoothDragY + smoothParallaxX * 0.4
      artifact.rotation.x = 0.16 + smoothDragX + smoothParallaxY * 0.35

      // Inner core counter-spin
      coreMesh.rotation.x = -elapsedTime * 0.55
      coreMesh.rotation.y = elapsedTime * 0.72
      coreWire.rotation.y = -elapsedTime * 0.38
      coreWire.rotation.z = elapsedTime * 0.22
      coreWire.scale.setScalar(1 + smoothExplode * 0.25)

      // Exploded plate separation
      plates.forEach(({ mesh, normal, baseDist }) => {
        const dist = baseDist + smoothExplode * 0.72
        mesh.position.copy(normal).multiplyScalar(dist)
      })

      // Gimbal rings counter-rotation
      outerGimbalGroup.rotation.x = Math.PI * 0.12 + Math.sin(elapsedTime * 0.4) * 0.18
      outerGimbalGroup.rotation.z = elapsedTime * 0.18
      outerGimbalGroup.scale.setScalar(1 + smoothExplode * 0.1)

      innerGimbalGroup.rotation.y = -elapsedTime * 0.42
      innerGimbalGroup.rotation.x = Math.PI * 0.42 + Math.cos(elapsedTime * 0.35) * 0.22
      innerGimbalGroup.scale.setScalar(1 + smoothExplode * 0.18)

      // Bracket wings widen smoothly with explode amount
      const wingDist = 2.05 + smoothExplode * 0.45
      leftBracket.position.x = -wingDist
      rightBracket.position.x = wingDist
      leftBracket.position.y = Math.sin(elapsedTime * 1.4) * 0.08 + 0.05
      rightBracket.position.y = -Math.sin(elapsedTime * 1.4) * 0.08 - 0.05

      // Subtle shadow & base ring scale tracking levitation and zoom
      const shadowScale = (1 - Math.sin(elapsedTime * 1.15) * 0.05 + smoothExplode * 0.12) * (0.72 + smoothScale * 0.28)
      shadowPlane.scale.setScalar(shadowScale)
      baseRing.scale.setScalar(0.75 + smoothScale * 0.25)

      updateInstances(elapsedTime, smoothExplode)

      renderer.render(scene, camera)

      if (prefersReduced) return
      if (isSoftwareGl) afterDraw(tick)
      else frameId = requestAnimationFrame(tick)
    }

    // Initial render
    updateInstances(0, 0)
    tick()

    return () => {
      isDisposed = true
      cancelAnimationFrame(frameId)
      window.clearTimeout(frameId)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      container.removeEventListener('pointerdown', onPointerDown)
      container.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      container.removeEventListener('pointerleave', onPointerLeave)
      disposables.forEach((d) => {
        if (d && typeof d.dispose === 'function') d.dispose()
      })
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div className={`relative flex h-full w-full flex-col items-center justify-center ${className}`}>
      {/* Isolated WebGL canvas mount */}
      <div
        ref={mountRef}
        data-testid="hero-3d-stage"
        data-scale="100"
        data-explode="0"
        className="h-[290px] w-full sm:h-[340px] lg:h-[370px]"
        aria-label="Interactive 3D build.it gyroscopic core — scroll on the object to explode and resize, drag to rotate"
        role="img"
      />
    </div>
  )
}
