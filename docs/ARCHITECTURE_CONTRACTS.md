# 梦星大冒险 · Architecture Contracts (V2)

**Version 2 · Decoupled Ergonomic Controls, Ability-Star Swap & Boss Puzzle-Mechanism Bus**

Runtime entry is `index.html` → `src/main.js` → `src/game/GameWorld.js`. The browser build of 星之卡比 · 梦星大冒险 uses the bundled PNG artwork. The asset identifiers are stable pipeline keys. W1–W4 implement player mechanics, four stages, boss encounters and progression behind the exports below.

## 1. Ownership and imports

| Owner | Exclusive write set | Public import |
| --- | --- | --- |
| Core | `package.json`, `server.mjs`, `start_game.bat`, `index.html`, `styles/main.css`, `src/config/**`, `src/engine/**`, `src/game/**`, `src/main.js`, `docs/ARCHITECTURE_CONTRACTS.md`, `tests/engine.test.mjs` | Core imports each slice through its barrel |
| W1 | `src/player/**` | `src/player/index.js` |
| W2 | `src/levels/**` | `src/levels/index.js` |
| W3 | `src/bosses/**` | `src/bosses/index.js` |
| W4 | `src/systems/**` | `src/systems/index.js` |

- Each slice owns its barrel, helpers, content and optional local `*.test.mjs` files. Keep all edits inside its write set. The four P1 barrels transfer to their respective owners. No slice edits another barrel, the core test, manifest, UI, server, or this document.
- A slice may import its own relative modules and the read-only core `config` and `engine` modules. Route cross-slice requests through the live context below. Avoid imports from sibling slices, `GameWorld` or `main.js`. Keep browser modules importable in Node without DOM access at module initialization.
- Use explicit relative ES module specifiers with extensions. No runtime packages, build steps, external CDNs or install commands. Keep `data/` out of reads and writes. The asset pipeline owns `assets/`. The canonical 37 paths live in `src/config/assetManifest.js`.
- Preserve all exports, public fields, identifiers, time units, tag semantics and event meanings below. Extra private fields and files inside a slice are fine. Coordinate incompatible changes with the core owner as a versioned change before adopting them.
- Names and types below use TypeScript-style notation for readability. Implementation files remain plain JavaScript. A trailing `?` means optional. All frame hooks are synchronous. All factory calls return fresh mutable game state.

## 2. Runtime, clock and input

Run `node server.mjs` from the repository root with Node 20 or newer. Open `http://127.0.0.1:4173/` or use `start_game.bat` on Windows. The server binds to loopback and honors `PORT`. The launcher uses 4173. `GET` and `HEAD` serve files from the repository. `HEAD /index.html` includes `X-Game-Assets` with a comma-separated set of available keys. A generic static host without this optimization still works.

`VIEW` is 1280 × 720 logical pixels. Coordinates use world pixels, positive right and down. A rectangle starts at its **top left**. Velocities are px/s, accelerations px/s², durations seconds, angles radians, and `facing` is `1` or `-1`. Collision boxes never depend on PNG size or squash. `DT = 1 / 60`. Wall time, timers and game hooks all use seconds.

~~~ts
type Point = { x: number, y: number }
type Rect = Point & { w: number, h: number }
type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'inhale' | 'action' | 'slide' | 'drop'
type Buttons = Partial<Record<Action, boolean>>
type InputFrame = { held: Buttons, pressed: Buttons, released: Buttons }
type Ability = 'flame' | 'sword' | 'ice' | 'hammer'
type CopyTag = 'neutral' | Ability
type Tag = CopyTag | 'star' | 'super_pink_star'
type StageId = 'stage1' | 'stage2' | 'stage3' | 'stage4'
type BossId = 'tree_elder' | 'clockwork_penguin' | 'steam_airship' | 'star_hammer_king'
type Mode = 'map' | 'playing' | 'paused' | 'defeat' | 'clear'
type CheckpointMode = 'start' | 'tomato' | 'boss_door'
type Stats = {
  time: number, coins: number, dreamStars: number, capsules: number,
  scrolls: number, pinkParries: number, retries: number, hits: number
}
~~~

`new Input({ storage?, key? })` in `engine/input.js` exposes `key(event, down)`, `set(source, action, down)`, `consume()`, `reset()`, `bindKey(action, code)`, `resetBindings()`, `getBindings()` and `keysFor(action)`. Custom keybindings persist under `dream-star.keymap.v2` (`KEYMAP_STORAGE_KEY`). Both dual-handed layouts are active simultaneously out of the box, while synthetic legacy `action` frames remain supported for automated tests.

