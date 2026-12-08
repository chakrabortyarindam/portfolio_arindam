import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const PALETTE = {
  dark: {
    gold: '#e2b552',
    goldBright: '#ffe39a',
    royal: '#2a50e0',
    royalBright: '#6b93ff',
    royalDeep: '#0b1e78',
    star: '#cfd9ff',
    blending: THREE.AdditiveBlending,
    starOpacity: 0.9,
    lineOpacity: 0.22,
  },
  light: {
    gold: '#c39223',
    goldBright: '#d9a93a',
    royal: '#1d3fae',
    royalBright: '#2d55d8',
    royalDeep: '#142d82',
    star: '#2d55d8',
    blending: THREE.NormalBlending,
    starOpacity: 0.55,
    lineOpacity: 0.16,
  },
}

function createGlowTexture() {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,0.65)')
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.12)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function disposeScene(scene) {
  scene.traverse((object) => {
    if (object.geometry) object.geometry.dispose()
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      materials.forEach((material) => {
        Object.values(material).forEach((value) => { if (value?.isTexture) value.dispose() })
        material.dispose()
      })
    }
  })
}

/* Shared render-loop helper: runs only while visible and the tab is active. */
function createLoop({ element, render, reducedMotion }) {
  let frameId = null
  let isVisible = true

  const frame = (time) => {
    frameId = null
    if (!isVisible || document.hidden) return
    render(time)
    if (!reducedMotion.matches) frameId = window.requestAnimationFrame(frame)
  }
  const start = () => {
    if (frameId === null && isVisible && !document.hidden) frameId = window.requestAnimationFrame(frame)
  }
  const stop = () => {
    if (frameId !== null) window.cancelAnimationFrame(frameId)
    frameId = null
  }
  const observer = element ? new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting
    if (isVisible) start()
    else stop()
  }, { rootMargin: '120px' }) : null
  observer?.observe(element)
  const onVisibility = () => (document.hidden ? stop() : start())
  document.addEventListener('visibilitychange', onVisibility)
  start()

  return {
    kick: start,
    dispose() {
      stop()
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
    },
  }
}

/* --------------------------------------------------------------------------
   Hero: the 3D developer character
   -------------------------------------------------------------------------- */
const CHARACTER_IMAGE = 'images/hero-character.png'
/* Where the character's feet sit inside the image (fraction of width / height). */
const CHARACTER_ANCHOR = { x: 0.515, y: 0.088 }
const CHARACTER_SIZE = 5.6

