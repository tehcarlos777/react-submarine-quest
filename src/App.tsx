import { useEffect, useRef, useState } from 'react'
import './App.css'

const WIDTH = 900
const HEIGHT = 520
const SURFACE_Y = 64
const MAX_DIVERS = 6

type Rect = {
  x: number
  y: number
  w: number
  h: number
}

type Player = Rect & {
  speed: number
  fireCooldown: number
  depositCooldown: number
}

type Bullet = Rect & {
  speed: number
}

type Enemy = Rect & {
  speed: number
}

type Diver = Rect & {
  speed: number
}

type Explosion = {
  x: number
  y: number
  radius: number
  maxRadius: number
  life: number
}

type HudState = {
  score: number
  oxygen: number
  diversCarried: number
  gameOver: boolean
  message: string
}

type GameState = {
  player: Player
  score: number
  oxygen: number
  diversCarried: number
  bullets: Bullet[]
  enemies: Enemy[]
  divers: Diver[]
  explosions: Explosion[]
  keys: Set<string>
  enemySpawnTimer: number
  diverSpawnTimer: number
  lastTimestamp: number
  gameOver: boolean
  message: string
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const rectsOverlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

const randomRange = (min: number, max: number): number => Math.random() * (max - min) + min

const createEnemy = (): Enemy => ({
  x: WIDTH + randomRange(30, 180),
  y: randomRange(100, HEIGHT - 60),
  w: 30,
  h: 30,
  speed: randomRange(120, 210),
})

const createDiver = (): Diver => ({
  x: WIDTH + randomRange(40, 220),
  y: randomRange(120, HEIGHT - 70),
  w: 34,
  h: 22,
  speed: randomRange(55, 90),
})

const createExplosion = (x: number, y: number, maxRadius = 28): Explosion => ({
  x,
  y,
  radius: 2,
  maxRadius,
  life: 0.36,
})

const createGameState = (): GameState => ({
  player: {
    x: 120,
    y: HEIGHT * 0.45,
    w: 68,
    h: 28,
    speed: 240,
    fireCooldown: 0,
    depositCooldown: 0,
  },
  score: 0,
  oxygen: 100,
  diversCarried: 0,
  bullets: [],
  enemies: [],
  divers: [],
  explosions: [],
  keys: new Set<string>(),
  enemySpawnTimer: 0.2,
  diverSpawnTimer: 2.2,
  lastTimestamp: 0,
  gameOver: false,
  message: '',
})

const drawBackground = (ctx: CanvasRenderingContext2D) => {
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE_Y)
  sky.addColorStop(0, '#7dd3fc')
  sky.addColorStop(1, '#38bdf8')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, WIDTH, SURFACE_Y)

  const water = ctx.createLinearGradient(0, SURFACE_Y, 0, HEIGHT)
  water.addColorStop(0, '#0284c7')
  water.addColorStop(1, '#1e3a8a')
  ctx.fillStyle = water
  ctx.fillRect(0, SURFACE_Y, WIDTH, HEIGHT - SURFACE_Y)

  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, SURFACE_Y + 1)
  ctx.lineTo(WIDTH, SURFACE_Y + 1)
  ctx.stroke()
}

const drawEnemy = (ctx: CanvasRenderingContext2D, enemy: Enemy) => {
  const x = enemy.x
  const y = enemy.y
  const w = enemy.w
  const h = enemy.h
  const cx = x + w / 2
  const cy = y + h / 2
  const r = Math.min(w, h) * 0.36

  // Spikes.
  ctx.strokeStyle = '#94a3b8'
  ctx.lineWidth = 2.2
  for (let i = 0; i < 8; i += 1) {
    const angle = (Math.PI * 2 * i) / 8
    const inner = r + 1
    const outer = r + 8
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner)
    ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer)
    ctx.stroke()
  }

  // Mine body.
  const mineGradient = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, r + 2)
  mineGradient.addColorStop(0, '#94a3b8')
  mineGradient.addColorStop(0.55, '#64748b')
  mineGradient.addColorStop(1, '#334155')
  ctx.fillStyle = mineGradient
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fill()

  // Highlight bolt.
  ctx.fillStyle = '#e2e8f0'
  ctx.beginPath()
  ctx.arc(cx + 2, cy + 1, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#475569'
  ctx.beginPath()
  ctx.arc(cx + 2, cy + 1, 1.4, 0, Math.PI * 2)
  ctx.fill()
}