| Input (WASD / Arrow) | Action | Gameplay | Shell |
| --- | --- | --- | --- |
| A/D, ←/→ | `left` / `right` | Move with instant turnaround | Arrows choose a stage |
| W/S, ↑/↓ | `up` / `down` | Enter/return portal, crouch, drop with Jump, aerial pogo | Arrows choose a stage |
| K / Space, Z | `jump` | 0-frame cancel jump, air puff, aerial pink counter, cannon fire | Space retries on defeat |
| J, X | `attack` | Multi-move attacks (tap / hold / air / slide-dash / pogo), spit, cannon fire | — |
| U / I, C | `inhale` | Direct inhale at any time, instant elemental transform & ability-star swap | — |
| L / Shift, V | `slide` | 0-frame cancel slide dodge (0.18 s i-frames) + Slide→Jump momentum cancel | — |
| Q | `drop` | Pop equipped copy ability out as a bouncing re-inhalable `abilityStar` | — |
| Esc / P, R | — | Pause, reload current checkpoint | Esc goes back, R retries defeat |
| Enter / Tab, M / B | — | — | Confirm / focus, mute / music |

`GameWorld` is a named export. Its public entry points are below. The optional `levels` override is a complete W2 module object for deterministic test rooms.

~~~ts
new GameWorld(options?: {
  progression?: Progression, audio?: AudioSystem,
  onEvent?: (event: {type: string, [key: string]: unknown}) => void,
  levels?: typeof import('../src/levels/index.js')
})
world.startStage(stageId: StageId): GameWorld
world.advance(seconds: number, input?: Partial<InputFrame> | (() => InputFrame)): number
world.step(input?: Partial<InputFrame>): void
world.pause(): void
world.resume(): void
world.retry(): boolean
world.toMap(): void
~~~

- `advance` returns the number of simulation ticks. Use `world.advance(elapsed, () => input.consume())` for a render loop. Inputs survive frames with zero ticks. `step` advances exactly one active simulation tick and bypasses wall-clock hit-stop for deterministic tests. `FixedStepper.freeze(0.045)` consumes exactly 45 ms of wall time. A stopped or paused world never runs a frame hook.
- The browser caps a single elapsed interval at 0.25 s, pauses on loss of focus or visibility, and renders interpolation from the clock remainder. Never update gameplay inside a draw call, RAF callback owned by a slice, `setTimeout` or an audio callback. Use simulation time for AI and motion. Gacha randomness belongs to W4.
- Read `world.mode`, `stage`, `level`, `player`, `stageStats`, `checkpointMode`, `checkpoint`, `trial`, `boss`, `attacks`, `progressCard`, `result`, `clock`, `camera` and `particles`. A new run starts zeroed stats and a fresh room. The map has no active level or boss. `world.boss` is an encounter. `ctx.boss` is its body.

### Tick order and transitions

1. Increment `ticks` and `stageStats.time = ticks * DT`. Decay player flash and immunity, and advance particles. If a bubble exists, advance its path and camera, then end the tick. Room and encounter clocks wait during rescue.
2. Update terrain, zones and barrel angles. Call W2 `updateLevel` in regular/trial rooms, or W3 `encounter.update` in the locked arena. Advance weights and frozen blocks.
3. Run W1 `controller.update` once unless in a barrel. Inside a barrel, Jump or Action launches. Check pits, enter barrels, collect nearby items, use an Up-edge portal, then check the boss threshold. Room transitions terminate this tick.
4. Integrate attacks, resolve inhale first, then player hits in swept contact order, then hostile shots and pink traps. Finish enemy, hazard and boss contact, then follow the camera. Victory prevents a later contact from undoing the clear.
5. Non-playing modes freeze simulation. Retry is synchronous. It replaces the room, boss, projectiles and particles, clears input edges and hit-stop, and restores the checkpoint ability and full hearts. Elapsed time and run pickups survive. `startStage` always creates a new run.

## 3. Shared context, body and effects

Factories and hooks receive the same frozen `ctx` handle. Its getters are live. Resolve `ctx.level` on each update because portals and retries replace rooms. During controller construction no active player or level exists. During `createStage` the descriptor exists and `ctx.level` is null. During `createTrialRoom` the previous main room is still current. During boss construction the arena is current and `ctx.boss` is null.

~~~ts
interface Context {
  readonly stage: Stage | null
  readonly level: Room | null
  readonly player: Player
  readonly boss: BossBody | null
  readonly stageStats: Stats
  readonly progression: SaveState
  readonly checkpointMode: CheckpointMode
  spawnProjectile(spec: AttackSpec): Attack
  spawnHitbox(spec: AttackSpec): Attack
  dropAbilityStar(ability: Ability, opts?: Partial<AbilityStar>): AbilityStar | null
  spit(): boolean
  damagePlayer(amount?: number, source?: string | number): boolean
  collect(item: Pickup): boolean
  solvePuzzle(puzzle: Puzzle): void
  setArenaPlatforms(tiles: Platform[]): void
  play(id: string): void
  burst(x: number, y: number, color?: string, count?: number, speed?: number): void
  shake(amount?: number, duration?: number): void
  hitStop(seconds: number): void
  emit(type: string, details?: object): void
}
type Visual = {
  spriteKey: string, anchor: 'bottom-center' | 'center', facing: 1 | -1,
  scaleX: number, scaleY: number, hitFlash: number, artW?: number, artH?: number
}
type Body = Rect & {
  prevX: number, prevY: number, vx: number, vy: number, facing: 1 | -1,
  onGround: boolean, groundId: string | null, blockedX?: boolean, blockedY?: boolean,
  dropId: string | null, dropTimer: number, coyote: number, jumpBuffer: number,
  windVx: number, bounceLock: number, floatTime: number, launchTime: number,
  cannonId: string | null, invulnerable: number, hitFlash: number,
  scaleX: number, scaleY: number, bubble: null | {from: Point, to: Point, elapsed: number}
}
~~~