export function HeroModelScene({ theme }) {
  const mountRef = useRef(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined
    const light = theme === 'light'
    const colors = PALETTE[light ? 'light' : 'dark']
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const isSmall = window.matchMedia('(max-width: 700px)').matches

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isSmall ? 1.5 : 2))
    renderer.setClearColor(0x000000, 0)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = light ? 1 : 1.1
    renderer.outputColorSpace = THREE.SRGBColorSpace
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTexture

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
    const lookTarget = new THREE.Vector3(0, 2.05, 0)
    let baseDistance = 12

    /* Lights */
    scene.add(new THREE.AmbientLight(0xffffff, light ? 0.5 : 0.25))
    const keyLight = new THREE.DirectionalLight(new THREE.Color('#fff1d6'), light ? 1.8 : 1.5)
    keyLight.position.set(4, 8, 6)
    scene.add(keyLight)
    const rimLight = new THREE.PointLight(new THREE.Color(colors.royalBright), 40, 14)
    rimLight.position.set(-3.5, 2, -2.5)
    scene.add(rimLight)
    const goldLight = new THREE.PointLight(new THREE.Color(colors.goldBright), 18, 10)
    goldLight.position.set(3, 1, 3)
    scene.add(goldLight)

    const glowTexture = createGlowTexture()
    const additive = colors.blending

    const root = new THREE.Group()
    scene.add(root)

    /* Back halo */
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: colors.royal, transparent: true, opacity: light ? 0.28 : 0.75, blending: additive, depthWrite: false }))
    halo.scale.set(7.5, 7.5, 1)
    halo.position.set(0, 2.5, -1.6)
    root.add(halo)
    const goldHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: colors.gold, transparent: true, opacity: light ? 0.16 : 0.3, blending: additive, depthWrite: false }))
    goldHalo.scale.set(4, 4, 1)
    goldHalo.position.set(0.4, 3.3, -1.4)
    root.add(goldHalo)

    /* The character */
    const characterTexture = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${CHARACTER_IMAGE}`, () => loop.kick())
    characterTexture.colorSpace = THREE.SRGBColorSpace
    characterTexture.anisotropy = renderer.capabilities.getMaxAnisotropy()
    const character = new THREE.Sprite(new THREE.SpriteMaterial({ map: characterTexture, transparent: true, alphaTest: 0.3, toneMapped: false }))
    character.center.set(CHARACTER_ANCHOR.x, CHARACTER_ANCHOR.y)
    character.scale.set(CHARACTER_SIZE, CHARACTER_SIZE, 1)
    root.add(character)
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.2), new THREE.MeshBasicMaterial({ map: glowTexture, color: '#000010', transparent: true, opacity: light ? 0.4 : 0.7, depthWrite: false }))
    contactShadow.rotation.x = -Math.PI / 2
    contactShadow.position.y = 0.006
    root.add(contactShadow)

    /* Optional rigged model: public/models/developer.glb (or .fbx) replaces the image
       and stands in its place. Any Mixamo idle animation works. */
    let mixer = null
    let disposed = false
    const modelSources = [
      { url: `${import.meta.env.BASE_URL}models/developer.glb`, type: 'gltf' },
      { url: `${import.meta.env.BASE_URL}models/developer.fbx`, type: 'fbx' },
    ]
    const fileExists = async (url) => {
      try {
        const response = await fetch(url, { method: 'HEAD' })
        return response.ok && !(response.headers.get('content-type') || '').includes('text/html')
      } catch {
        return false
      }
    }
    const placeRealisticModel = (model, animations) => {
      if (disposed) { disposeScene(model); return }
      const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
      model.scale.setScalar(4.4 / Math.max(size.y, 0.001))
      const box = new THREE.Box3().setFromObject(model)
      model.position.y -= box.min.y
      model.traverse((object) => {
        if (object.isMesh && object.material) {
          (Array.isArray(object.material) ? object.material : [object.material]).forEach((material) => { material.envMapIntensity = 0.8 })
        }
      })
      character.visible = false
      root.add(model)
      if (animations?.length) {
        mixer = new THREE.AnimationMixer(model)
        mixer.clipAction(animations[0]).play()
        mixer.update(0.01)
      }
      loop.kick()
    }
    ;(async () => {
      for (const source of modelSources) {
        if (disposed || !(await fileExists(source.url))) continue
        if (source.type === 'gltf') {
          const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
          new GLTFLoader().load(source.url, (gltf) => placeRealisticModel(gltf.scene, gltf.animations))
        } else {
          const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
          new FBXLoader().load(source.url, (fbx) => placeRealisticModel(fbx, fbx.animations))
        }
        return
      }
    })()

    /* Interaction state */
    const pointer = new THREE.Vector2()
    const tilt = new THREE.Vector2()
    let scrollProgress = 0
    let smoothScroll = 0
    const hero = mount.closest('.hero')
    const onPointerMove = (event) => {
      pointer.set((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
    }
    const onScroll = () => {
      if (!hero) return
      const rect = hero.getBoundingClientRect()
      scrollProgress = THREE.MathUtils.clamp(-rect.top / Math.max(rect.height, 1), 0, 1)
      if (reducedMotion.matches) loop.kick()
    }
    const resize = () => {
      const { width, height } = mount.getBoundingClientRect()
      if (!width || !height) return
      camera.aspect = width / height
      baseDistance = Math.max(11.4, 7.6 / camera.aspect)
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      loop?.kick()
    }

    const clock = new THREE.Clock()
    const render = () => {
      const delta = Math.min(clock.getDelta(), 0.05)
      const time = clock.elapsedTime
      const motion = reducedMotion.matches ? 0 : 1

      tilt.x += ((pointer.y * 0.3) - tilt.x) * 0.05
      tilt.y += ((pointer.x * 0.8) - tilt.y) * 0.05
      smoothScroll += (scrollProgress - smoothScroll) * (reducedMotion.matches ? 1 : 0.08)

      /* Camera drifts gently with the pointer */
      const distance = baseDistance * (1 + smoothScroll * 0.18)
      camera.position.set(lookTarget.x + tilt.y, lookTarget.y + distance * 0.1 - tilt.x, distance)
      camera.lookAt(lookTarget)

      const float = Math.sin(time * 1.3) * 0.05 * motion
      character.position.y = float + smoothScroll * 0.3
      contactShadow.scale.setScalar(1 - float * 0.8)
      halo.material.opacity = (light ? 0.28 : 0.75) + Math.sin(time * 0.8) * 0.06 * motion

      if (mixer) mixer.update(delta * motion)
      renderer.render(scene, camera)
    }

    const loop = createLoop({ element: mount, render, reducedMotion })
    const resizeObserver = new ResizeObserver(resize)
    resizeObserver.observe(mount)
    resize()
    onScroll()
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      disposed = true
      mixer?.stopAllAction()
      loop.dispose()
      resizeObserver.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('scroll', onScroll)
      disposeScene(scene)
      envTexture.dispose()
      pmrem.dispose()
      glowTexture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [theme])

  return <div className="three-hero-scene" ref={mountRef} aria-hidden="true" />
}

/* --------------------------------------------------------------------------
   Page background: a royal starfield you fly through as you scroll
   -------------------------------------------------------------------------- */
export function CosmicBackground({ theme }) {
  const mountRef = useRef(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return undefined
    const colors = PALETTE[theme === 'light' ? 'light' : 'dark']
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const isSmall = window.matchMedia('(max-width: 700px)').matches

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setClearColor(0x000000, 0)
    mount.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    scene.fog = new THREE.FogExp2(theme === 'light' ? 0xf4f2ea : 0x030820, 0.018)
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200)
    camera.position.set(0, 0, 12)

    const glowTexture = createGlowTexture()
    const DEPTH = 140

    const makeField = (count, color, size, opacity) => {
      const fieldPositions = new Float32Array(count * 3)
      for (let index = 0; index < count; index += 1) {
        fieldPositions[index * 3] = (Math.random() - 0.5) * 70
        fieldPositions[(index * 3) + 1] = (Math.random() - 0.5) * 44
        fieldPositions[(index * 3) + 2] = 15 - Math.random() * DEPTH
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(fieldPositions, 3))
      const points = new THREE.Points(geometry, new THREE.PointsMaterial({ color, size, map: glowTexture, transparent: true, opacity, blending: colors.blending, depthWrite: false, sizeAttenuation: true }))
      scene.add(points)
      return points
    }
    const stars = makeField(isSmall ? 900 : 1800, colors.star, 0.16, colors.starOpacity * 0.8)
    const goldDust = makeField(isSmall ? 180 : 360, colors.goldBright, 0.3, colors.starOpacity)
    const blueDust = makeField(isSmall ? 120 : 240, colors.royalBright, 0.38, colors.starOpacity * 0.8)

    /* Wireframe landmarks we fly past */
    const lineMaterial = (color, opacity) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: colors.blending, depthWrite: false })
    const landmarks = []
    const addLandmark = (geometry, color, opacity, position, spin) => {
      const mesh = new THREE.LineSegments(new THREE.WireframeGeometry(geometry), lineMaterial(color, opacity))
      mesh.position.set(...position)
      scene.add(mesh)
      landmarks.push({ mesh, spin })
      geometry.dispose()
      return mesh
    }
    addLandmark(new THREE.IcosahedronGeometry(6, 1), colors.gold, colors.lineOpacity, [16, 4, -22], [0.04, 0.06])
    addLandmark(new THREE.TorusGeometry(9, 0.6, 10, 64), colors.royalBright, colors.lineOpacity, [-18, -6, -50], [0.02, 0.05])
    addLandmark(new THREE.SphereGeometry(11, 24, 16), colors.gold, colors.lineOpacity * 0.8, [14, -2, -88], [0.01, 0.03])
    addLandmark(new THREE.OctahedronGeometry(5, 0), colors.royalBright, colors.lineOpacity * 1.2, [-14, 7, -112], [0.05, 0.04])

    /* Perspective floor grid */
    const grid = new THREE.GridHelper(200, 60, colors.royalBright, colors.royal)
    grid.material.transparent = true
    grid.material.opacity = theme === 'light' ? 0.1 : 0.16
    grid.material.depthWrite = false
    grid.position.set(0, -14, -50)
    scene.add(grid)

    let targetZ = 12
    let currentZ = 12
    const pointer = new THREE.Vector2()
    const look = new THREE.Vector2()

    const onScroll = () => {
      const max = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1)
      targetZ = 12 - (window.scrollY / max) * 105
      if (reducedMotion.matches) loop.kick()
    }
    const onPointerMove = (event) => {
      pointer.set((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1)
    }
    const resize = () => {
      camera.aspect = window.innerWidth / window.innerHeight
      camera.updateProjectionMatrix()
      renderer.setSize(window.innerWidth, window.innerHeight, false)
      loop?.kick()
    }

    const clock = new THREE.Clock()
    const render = () => {
      const delta = Math.min(clock.getDelta(), 0.05)
      const motion = reducedMotion.matches ? 0 : 1
      currentZ += (targetZ - currentZ) * (reducedMotion.matches ? 1 : 0.06)
      look.x += ((pointer.x * 1.2) - look.x) * 0.03
      look.y += ((-pointer.y * 0.8) - look.y) * 0.03
      camera.position.set(look.x, look.y, currentZ)
      camera.rotation.z = Math.sin(currentZ * 0.02) * 0.05
      stars.rotation.z += delta * 0.004 * motion
      goldDust.rotation.z -= delta * 0.006 * motion
      blueDust.position.y = Math.sin(clock.elapsedTime * 0.2) * 0.6 * motion
      landmarks.forEach(({ mesh, spin }) => {
        mesh.rotation.x += delta * spin[0] * motion
        mesh.rotation.y += delta * spin[1] * motion
      })
      renderer.render(scene, camera)
    }

    const loop = createLoop({ element: null, render, reducedMotion })
    resize()
    onScroll()
    window.addEventListener('resize', resize)
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('pointermove', onPointerMove, { passive: true })

    return () => {
      loop.dispose()
      window.removeEventListener('resize', resize)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('pointermove', onPointerMove)
      disposeScene(scene)
      glowTexture.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [theme])

  return <div className="cosmic-background" ref={mountRef} aria-hidden="true" />
}