/** Cartoon diver */
const drawDiver = (ctx: CanvasRenderingContext2D, diver: Diver) => {
  const x = diver.x
  const y = diver.y
  const w = diver.w
  const h = diver.h
  const cx = x + w / 2
  const cy = y + h / 2

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(-1, 1)
  ctx.rotate(0.1)
  ctx.translate(-cx, -cy)

  // Rear legs + orange fins (tail of sprite = „tył” nurka).
  ctx.strokeStyle = '#5c1f2e'
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x + 8, y + 14)
  ctx.lineTo(x + 3, y + 12)
  ctx.moveTo(x + 8, y + 14)
  ctx.lineTo(x + 3, y + 17)
  ctx.stroke()

  ctx.fillStyle = '#ea580c'
  ctx.beginPath()
  ctx.moveTo(x + 2, y + 11)
  ctx.lineTo(x - 4, y + 9)
  ctx.lineTo(x + 1, y + 14)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x + 2, y + 17)
  ctx.lineTo(x - 4, y + 19)
  ctx.lineTo(x + 1, y + 15)
  ctx.closePath()
  ctx.fill()

  // Burgundy wetsuit torso.
  ctx.fillStyle = '#7f1d1d'
  ctx.beginPath()
  ctx.roundRect(x + 6, y + 8, w - 14, 9, 4)
  ctx.fill()

  // Blue BCD / vest.
  ctx.fillStyle = '#2563eb'
  ctx.beginPath()
  ctx.roundRect(x + 7, y + 7, w - 16, 6, 2.5)
  ctx.fill()
  ctx.fillStyle = '#93c5fd'
  ctx.fillRect(x + 9, y + 8.5, 3, 1.2)
  ctx.fillRect(x + w - 14, y + 8.5, 3, 1.2)

  // Silver tank on back (horizontal).
  ctx.fillStyle = '#cbd5e1'
  ctx.beginPath()
  ctx.roundRect(x + 8, y + 4.5, w - 18, 4, 2)
  ctx.fill()
  ctx.strokeStyle = '#0f172a'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 8, y + 4.5, w - 18, 4)

  // Head + black mask + blue eye (front of sprite).
  ctx.fillStyle = '#fcd7b8'
  ctx.beginPath()
  ctx.arc(x + w - 10, y + 11, 3.6, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.roundRect(x + w - 16, y + 9, 7, 4.5, 1.5)
  ctx.fill()
  ctx.fillStyle = '#38bdf8'
  ctx.beginPath()
  ctx.arc(x + w - 12.5, y + 11.2, 1.4, 0, Math.PI * 2)
  ctx.fill()

  // Yellow regulator hose toward tank.
  ctx.strokeStyle = '#eab308'
  ctx.lineWidth = 1.6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x + w - 14, y + 11)
  ctx.quadraticCurveTo(x + w - 6, y + 5.5, x + 12, y + 6)
  ctx.stroke()

  // Arm + small underwater camera.
  ctx.strokeStyle = '#5c1f2e'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(x + w - 8, y + 13)
  ctx.lineTo(x + w - 4, y + 16)
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.fillRect(x + w - 5, y + 15.5, 4.5, 3.2)
  ctx.fillStyle = '#334155'
  ctx.fillRect(x + w - 3.8, y + 16.4, 2, 1.4)

  ctx.restore()

  ctx.fillStyle = 'rgba(191, 219, 254, 0.95)'
  ctx.beginPath()
  ctx.arc(x + w - 2, y + 7, 1.1, 0, Math.PI * 2)
  ctx.arc(x + w + 0.5, y + 5.5, 0.85, 0, Math.PI * 2)
  ctx.arc(x + w + 2.5, y + 4.2, 0.55, 0, Math.PI * 2)
  ctx.fill()
}