Core owns run stats, lifetime, inventory grants, damage and transitions. W1 owns the player's movement and pose. W2 owns current non-frozen enemy AI, level logic and custom puzzle reactions. W3 owns its encounter. W4 owns persistent state and audio. Use the context methods for other mutations. Use one world-space AABB per simulation body. Previous positions must be from the start of this tick, including direct scripted movement.

### Physics exports in `src/engine/physics.js`

| Call | Meaning |
| --- | --- |
| `createBody(spec = {}) → Body` | Fills mutable motion fields and initializes previous coordinates. Defaults to 44 × 52. W1 supplies 46 × 52. |
| `moveBody(body, room, dt = DT, gravity = RULES.gravity) → Platform \| null` | Updates previous coordinates, integrates velocity, carries riders, resolves solid axes and one-way landings. Returns the supporting surface. |
| `movePlayer(player, room, frame = EMPTY_INPUT, dt = DT, opts = {})` | Sets speed with `opts.speed` or fixes horizontal velocity with `opts.lockVx`. Returns `jump`, `puff`, `land`, `drop`, `launch` or null. Integrates exactly once. |
| `expandTilemap(grid) → Platform[]`, `prepareRoom(room) → Room` | Expand compact terrain and initialize beat/motion/cannon state. Core calls preparation once per new room. |
| `updatePlatforms(room, dt = DT)`, `beatState(seconds, color, interval = 1.6)` | Terrain clock and deterministic `{active, warning, blink}`. Core calls once per active room tick. |
| `refillPuffs(p)`, `bounce(p, speed = 685)` | Reset air charges. Bounce launches upward and protects its initial ascent from jump release. |
| `enterCannon(p, cannon) → boolean`, `launchCannon(p, cannon)` | Arm and fire the trajectory. Core owns both transitions. |
| `startRescue(p) → boolean`, `updateRescue(p, dt = DT)` | Charge a heart, then follow an eased return path. Core handles the fatal branch. |
| `overlaps(a,b)`, `sweep(a,b)`, `center(rect)` | Strict AABB, relative time of impact in [0,1] or Infinity, and center point. |
| `clamp(n,min,max)`, `approach(n,target,delta)`, `countdown(time,dt)` | Bounded scalar helpers. Countdown snaps to zero at a tick boundary. |

`src/config/constants.js` owns `VIEW`, `DT`, `RULES`, `ABILITIES`, `ELEMENTS`, `ABILITY_NAMES`, `EVOLUTIONS`, `BOSS_IDS` and `ENEMY_TAGS`. The baseline uses gravity 2060, run speed 338, jump speed 750, coyote time 0.1 s, buffer 0.13 s, and three air puffs. Stable solid ground updates `lastSafeAnchor` only while fully supported and clear of hazards. Moving, temporary, unsafe or one-way supports refill charges without moving the anchor. A pit crossing at `player.y > room.pitY` deducts one heart. At zero the defeat card opens immediately. Otherwise an invulnerable bubble returns the player over 1.05 s, then grants 1.5 s of protection and full puffs.

## 4. W1 · `src/player/index.js`

~~~ts
export function createPlayerController(ctx: Context): PlayerController
type Loadout = { maxHearts: number, maxAirPuffs: 3 | 4, tiers: Record<Ability, 1 | 2> }
type Mouthful = CopyTag | 'super_pink_star' | null
type Player = Body & Visual & Loadout & {
  hp: number, airPuffsLeft: number, lastSafeAnchor: Point,
  ability: CopyTag, mouthfulType: Mouthful, inhaling: boolean, intake: Rect | null,
  cooldown: number, slideTime: number, parryWindow: number,
  state: 'idle' | 'run' | 'jump' | 'puff' | 'inhale' | 'mouthful' | 'attack' |
         'slide' | 'launch' | 'cannon' | 'rescue'
}
interface PlayerController {
  readonly player: Player
  reset(spawn: Point, loadout: Loadout): void
  update(dt: number, input: InputFrame): void
  takeMouthful(type: Exclude<Mouthful, null>): boolean
  equipAbility(ability: CopyTag): boolean
}
~~~