const drawSubmarine = (ctx: CanvasRenderingContext2D, player: Player) => {
  const x = player.x
  const y = player.y
  const w = player.w
  const h = player.h

  // Soft shadow to separate the sprite from water.
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)'
  ctx.beginPath()
  ctx.ellipse(x + w * 0.5, y + h * 0.72, w * 0.5, h * 0.45, 0, 0, Math.PI * 2)
  ctx.fill()

  // Main hull.
  const hullGradient = ctx.createLinearGradient(x, y, x, y + h)
  hullGradient.addColorStop(0, '#fde047')
  hullGradient.addColorStop(0.55, '#facc15')
  hullGradient.addColorStop(1, '#eab308')
  ctx.fillStyle = hullGradient
  ctx.beginPath()
  ctx.roundRect(x, y + 2, w - 10, h - 4, h / 2)
  ctx.fill()

  // Nose cone.
  ctx.fillStyle = '#fbbf24'
  ctx.beginPath()
  ctx.moveTo(x + w - 14, y + 2)
  ctx.lineTo(x + w + 6, y + h / 2)
  ctx.lineTo(x + w - 14, y + h - 2)
  ctx.closePath()
  ctx.fill()

  // Conning tower.
  ctx.fillStyle = '#fef08a'
  ctx.beginPath()
  ctx.roundRect(x + 18, y - 11, 24, 13, 4)
  ctx.fill()
  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(x + 22, y - 7, 16, 3)

  // Periscope.
  ctx.fillStyle = '#94a3b8'
  ctx.fillRect(x + 29, y - 20, 3, 9)
  ctx.fillRect(x + 29, y - 20, 8, 3)

  // Portholes.
  const portholeY = y + h / 2
  ;[x + 14, x + 30, x + 46].forEach((px) => {
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(px, portholeY, 4, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.arc(px - 1, portholeY - 1, 2.1, 0, Math.PI * 2)
    ctx.fill()
  })

  // Tail + propeller.
  ctx.fillStyle = '#334155'
  ctx.fillRect(x - 7, y + h / 2 - 3, 8, 6)
  ctx.fillStyle = '#94a3b8'
  ctx.beginPath()
  ctx.moveTo(x - 8, y + h / 2)
  ctx.lineTo(x - 14, y + h / 2 - 5)
  ctx.lineTo(x - 14, y + h / 2 + 5)
  ctx.closePath()
  ctx.fill()

  // Small wake bubbles.
  ctx.fillStyle = 'rgba(186, 230, 253, 0.85)'
  ctx.beginPath()
  ctx.arc(x - 18, y + h / 2 - 1, 2.6, 0, Math.PI * 2)
  ctx.arc(x - 26, y + h / 2 + 2, 1.8, 0, Math.PI * 2)
  ctx.arc(x - 33, y + h / 2 - 2, 1.2, 0, Math.PI * 2)
  ctx.fill()
}