- Create the `player` object immediately and preserve its identity. `reset` replaces its fields in place with a fresh body, neutral ability, full HP and puffs, null intake and mouthful, and the spawn anchor. World placement restores carried ability, optional HP and optional mouthful after reset. The factory may be reused for many runs.
- Consume edge-triggered changes, call `movePlayer` once, compute the final world-space intake rectangle (`185 px` ahead), then pose. Never lock `vx = 0` during normal ground/air attacks. Pressing `jump` or `slide` cancels attack recovery, charge, or active inhale on frame 0; `slide` (`0.24 s`) grants `0.18 s` dodge invulnerability and cancels smoothly into a momentum jump. Pressing `attack` while floating/puffed immediately exhales and attacks on the same tick.
- While inhaling, `GameWorld` pulls nearby inhalable enemies, `isPinkParry` stars/traps, and `world.abilityStars` (`grace <= 0`) gently toward Kirby's mouth. Capturing an elemental donor via `inhale` or capturing any `abilityStar` immediately transforms Kirby via `equipAbility` (no `↓` required) and pops out any replaced ability as a bouncing `abilityStar` (`ttl: 18`, `grace: 0.42`), emitting `abilitySwap`. Pressing `Q` (`drop`) also spawns a bouncing `abilityStar` so the player can re-inhale it anytime. Capturing a `neutral` enemy or `isPinkParry` star sets `mouthfulType` without clearing Kirby's equipped `ability`.
- Multi-move derivations on `attack`: Neutral fires a short-range Air Puff Pop; `flame` offers Fireball tap, continuous Flamethrower hold (`>= 0.16 s`) and Flame Dash (`Slide/Rush + attack`); `sword` offers 3-hit ground combo (plus full-HP Tier-2 beam), 360° Aerial Sword Wheel, `Down + Air` Pogo Slash bounce, and Charged Spin Cleave (`>= 0.28 s` hold & release); `ice` offers Frost Breath tap/hold, 360° Crystal Ice Ring in air, and Ice Skate Lance (`Slide/Rush + attack`); `hammer` offers Star Mallet Smash + shockwave, 360° Giant Hammer Wheel in air, and Blazing Grand Hammer Flip (`>= 0.32 s` hold & release).
- Maintain `parryWindow` in seconds for a fresh airborne Jump edge. Core tests downward crossing independently. W1 never increments the parry count or awards pickups directly.

| Copy tag | Tier I | Tier II name and attack shape | Puzzle bus |
| --- | --- | --- | --- |
| `flame` | Fire shot | 青焰飞龙 · large piercing flame | Fuses, ice walls, torches |
| `sword` | Forward slash | 星光大剑 · extended piercing arc | Ropes, vines |
| `ice` | Frost shot | 暴风雪王冠 · wide freezing projectile | Freeze enemies and liquid surfaces |
| `hammer` | Heavy close swing | 星陨重锤 · enlarged high-damage strike | Stakes, armored crates |

`tiers` uses numeric 1 or 2. Tier II retains its base elemental tag. The sample uses a larger footprint, additional damage and piercing. W1 may enrich move states and timings while retaining these contact effects and the public states. Use the eight manifest pose keys through `spriteKey`. The default visual anchor stays at the feet.

## 5. W2 · `src/levels/index.js`

~~~ts
export const STAGES: Stage[]
export function createStage(stageId: StageId, ctx: Context): Room
export function createTrialRoom(trialId: string, ctx: Context): Room
export function updateLevel(dt: number, ctx: Context): void
export function onPuzzleHit(puzzle: Puzzle, hit: Attack, ctx: Context): void
export function onEnemyDefeated(enemy: Enemy, cause: string, ctx: Context): void

type Stage = {
  id: StageId, number: 1 | 2 | 3 | 4, name: string, subtitle: string,
  donor: EnemyKind, element: Ability, bgKey: string, bossId: BossId, parSeconds: number
}
type Arena = Rect & { triggerX: number, spawn: Point, bossId: BossId }
type Room = {
  id: string, bgKey: string, width: number, height: number, pitY: number, time: number,
  spawn: Point, minX?: number, maxX?: number, arena?: Arena | null, tilemap?: Tilemap,
  platforms: Platform[], zones: Zone[], cannons: Cannon[], puzzles: Puzzle[],
  enemies: Enemy[], collectibles: Pickup[], portals: Portal[], traps: Trap[],
  signs: (Point & { text: string })[]
}
type Tilemap = { rows: string[], size: number, x?: number, y?: number }
type Entity = Rect & { id: string }
type Platform = Entity & {
  kind: 'solid' | 'oneWay' | 'moving' | 'cookie' | 'beat' | 'fragile' | 'iceCrust',
  safe?: boolean, oneWay?: boolean, hidden?: boolean, broken?: boolean, active?: boolean,
  motion?: { dx?: number, dy?: number, period: number, phase?: number },
  color?: 'red' | 'blue', interval?: number, gate?: boolean, arenaPart?: boolean,
  material?: 'iceWall' | 'crate' | 'stake' | 'vine',
  prevX?: number, prevY?: number, dx?: number, dy?: number, baseX?: number, baseY?: number,
  remaining?: number, state?: 'wobble' | 'gone' | null, warning?: boolean, blink?: boolean
}
type Zone = Entity & {
  kind: 'wind' | 'spikes' | 'water' | 'magma', ax?: number, ay?: number, frozenFor?: number
}
type Cannon = Entity & {
  kind: 'cannon', minAngle?: number, maxAngle?: number, rotationSpeed?: number,
  angle?: number, speed?: number, duration?: number, cooldown?: number,
  requiresFuse?: boolean, lit?: boolean
}
type Pickup = Entity & {
  kind: 'coin' | 'dreamStar' | 'capsule' | 'tomato' | 'scroll',
  taken?: boolean, spawn?: Point, spriteKey?: string
}
type Portal = Entity & {
  kind: 'trial' | 'return', trialId?: string, returnTo?: Point, completed?: boolean
}
type Trap = Entity & {
  kind: string, isPinkParry?: boolean, spriteKey?: string, damage?: number,
  canInhale?: boolean, pierce?: boolean, dead?: boolean, prevX?: number, prevY?: number
}
type Puzzle = Entity & {
  kind: 'fuse' | 'torch' | 'iceWall' | 'rope' | 'vine' | 'weight' |
        'crackedFloor' | 'plate' | 'stake' | 'crate',
  platformId?: string, targets?: string[], solved?: boolean, falling?: boolean, vy?: number
}
~~~

All room arrays are required, including empty ones. Set `time = 0`. Factories return unshared instances on every call. Use nonempty, stable room-local IDs across retries. Keep linked objects unique across platform, cannon and puzzle namespaces. Pickups and portals share one reward namespace. Avoid `/` in IDs and reserve `grid:` and `crust:` prefixes for core-generated tiles. Coordinates are world-space, including boss spawns. Place each player spawn on a stable solid tile at `spawn.y = floor.y - 52`.

| Stage | Name | Background | Demonstration donor | Encounter | P1 par |
| --- | --- | --- | --- | --- | --- |
| `stage1` | 绿风果园草原 | `bg_stage1` | `ember` | `tree_elder` | 95 s |
| `stage2` | 冰晶魔术遗迹 | `bg_stage2` | `chilly` | `clockwork_penguin` | 110 s |
| `stage3` | 熔岩蒸汽机械城 | `bg_stage3` | `knight` | `steam_airship` | 125 s |
| `stage4` | 星空王座回廊 | `bg_stage4` | `bonkers` | `star_hammer_king` | 140 s |

### Terrain and puzzle authoring

- Optional tilemap rows run top to bottom. `size` is one positive cell width and height. A space or `.` is empty, `#` solid, `=` one-way and `*` fragile. Consecutive solids or one-ways are merged within a row. A fragile cell remains independently breakable. Generated IDs are `grid:row:column` using the first column. Explicit platforms coexist with these tiles.
- Motion uses the authored origin plus amplitude times `sin(2π × (time / period + phase))`. The phase is in cycles. Give every moving platform a motion with a positive period. Moving, cloud, cookie and beat surfaces allow passage from below by default. Specify `oneWay: false` for a solid moving body. Rider carry comes from `dx` and `dy`. W2 must not apply carry twice.
- Cookies start idle, wobble on first landing for 1.4 s, disappear for 3.5 s and reset. Beat tiles require a red or blue color. Red starts active. The default half-cycle is 1.6 s and the final 0.4 s blinks. Mark temporary, gated and breakable support as `safe: false`. Flags `hidden`, `broken` or `active === false` remove collision.
- Wind applies `ax` and `ay` every tick. Negative `ay` lifts. Water, magma and spikes damage on overlap. Ice hits refresh a five-second one-way `crust:<zoneId>` over a liquid and suppress its damage while frozen.
- Cannon overlap automatically seats the player unless cooling down or waiting for a fuse. Its aim oscillates between the two endpoint angles. Default rotation speed is 2.6 rad/s for the oscillator. Jump or Action launches at 1150 px/s for 0.55 s with no gravity, shattering fragile walls along the path. Define a safe alternative route if ignition needs an expendable copy ability.

| Receiver | Trigger | Core result |
| --- | --- | --- |
| `fuse`, `torch` | `flame` | Light linked cannon, reveal hidden platform |
| `iceWall` | `flame` | Break the attached solid |
| `rope` | `sword` | Drop a linked weight or reveal a bridge |
| `vine` | `sword` | Break the attached solid |
| `weight` → `crackedFloor` | Falling weight overlaps its linked floor | Remove both receivers, break the floor support, reveal linked terrain |
| `plate` | Grounded frozen block overlaps the plate | Park the block on the plate and open linked gate |
| `stake`, `crate` | `hammer` | Flatten or shatter the attached solid, open linked vault |

`platformId` points to the receiver's own collidable support. `targets` is an array of platform, cannon or weight IDs. Solving a receiver marks it solved once, breaks its support, opens any `gate: true` platform, unhides other targeted platforms, lights cannons and releases weights. A plate must overlap the bottom of a resting frozen block. A cracked floor needs a weight target link. Place hidden platforms in a dark room with a torch targeting their IDs.

W2 `onPuzzleHit` runs on contact after the built-in tag check, including a mismatched tag. Inspect `puzzle.solved` before playing success effects. Additional conditions can call `ctx.solvePuzzle`. `updateLevel` handles patrols, bespoke puzzles and scripted traps. Skip dead or frozen enemies. Core advances frozen blocks, weights, platform timers, movement of spawned attacks and contact resolution.

### Enemies, trials and pickups