const drawExplosion = (ctx: CanvasRenderingContext2D, explosion: Explosion) => {
  const progress = 1 - explosion.life / 0.36
  const alpha = Math.max(0, 1 - progress)

  ctx.fillStyle = `rgba(251, 191, 36, ${0.28 * alpha})`
  ctx.beginPath()
  ctx.arc(explosion.x, explosion.y, explosion.radius * 0.7, 0, Math.PI * 2)
  ctx.fill()

  ctx.strokeStyle = `rgba(248, 250, 252, ${0.9 * alpha})`
  ctx.lineWidth = 2.2
  ctx.beginPath()
  ctx.arc(explosion.x, explosion.y, explosion.radius, 0, Math.PI * 2)
  ctx.stroke()
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const gameRef = useRef<GameState>(createGameState())
  const animationRef = useRef<number | null>(null)

  const [hud, setHud] = useState<HudState>({
    score: 0,
    oxygen: 100,
    diversCarried: 0,
    gameOver: false,
    message: '',
  })

  const restartGame = () => {
    gameRef.current = createGameState()
    setHud({
      score: 0,
      oxygen: 100,
      diversCarried: 0,
      gameOver: false,
      message: '',
    })
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase()
      if (
        ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd'].includes(
          key,
        )
      ) {
        event.preventDefault()
      }
      gameRef.current.keys.add(key)
    }

    const onKeyUp = (event: KeyboardEvent) => {
      gameRef.current.keys.delete(event.key.toLowerCase())
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return undefined

    const loop = (timestamp: number) => {
      const game = gameRef.current

      if (!game.lastTimestamp) {
        game.lastTimestamp = timestamp
      }
      const delta = Math.min((timestamp - game.lastTimestamp) / 1000, 0.033)
      game.lastTimestamp = timestamp

      if (!game.gameOver) {
        const { player, keys } = game
        const moveX =
          (keys.has('arrowright') || keys.has('d') ? 1 : 0) -
          (keys.has('arrowleft') || keys.has('a') ? 1 : 0)
        const moveY =
          (keys.has('arrowdown') || keys.has('s') ? 1 : 0) -
          (keys.has('arrowup') || keys.has('w') ? 1 : 0)

        player.x = clamp(player.x + moveX * player.speed * delta, 10, WIDTH - player.w - 10)
        player.y = clamp(player.y + moveY * player.speed * delta, 16, HEIGHT - player.h - 10)

        player.fireCooldown = Math.max(0, player.fireCooldown - delta)
        player.depositCooldown = Math.max(0, player.depositCooldown - delta)

        if ((keys.has(' ') || keys.has('enter')) && player.fireCooldown <= 0) {
          game.bullets.push({
            x: player.x + player.w - 2,
            y: player.y + player.h / 2 - 3,
            w: 12,
            h: 6,
            speed: 450,
          })
          player.fireCooldown = 0.25
        }

        if (player.y > SURFACE_Y + 8) {
          game.oxygen = Math.max(0, game.oxygen - delta * 7.5)
        } else {
          game.oxygen = Math.min(100, game.oxygen + delta * 28)
          if (game.diversCarried > 0 && player.depositCooldown <= 0) {
            game.score += game.diversCarried * 500
            game.diversCarried = 0
            player.depositCooldown = 0.8
          }
        }

        game.enemySpawnTimer -= delta
        game.diverSpawnTimer -= delta
        if (game.enemySpawnTimer <= 0) {
          game.enemies.push(createEnemy())
          game.enemySpawnTimer = randomRange(0.6, 1.25)
        }
        if (game.diverSpawnTimer <= 0) {
          game.divers.push(createDiver())
          game.diverSpawnTimer = randomRange(2.2, 4.2)
        }

        game.bullets.forEach((bullet) => {
          bullet.x += bullet.speed * delta
        })
        game.bullets = game.bullets.filter((bullet) => bullet.x < WIDTH + 30)

        game.enemies.forEach((enemy) => {
          enemy.x -= enemy.speed * delta
        })
        game.enemies = game.enemies.filter((enemy) => enemy.x + enemy.w > -30)

        game.divers.forEach((diver) => {
          diver.x -= diver.speed * delta
        })
        game.divers = game.divers.filter((diver) => diver.x + diver.w > -30)

        game.bullets = game.bullets.filter((bullet) => {
          let hit = false
          game.enemies = game.enemies.filter((enemy) => {
            const enemyHit = rectsOverlap(bullet, enemy)
            if (enemyHit) {
              hit = true
              game.score += 100
              game.explosions.push(
                createExplosion(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2),
              )
            }
            return !enemyHit
          })
          return !hit
        })

        const submarineRect: Rect = { x: player.x, y: player.y, w: player.w, h: player.h }
        game.divers = game.divers.filter((diver) => {
          const picked = rectsOverlap(submarineRect, diver) && game.diversCarried < MAX_DIVERS
          if (picked) {
            game.diversCarried += 1
            game.score += 60
          }
          return !picked
        })

        const touchedEnemy = game.enemies.some((enemy) => rectsOverlap(submarineRect, enemy))
        if (touchedEnemy) {
          game.gameOver = true
          game.message = 'Kolizja z przeciwnikiem!'
          game.explosions.push(
            createExplosion(player.x + player.w / 2, player.y + player.h / 2, 48),
          )
        }

        if (game.oxygen <= 0) {
          game.gameOver = true
          game.message = 'Zabraklo tlenu!'
        }
      }

      game.explosions = game.explosions
        .map((explosion) => ({
          ...explosion,
          life: explosion.life - delta,
          radius: Math.min(
            explosion.maxRadius,
            explosion.radius + (explosion.maxRadius * delta) / 0.28,
          ),
        }))
        .filter((explosion) => explosion.life > 0)

      drawBackground(ctx)

      const currentGame = gameRef.current
      currentGame.divers.forEach((diver) => drawDiver(ctx, diver))
      currentGame.enemies.forEach((enemy) => drawEnemy(ctx, enemy))
      currentGame.explosions.forEach((explosion) => drawExplosion(ctx, explosion))

      ctx.fillStyle = '#e2e8f0'
      currentGame.bullets.forEach((bullet) => {
        ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h)
      })

      drawSubmarine(ctx, currentGame.player)

      for (let i = 0; i < MAX_DIVERS; i += 1) {
        ctx.fillStyle = i < currentGame.diversCarried ? '#fef08a' : 'rgba(254, 240, 138, 0.25)'
        ctx.fillRect(16 + i * 18, 14, 12, 12)
      }

      setHud((prev) => {
        const next: HudState = {
          score: currentGame.score,
          oxygen: Math.round(currentGame.oxygen),
          diversCarried: currentGame.diversCarried,
          gameOver: currentGame.gameOver,
          message: currentGame.message,
        }
        if (
          prev.score === next.score &&
          prev.oxygen === next.oxygen &&
          prev.diversCarried === next.diversCarried &&
          prev.gameOver === next.gameOver &&
          prev.message === next.message
        ) {
          return prev
        }
        return next
      })

      animationRef.current = requestAnimationFrame(loop)
    }

    animationRef.current = requestAnimationFrame(loop)
    return () => {
      if (animationRef.current !== null) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [])

  return (
    <main className="submarine-quest-page">
      <header className="hud">
        <h1>Submarine Quest - React</h1>
        <div className="hud-items">
          <span>Score: {hud.score}</span>
          <span>Tlen: {hud.oxygen}%</span>
          <span>
            Nurkowie: {hud.diversCarried}/{MAX_DIVERS}
          </span>
          <button onClick={restartGame}>Restart</button>
        </div>
      </header>

      <section className="game-shell">
        <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} />
        {hud.gameOver && (
          <div className="overlay">
            <p>Game Over</p>
            <small>{hud.message}</small>
            <button onClick={restartGame}>Zagraj ponownie</button>
          </div>
        )}
      </section>

      <p className="help">
        Sterowanie: strzałki lub WSAD, strzał: spacja.
      </p>
    </main>
  )
}

export default App