~~~ts
type EnemyKind = 'waddle' | 'bronto' | 'ember' | 'knight' | 'chilly' | 'bonkers'
type Enemy = Body & Visual & {
  id: string, kind: EnemyKind, hp: number, copyTag: CopyTag,
  canInhale?: boolean, dead?: boolean, frozen?: boolean, parked?: boolean,
  homeX?: number, homeY?: number, range?: number, cooldown?: number
}
~~~

| Kind | AI role | Copy tag | Sprite |
| --- | --- | --- | --- |
| `waddle` | Walking patrol | `neutral` | `enemy_waddle` |
| `bronto` | Oscillating flyer with center anchor | `neutral` | `enemy_bronto` |
| `ember` | Fire shooter | `flame` | `enemy_ember` |
| `knight` | Short-range rushing guard | `sword` | `enemy_knight` |
| `chilly` | Frost shooter | `ice` | `enemy_chilly` |
| `bonkers` | Heavy hopping patrol | `hammer` | `enemy_bonkers` |

W2 may add internal AI fields. `onEnemyDefeated` receives the already marked enemy and a cause such as a tag, `inhale`, `stomp`, `launch`, `iceBlock` or `pit`. Ice replaces normal damage with a frozen state. Player contact kicks a stationary block at 575 px/s. A sliding block clears enemies in its path. Core skips AI-managed deaths already marked `dead`.

Each main stage offers three Dream Stars in total, including one per completed trial. A trial entrance requires `trialId`. Give it a stable `returnTo` beside the entrance or core uses the last safe anchor. On Up-edge contact, core suspends the exact main room, clears transient attacks, and calls `createTrialRoom`. A trial has an exit portal of kind `return`, its own spawn, IDs and room clock, and no arena. Completing it restores the main room, grants one star and one evolution scroll, and marks the entrance completed. Retry during a trial uses the main checkpoint. Room-local pickups retain their run ledger entries.

`collect` is idempotent per `roomId/itemId` in a run. Core credits coins, capsules and scrolls to W4 immediately. A tomato restores full HP and records `item.spawn` or the last safe anchor and ability. Boss-door entry overrides a tomato checkpoint. World retry preserves pickup IDs, trial rewards and stats. A fresh challenge permits earning rewards again.

## 6. Combat and event bus

~~~ts
type AttackSpec = Rect & {
  team: 'player' | 'hostile', tag?: Tag, damage?: number, stagger?: number,
  vx?: number, vy?: number, gravity?: number, ttl?: number,
  pierce?: boolean, isPinkParry?: boolean, canInhale?: boolean,
  follow?: boolean, facing?: 1 | -1, spriteKey?: string
}
type Attack = AttackSpec & {
  id: number, kind: 'projectile' | 'melee', tag: Tag, damage: number, stagger: number,
  vx: number, vy: number, gravity: number, ttl: number, pierce: boolean,
  canInhale: boolean, prevX: number, prevY: number, hitIds: Set<string>,
  offsetX?: number, offsetY?: number, dead?: boolean
}
~~~

- Supply `team` and a finite positive-sized box. The default tag is `neutral`. Speed and gravity default to zero, damage and stagger to one. TTL is 3 s for projectiles or 0.12 s for melee. Projectiles default to inhalable and melee does not. `follow: true` is player-only and preserves the initial offset. Give hostile moving hazards a velocity or update a W2 trap's previous and current positions.
- `spawnProjectile` and `spawnHitbox` return the live registered attack. Core assigns unique IDs and prevents repeated hits against a target by tracking `kind:id` in each attack's `hitIds`. Player attacks query puzzle receivers, liquid surfaces, enemies, bosses and blocking solids in contact order. A nonpiercing projectile stops on impact. A piercing attack can reach additional targets. The super tag defaults to piercing, damage 6 and stagger 6.
- Set `isPinkParry: true` on a hostile projectile or W2 trap. This draws the pulsing magenta halo and `prop_pink_parry_star`. An airborne Jump edge or downward stomp destroys the target, grants at least 0.25 s immunity, requests 45 ms hit-stop, restores all puffs and bounces at 930 px/s. It credits exactly one `pinkParries`.
- Inhale has priority over a simultaneous stomp. A captured pink star sets `mouthfulType = 'super_pink_star'`. Spitting emits a 99 × 99, 1050 px/s piercing projectile and counts the counter **on spit**. A normal spit is a 48 × 48 star at 710 px/s with damage 2. Core alone counts both routes.
- `damagePlayer(amount = 1, source = 'contact')` returns false when protected, out of play, launched or in a barrel. Regular hits grant 1.2 s immunity and 0.14 s flash. Pit recovery has its own one-heart rule.

`onEvent` is synchronous and receives one object containing `type` and the extra fields listed here. The shell uses events for notices and mode transitions. Slices may emit their own namespaced notifications through `ctx.emit`. Reserve the names in this table for core.

| Event | Extra fields |
| --- | --- |
| `start`, `retry` | `stageId`, `checkpointMode` respectively |
| `map`, `pause`, `resume`, `checkpoint`, `cannon`, `rescue`, `arenaChange` | None |
| `collect`, `puzzle` | `id`, `kind`. A trial grant uses `kind = 'trialReward'` |
| `trialStart`, `trialClear` | `trialId` |
| `boss`, `bossPhase` | `bossId`, `phase` respectively |
| `inhale`, `parry` | `mouthfulType`, `method: 'stomp' \| 'spit'` respectively |
| `hurt`, `enemyDefeated`, `freeze` | `{source,hp}`, `{id,cause}`, `{id}` respectively |
| `defeat`, `clear` | `card: ProgressCard \| null`, `result: ClearResult` respectively |

## 7. W3 · `src/bosses/index.js`

~~~ts
export function createBossEncounter(bossId: BossId, ctx: Context): Encounter
type BossBody = Body & Visual & {
  id: BossId, name: string, hp: number, maxHp: number, phase: number,
  phaseCount: number, stagger: number, stunned: number, state: string,
  shielded?: boolean, shieldLabel?: string
}
type BossMechanism = Rect & {
  id: string, kind: 'mouth' | 'hat' | 'switch' | 'cannon' | 'orb' | 'hatch',
  active: boolean, lit?: boolean, gleam?: number, aimAngle?: number, label?: string
}
type Telegraph = Rect & { kind: 'pink' | 'column', progress: number }
interface Encounter {
  readonly body: BossBody
  readonly telegraphs: Telegraph[]
  readonly mechanisms?: BossMechanism[]
  puzzleHint?: string
  update(dt: number): void
  takeHit(hit: Attack): boolean
  onMechanismHit?(mech: BossMechanism, hit: Attack | { team: 'player', tag: string, damage: number, stagger: number }): boolean
  onPlayerOverlapMechanism?(mech: BossMechanism, player: Player, input: InputFrame): boolean
  dispose(): void
}
type ProgressCard = { name: string, phase: number, phaseCount: number, progress: number }
~~~

| Encounter | Chinese name | P1 HP / phases | Sprite keys |
| --- | --- | --- | --- |
| `tree_elder` | 贪吃巨树长老 | 12 / 2 | `boss_tree_p1` → `boss_tree_p2` |
| `clockwork_penguin` | 发条魔术企鹅 | 14 / 2 | `boss_penguin` |
| `steam_airship` | 蒸汽齿轮飞艇舰长 | 12 / 2 | `boss_airship` with center anchor |
| `star_hammer_king` | 星锤大王 | 21 / 3 | `boss_king_p1` for phases 1–2 → `boss_king_p3` |

- Entering `player.x >= arena.triggerX` sets `checkpointMode = 'boss_door'`. The world locks horizontal bounds to `[arena.x, arena.x + arena.w]`, restores the player at the safe door with full HP, clears transient attacks and constructs the encounter. Reserve a permanent support below the entry anchor.
- Own time, animation, `prevX/prevY`, invulnerability, hit flash, stagger, phase changes and attack scheduling in W3. Maintain integer phases from 1 to `phaseCount` and clamp health to `[0,maxHp]`. `takeHit` returns true for an accepted hit. The core reads updated HP and phase immediately and owns the one-time clear transition. W3 never grants persistent rewards.
- Cycle through recovery → visible warning → attack → recovery. Telegraph rectangles are in world coordinates with normalized progress from 0 to 1. Preserve the warned area through release. P1 alternates a pink lane with marked columns. Its first counter opportunity appears within ten simulation seconds. At stagger 8, the reference encounter clears warnings and stuns for 1.25 s. `dispose` clears warnings and resources when the world replaces the encounter.
- For the P1 final phase, `ctx.setArenaPlatforms(tiles)` replaces only `arenaPart: true` surfaces. Core marks replacement tiles unsafe, preserves the entrance, and bounces a displaced rider. Supply three moving platforms with unique IDs and positive periods. Rebuilding the room on retry restores the original floor.
- At zero player HP the world freezes, snapshots `progress = 1 - hp / maxHp` from the boss and displays phase progress. `立即重战 Boss (R / Space)` calls `retry()` directly. The next encounter begins at phase 1 with full HP on both sides, with previous attack and mouthful state cleared. There is no countdown, scene reload or loss of run collectibles.

Minimal warning release in W3, with coordinates matching the warning at fire time

~~~js
ctx.spawnProjectile({
  team: 'hostile', tag: 'star', isPinkParry: true,
  x: lane.x + lane.w - 56, y: lane.y, w: 56, h: 56,
  vx: -265, vy: 0, ttl: 5,
})
~~~

## 8. W4 · `src/systems/index.js`

~~~ts
export const WORKSHOP: Upgrade[]
export const CARDS: Card[]
export const LORE: {spriteKey: string, name: string, text: string}[]
export function createProgressionSystem(options?: {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null,
  key?: string, random?: () => number
}): Progression
export function computeStageRank(stats: RankInput): Rank
export function createAudioSystem(): AudioSystem

type Rank = 'B' | 'A' | 'S' | '闪耀皇冠'
type RankInput = Pick<Stats, 'time' | 'dreamStars' | 'pinkParries'> & {
  hearts: number, maxHearts: number, parSeconds: number
}
type ClearResult = Stats & RankInput & {rank: Rank}
type UpgradeId = 'puffs' | 'hearts' | Ability
type Upgrade = {
  id: UpgradeId, name: string, cost: number, currency: 'coins' | 'scrolls', limit: number
}
type Card = {id: string, name: string, weight: number, rare: boolean}
type SaveState = {
  coins: number, capsules: number, scrolls: number,
  upgrades: Record<UpgradeId, number>, cards: Record<string, number>, pity: number,
  best: Partial<Record<StageId, {rank: Rank, time: number, dreamStars: number}>>,
  muted: boolean, bgm: boolean
}
interface Progression {
  readonly state: SaveState
  getLoadout(): Loadout
  reward(delta: Partial<Pick<SaveState, 'coins' | 'capsules' | 'scrolls'>>): void
  buy(id: UpgradeId): boolean
  draw(): Card | null
  recordClear(id: StageId, result: ClearResult): void
  setAudio(options: {muted?: boolean, bgm?: boolean}): void
}
interface AudioSystem {
  configure(options: {muted: boolean, bgm: boolean}): void
  unlock(): void
  scene(name: 'map' | 'stage' | 'boss' | 'paused'): void
  play(id: string): void
  update(): void
  dispose(): void
}
~~~

- `state` keeps a stable object identity. Persist under `dream-star.p1.v1` in localStorage by default. Pass `storage: null` for memory-only runs. Missing, corrupt, denied or full storage must leave the game playable. Validate nonnegative counters, bounds and known rank names. Keep saves backward-compatible when extending fields.
- `reward` grants integer deltas once as requested by core. `buy` checks funds and cap atomically and returns false without changing a failed purchase. The 噗噗噗营地工坊 sample starts at five hearts and three puffs. One puff upgrade costs 12 coins and unlocks four. Up to two extra hearts cost eight coins each. Spending one scroll upgrades one copy ability from tier 1 to 2. An active paused player receives the immediate increase. Fresh spawns use `getLoadout()`.
- `draw` returns null and makes no change at zero capsules. Otherwise deduct one, pick by positive relative weight using `random()` in [0,1), and increment the card count. Duplicate cards accumulate. Four consecutive ordinary cards make the next draw rare-only. A rare resets `pity`. The eight manifest card IDs in order have weights 28, 13, 13, 13, 13, 9, 7 and 4. The final three are rare. The separate 怪物图鉴 lists six enemy archetypes and four bosses using sprite keys.
- `computeStageRank` is pure. Award 闪耀皇冠 for three stars, time at or below par, full hearts and at least two counters. Award S for three stars, at least one counter and either par time or full hearts. Award A for two or more stars, or par time with at least three hearts. Otherwise award B. Check in that order. `recordClear` retains best rank, minimum time and maximum stars independently. The clear card reads the just-completed `ClearResult`.
- Audio is optional. Defer WebAudio construction until `unlock()` during a user gesture. `update()` schedules music using audio time. `muted` affects all sounds and `bgm` affects only music. The shell owns scene transitions and lifecycle. Current SFX IDs are `jump`, `puff`, `coin`, `parry`, `hurt`, `attack`, `clear`, `item`, `launch` and `click`. Unsupported audio or unknown effects are silent.

## 9. Rendering and integration checks

`new AssetLoader(manifest = ASSET_MANIFEST, ImageType = globalThis.Image)` exposes `get(key)`, `load(key)`, `loadAll()` and `loadAvailable()`. A missing key or image yields null. Repeated requests share a promise. Image loading never gates boot. The shell discovers PNGs on opening or returning to the map. The manifest contains five scenic layers, eight cards, eight player poses, six enemies, six boss variants and four props. Preserve the exact keys and relative URLs. Only supply artwork you are authorized to use.

`new Renderer(canvas, assets)` exposes `title(seconds)`, `thumbnail(canvas, stage)`, `portrait(canvas, key)`, `render(world)` and `drawSprite(context2D, key, rect, options)`. Images preserve aspect ratio. The world rectangle encloses the art independently of the collision body. `anchor` is `bottom-center` for grounded actors and `center` for flying actors, projectiles and props. A negative facing mirrors locally. `scaleX` and `scaleY` squash around the anchor. Positive `hitFlash` paints the silhouette white. Backgrounds cover the viewport and pan with camera progress. Absent art uses the original Canvas drawings. W2 and W3 publish state and telegraphs, while core draws everything including the HUD.

Run both checks from the root

~~~sh
node --test tests/engine.test.mjs
node --test
~~~

Core tests use an injected room module for precise physics, puzzle, pickup and retry checks. Separate integration tests instantiate the real four stage descriptors, AI, boss encounters, renderer and systems. Keep safe initial ground, fresh factories, a three-star budget, visible attack warnings and a reachable pink counter. The courses can change shape without changing the engine fixtures.

For a browser check, start the loopback server, request `/`, `/styles/main.css` and `/src/main.js`, then select a stage. Verify controls, pause/resume, both counter paths, the trial return, full-health boss retry, clear, workshop and gallery. End the local test process when finished. The static server test uses an ephemeral loopback port and closes it on teardown.
