// L6 功能 netcombat：構裝帶的事件與條件（0km-W2；dev/work/0km-plan.md 的 G1、G2、G5、G7、G9；dev/adr/0126）。
// 構裝的一塊（基本、進階 advanced、終極 ultimate 收一樣的鍵；格式與說明在 features/deck/model.ts 的 ModEntry，這裡只認用到的欄位）：
//   事件   do（命中時；wielded 的武器）、on_attack（每次攻擊之後，命中與否）、on_turn_start、on_overload（once 每場一次）、start_status（開打時）、on_activate（構裝體，body.ts 呼叫）
//   條件   vs（對方有其中一個單位標籤）、subnet（戰場在這個子網）、min_gear 與 gear_mods（檔位）、效果上的 when_tags（這一擊帶的標籤）
//   屬性   unit_tags（單位多帶的標籤）、area、jam_immune、vs_overlay：這些蓋在武器與單位上（refreshConstructs），檔位、破損、換武器時重算
// 「用得上」：沒破損、檔位夠（min_gear）、武器構裝要拿在手上；構裝體（class: body）不在這裡（它的事件在 body.ts）。干擾（jam_*）不影響被動的事件與標籤，只擋行動。
// 進階在深檔以上才算、終極在全檔才算（沒有檔位的單位只算基本的一塊）。
// 子網：開打時戰場記 field['subnet:<faction>']（faction 讀 origin.ext.subnet，沒有就是 origin.faction，也就是這一場的對手勢力）。
// 貞潔鎖（unit_tags: ['no_sink:pleasure']）：快感不加沉溺（sink.before 擋下）。
// 效果上多帶的鍵（vs、subnet、when_tags）不是核心效果的欄位：執行與格式檢查前先拿掉（features/deck/model.ts 的 effectListProblems 做同一件事）。

import type { BattleEffectInput, BattleEffectLast, BattleEffectSource, BattleRun, BattleState, BattleUnit, BattleWeapon, Kernel, SyncGear, WeaponClassEntry } from '../../core'
import { AREA_SPLASH_TAG, isRecord, isSyncGear, noteAttack, statusRuleOf, wielded } from '../../core'
import type { ConstructInfo, ModTier } from './model'
import { OWNER, brokenOf, constructEntry, constructsOf, ensureNet, gearIdx, gearOf, isText } from './model'

type Eff = Record<string, unknown>

/** 快感不加沉溺的單位標籤（貞潔鎖的 unit_tags）。 */
export const NO_SINK_PLEASURE = 'no_sink:pleasure'
/** 不能被釘住的單位標籤（貞潔鎖 IV 的 unit_tags；pinBlocks 讀）。 */
export const NO_PIN = 'no_pin'

export const GEAR_NAME: Record<SyncGear, string> = { shallow: '淺', standard: '標準', deep: '深', full: '全' }

// ---- 條件 ----

const textList = (v: unknown): string[] | undefined => (Array.isArray(v) && v.length > 0 && v.every(isText) ? (v as string[]) : undefined)

/** 子網的牌子：戰場有 subnet:<id> 就算在這個子網裡（沒寫 subnet 的一塊永遠算）。 */
export function subnetOk(battle: Pick<BattleState, 'field'>, subnet: string | string[] | undefined): boolean {
  if (subnet === undefined) return true
  const ids = typeof subnet === 'string' ? [subnet] : subnet
  return ids.some((id) => battle.field[`subnet:${id}`] === true)
}

/** vs：對方有其中一個單位標籤才算（沒寫 vs 永遠算；寫了而沒有對手算不上）。 */
export function vsOk(vs: readonly string[] | undefined, other: Pick<BattleUnit, 'tags'> | undefined): boolean {
  if (!vs || vs.length === 0) return true
  return !!other && vs.some((t) => other.tags.includes(t))
}

/** 檔位夠不夠：min_gear 沒寫永遠夠；單位沒有檔位當標準檔。 */
export function gearOk(u: BattleUnit, min: string | undefined): boolean {
  if (min === undefined || !isSyncGear(min)) return true
  return gearIdx(gearOf(u) ?? 'standard') >= gearIdx(min)
}

/** 檔位不夠時說給玩家看的一句話（min_gear 的名字、現在的檔位）。 */
export const gearShort = (u: BattleUnit, min: string): string => `要${isSyncGear(min) ? GEAR_NAME[min] : min}檔以上才能用（現在是${GEAR_NAME[gearOf(u) ?? 'standard']}檔）`

// ---- 一塊一塊 ----

export type TierName = 'basic' | 'advanced' | 'ultimate'
export interface Block {
  tier: TierName
  b: ModTier
}

/** 這個檔位生效的幾塊：基本的一塊，深檔以上加進階，全檔再加終極。 */
export function blocksAt(e: ConstructInfo, gear: SyncGear | undefined): Block[] {
  const out: Block[] = [{ tier: 'basic', b: e }]
  if ((gear === 'deep' || gear === 'full') && e.advanced) out.push({ tier: 'advanced', b: e.advanced })
  if (gear === 'full' && e.ultimate) out.push({ tier: 'ultimate', b: e.ultimate })
  return out
}

/** 單位身上現在「用得上」的構裝（見檔頭），每一件附上現在生效的幾塊（子網條件已經看過）。 */
export interface Active {
  e: ConstructInfo
  blocks: Block[]
}

export function activeOf(k: Pick<Kernel, 'content'>, battle: Pick<BattleState, 'field'>, u: BattleUnit): Active[] {
  const gear = gearOf(u)
  const broken = brokenOf(u)
  const out: Active[] = []
  for (const c of constructsOf(k, u)) {
    if (c.class === 'body' || broken.includes(c.id)) continue
    const e = constructEntry(k, c.id)
    if (!e || !gearOk(u, e.min_gear)) continue
    if (c.class === 'weapon' && wielded(u)?.id !== c.id) continue
    out.push({ e, blocks: blocksAt(e, gear).filter((x) => subnetOk(battle, x.b.subnet)) })
  }
  return out
}

/** 效果的來源（紀錄與效果的 source 用）：武器構裝是 weapon，其餘照工具那樣是 hack。 */
export const sourceOf = (e: Pick<ConstructInfo, 'id' | 'name' | 'class'>): BattleEffectSource => ({ kind: e.class === 'weapon' ? 'weapon' : 'hack', id: e.id, name: e.name })

// ---- 效果 ----

/** 把一筆效果多帶的條件（vs、subnet、when_tags）拿出來；vs 只有是字串陣列時才算條件（combat 的 check 效果自己有 vs）。 */
function splitMeta(raw: Eff): { e: Eff; vs?: string[]; subnet?: string[]; whenTags?: string[] } {
  const e = { ...raw }
  const out: { e: Eff; vs?: string[]; subnet?: string[]; whenTags?: string[] } = { e }
  if (Array.isArray(e.vs)) {
    out.vs = textList(e.vs) ?? []
    delete e.vs
  }
  if (typeof e.subnet === 'string' || Array.isArray(e.subnet)) {
    out.subnet = typeof e.subnet === 'string' ? [e.subnet] : (textList(e.subnet) ?? [])
    delete e.subnet
  }
  if (e.when_tags !== undefined) {
    out.whenTags = textList(e.when_tags) ?? []
    delete e.when_tags
  }
  return out
}

/**
 * 做一串構裝寫的效果：條件（vs 看 ctx.vs 那個人、subnet 看戰場、when_tags 看 ctx.tags）不合的那一筆略過，其餘照順序交給核心。
 * 回傳最後的 last（input.last 有給就是它）。
 */
export function runBlock(run: BattleRun, list: readonly Eff[], input: BattleEffectInput, ctx: { vs?: BattleUnit; tags?: readonly string[] } = {}): BattleEffectLast {
  const keep: Eff[] = []
  for (const raw of list) {
    const m = splitMeta(raw)
    if (m.vs !== undefined && !vsOk(m.vs, ctx.vs)) continue
    if (m.subnet !== undefined && !subnetOk(run.battle, m.subnet)) continue
    if (m.whenTags !== undefined && !(ctx.tags ?? []).some((t) => m.whenTags!.includes(t))) continue
    keep.push(m.e)
  }
  const last = input.last ?? {}
  return keep.length ? run.effects(keep, { ...input, last }) : last
}

/** 一塊的 on_overload 寫法整理成 { list, once }。 */
function overloadOf(b: ModTier): { list: Eff[]; once: boolean } | undefined {
  const v = b.on_overload
  if (Array.isArray(v)) return { list: v, once: false }
  if (isRecord(v) && Array.isArray(v.do)) return { list: v.do as Eff[], once: v.once === true }
  return undefined
}

// ---- 武器與單位上的屬性 ----

/** 武器的特性裡 <key>:<數字> 那一條的數字（沒有是 undefined）。 */
export function traitNum(traits: readonly string[], key: string): number | undefined {
  const t = traits.find((x) => x.startsWith(`${key}:`))
  const n = t === undefined ? NaN : Number(t.slice(key.length + 1))
  return Number.isFinite(n) ? n : undefined
}

const stamped = (t: string): boolean => t === 'jam_immune' || t.startsWith('wall_mult:') || t.startsWith('node_mult:') || t.startsWith('min_gear:')

/** 武器構裝的 area、jam_immune、vs_overlay、min_gear（特性 min_gear:<檔>，攻擊與打牆的 blocks 讀）蓋到單位的那一把武器上（只動資料有寫這幾個鍵的構裝；別的來源給的 area 不碰）。 */
function refreshWeapons(k: Pick<Kernel, 'content'>, battle: Pick<BattleState, 'field'>, u: BattleUnit): void {
  const gear = gearOf(u)
  for (const c of constructsOf(k, u)) {
    if (c.class !== 'weapon') continue
    const e = constructEntry(k, c.id)
    if (!e) continue
    const all: ModTier[] = [e, ...(e.advanced ? [e.advanced] : []), ...(e.ultimate ? [e.ultimate] : [])]
    if (e.min_gear === undefined && !all.some((b) => b.area !== undefined || b.jam_immune !== undefined || b.vs_overlay !== undefined)) continue
    const w: BattleWeapon | undefined = u.weapons.find((x) => x.id === c.id)
    if (!w) continue
    const on = blocksAt(e, gear).filter((x) => subnetOk(battle, x.b.subnet)).map((x) => x.b)
    if (all.some((b) => b.area !== undefined)) {
      const base = e.archetype && k.content.has('weapon_class', e.archetype) ? (k.content.get<WeaponClassEntry>('weapon_class', e.archetype)?.area?.cells ?? 0) : 0
      const cells = Math.max(base, ...on.map((b) => b.area?.cells ?? 0))
      if (cells === 2 || cells === 3) w.area = { cells }
      else delete w.area
    }
    const add: string[] = e.min_gear ? [`min_gear:${e.min_gear}`] : []
    if (on.some((b) => b.jam_immune === true)) add.push('jam_immune')
    for (const kind of ['wall', 'node'] as const) {
      const m = on.filter((b) => b.vs_overlay && (b.vs_overlay.kinds ?? ['wall', 'node']).includes(kind)).map((b) => b.vs_overlay!.cover_mult)
      if (m.length) add.push(`${kind}_mult:${Math.max(...m)}`)
    }
    w.traits = [...w.traits.filter((t) => !stamped(t)), ...add]
  }
}

/** 單位身上由構裝加的標籤（ext.net.ctags）。 */
const ctagsOf = (u: BattleUnit): string[] => (isRecord(u.ext.net) && Array.isArray(u.ext.net.ctags) ? u.ext.net.ctags.filter(isText) : [])

/**
 * 重算構裝蓋在單位身上的東西：unit_tags（先拿掉上次加的、再加現在用得上的）與武器的 area、jam_immune、vs_overlay。
 * 開打、自己的回合開始、換檔、破損與修好時呼叫。
 */
export function refreshConstructs(k: Pick<Kernel, 'content'>, battle: Pick<BattleState, 'field'>, u: BattleUnit): void {
  const prev = ctagsOf(u)
  if (prev.length) u.tags = u.tags.filter((t) => !prev.includes(t))
  const want = new Set<string>()
  for (const a of activeOf(k, battle, u)) for (const x of a.blocks) for (const t of x.b.unit_tags ?? []) want.add(t)
  const added = [...want].filter((t) => !u.tags.includes(t))
  if (added.length) u.tags = [...u.tags, ...added]
  if (added.length || prev.length) {
    const net = ensureNet(u)
    if (added.length) net.ctags = added
    else delete net.ctags
  }
  refreshWeapons(k, battle, u)
}

/** 干擾的武器這一把命中時停用幾個回合、幾類（jam_turns、jam_count；現在生效的幾塊裡取最大，沒寫是一回合與一類）。 */
export function jamParams(k: Pick<Kernel, 'content'>, battle: Pick<BattleState, 'field'>, u: BattleUnit, weaponId: string): { turns?: number; count: number } {
  const e = constructEntry(k, weaponId)
  if (!e) return { count: 1 }
  const on = blocksAt(e, gearOf(u)).filter((x) => subnetOk(battle, x.b.subnet)).map((x) => x.b)
  const turns = Math.max(0, ...on.map((b) => b.jam_turns ?? 0))
  const count = Math.max(1, ...on.map((b) => b.jam_count ?? 1))
  return { ...(turns > 0 ? { turns } : {}), count }
}

// ---- 追蹤度的上升減半（trace_half；0km-FU3） ----

/** 這一場的區（origin.ext.net.region：netrun 開戰時寫，一般子網 subnet、沉船帶 wreck、深海 deep……）；沒有是 undefined。 */
export function regionOf(battle: Pick<BattleState, 'origin'>): string | undefined {
  const net = battle.origin.ext?.net
  return isRecord(net) && isText(net.region) ? net.region : undefined
}

/**
 * 我方有人身上用得上的構裝，現在生效的一塊寫了 trace_half、而且裡面有這一場的區：追蹤度的上升減半（最後一班；addTrace 讀）。
 * 倒下或退出的人不算；好幾件也只減半一次（addTrace 自己處理）。
 */
export function traceHalfByConstruct(k: Pick<Kernel, 'content'>, battle: Pick<BattleState, 'units' | 'field' | 'origin'>): boolean {
  const region = regionOf(battle)
  if (region === undefined) return false
  for (const u of Object.values(battle.units)) {
    if (u.side !== 'ally' || u.out || u.slot < 1) continue
    for (const a of activeOf(k, battle, u)) if (a.blocks.some((x) => x.b.trace_half?.includes(region))) return true
  }
  return false
}

// ---- 構裝體（body.ts 呼叫） ----

/** 構裝體啟動時做的事（on_activate；基本的一塊加現在檔位的進階與終極）。 */
export function runActivate(run: BattleRun, u: BattleUnit, e: ConstructInfo): void {
  for (const x of blocksAt(e, gearOf(u)).filter((y) => subnetOk(run.battle, y.b.subnet))) {
    if (x.b.on_activate?.length) runBlock(run, x.b.on_activate, { user: u, target: { unit: u.id }, source: sourceOf(e) })
  }
}

/** 構裝體的武器 area（構裝體本身寫的 area 與它的武器寫的 area，取大的）。 */
export function bodyArea(e: ConstructInfo, u: BattleUnit, raw: Eff | undefined): { cells: 2 | 3 } | undefined {
  const cells = Math.max(0, isRecord(raw?.area) ? Number((raw!.area as Eff).cells) || 0 : 0, ...blocksAt(e, gearOf(u)).map((x) => x.b.area?.cells ?? 0))
  return cells === 2 || cells === 3 ? { cells } : undefined
}

// ---- 掛點 ----

/** 這一擊用的是哪一件構裝的武器，以及它的效果從哪來：武器構裝，或啟動中的構裝體的武器。 */
interface AttackSource {
  e: ConstructInfo
  hit: Array<{ vs?: string[]; list: Eff[] }>
  attack: Array<{ vs?: string[]; list: Eff[] }>
}

function attackSource(run: BattleRun, attacker: BattleUnit, weapon: BattleWeapon): AttackSource | undefined {
  const gear = gearOf(attacker)
  const mine = activeOf(run.k, run.battle, attacker).find((a) => a.e.class === 'weapon' && a.e.id === weapon.id)
  if (mine) {
    return {
      e: mine.e,
      hit: mine.blocks.map((x) => ({ ...(x.b.vs ? { vs: x.b.vs } : {}), list: x.b.do ?? [] })),
      attack: mine.blocks.map((x) => ({ ...(x.b.vs ? { vs: x.b.vs } : {}), list: x.b.on_attack ?? [] })),
    }
  }
  // 構裝體的武器：機體的 ext.body 是構裝體的 id；武器的 id 是引用的那件武器構裝，或 <構裝體 id>:weapon
  const hull = attacker.hull
  const bodyId = hull && hull.owner === OWNER && typeof hull.ext?.body === 'string' ? hull.ext.body : undefined
  const be = bodyId ? constructEntry(run.k, bodyId) : undefined
  if (!be) return undefined
  const ref = typeof be.weapon === 'string' ? constructEntry(run.k, be.weapon) : undefined
  const inline = isRecord(be.weapon) ? be.weapon : undefined
  if (weapon.id !== (ref ? ref.id : `${be.id}:weapon`)) return undefined
  const own = blocksAt(be, gear).filter((x) => subnetOk(run.battle, x.b.subnet))
  const hit: AttackSource['hit'] = ref
    ? blocksAt(ref, gear).filter((x) => subnetOk(run.battle, x.b.subnet)).map((x) => ({ ...(x.b.vs ? { vs: x.b.vs } : {}), list: x.b.do ?? [] }))
    : [{ list: Array.isArray(inline?.do) ? (inline!.do as Eff[]) : [] }]
  return { e: be, hit, attack: own.map((x) => ({ ...(x.b.vs ? { vs: x.b.vs } : {}), list: x.b.on_attack ?? [] })) }
}

export function installConstructs(k: Kernel): void {
  // 開打：記子網的牌子，重算構裝蓋在單位身上的東西，掛上 start_status
  k.battle.on('battle.start', OWNER, ({ run }) => {
    if (run.mode.layer !== 'net') return
    const o = run.battle.origin
    const subnet = isText(o.ext?.subnet) ? o.ext!.subnet : o.faction
    if (isText(subnet)) run.battle.field[`subnet:${subnet}`] = true
    for (const u of Object.values(run.battle.units)) {
      refreshConstructs(run.k, run.battle, u)
      if (u.out) continue
      for (const a of activeOf(run.k, run.battle, u)) {
        for (const x of a.blocks) {
          for (const st of x.b.start_status ?? []) {
            const id = typeof st === 'string' ? st : st.status
            if (!statusRuleOf(run.k.content, id)) continue
            const turns = typeof st === 'string' ? undefined : st.turns
            run.applyStatus(u, id, { quiet: true, by: u, ...(turns !== undefined ? { turns } : {}) })
          }
        }
      }
    }
  })

  // 自己的回合開始：重算（換了武器、換了檔），然後做 on_turn_start（失去的回合不做）
  k.battle.on('turn.start', OWNER, ({ run, unit, lost }) => {
    if (run.mode.layer !== 'net') return
    refreshConstructs(run.k, run.battle, unit)
    if (lost || unit.out) return
    for (const a of activeOf(run.k, run.battle, unit)) {
      for (const x of a.blocks) {
        if (x.b.on_turn_start?.length) runBlock(run, x.b.on_turn_start, { user: unit, target: { unit: unit.id }, source: sourceOf(a.e) })
      }
    }
  })

  // 過載之後（閃斷已經把 RAM 歸零）：on_overload；once 的每場一次。amount: 'spent' 是閃斷之前的 RAM
  k.battle.on('overload', OWNER, ({ run, unit, by, flash }) => {
    if (run.mode.layer !== 'net') return
    for (const a of activeOf(run.k, run.battle, unit)) {
      for (const x of a.blocks) {
        const ov = overloadOf(x.b)
        if (!ov || !ov.list.length || !vsOk(x.b.vs, by)) continue
        if (ov.once) {
          const key = `construct:${a.e.id}:${x.tier}:overload`
          if ((unit.uses[key] ?? 0) > 0) continue
          unit.uses[key] = 1
        }
        runBlock(run, ov.list, { user: unit, target: { unit: unit.id }, source: sourceOf(a.e), n: { spent: flash?.before ?? 0 } }, by ? { vs: by } : {})
      }
    }
  })

  // 打和人重疊的東西：vs_overlay 的 node（防火牆節點：打在目標那一格遮蔽上的倍率；打牆的 wall 在 actions.ts）
  k.battle.on('attack.before', OWNER, ({ run, weapon, opts }) => {
    if (run.mode.layer !== 'net') return
    const m = traitNum(weapon.traits, 'node_mult')
    if (m !== undefined) opts.coverMultX = (opts.coverMultX ?? 1) * m
  })

  // 攻擊之後：do（命中時，每個被打中的人各做一次）與 on_attack（命中與否；範圍的一擊只做一次，被波及的不算）
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, opts, result }) => {
    if (run.mode.layer !== 'net' || result.aborted) return
    const src = attackSource(run, attacker, weapon)
    if (!src) return
    const source = sourceOf(src.e)
    if (result.hit && (!target.out || result.downed)) {
      for (const h of src.hit) {
        if (!h.list.length || !vsOk(h.vs, target)) continue
        const last: BattleEffectLast = {}
        noteAttack(last, result)
        runBlock(run, h.list, { user: attacker, target: { unit: target.id }, source, last }, { vs: target, tags: opts.tags ?? [] })
      }
    }
    if ((opts.tags ?? []).includes(AREA_SPLASH_TAG)) return
    for (const a of src.attack) {
      if (!a.list.length || !vsOk(a.vs, target)) continue
      const last: BattleEffectLast = {}
      noteAttack(last, result)
      runBlock(run, a.list, { user: attacker, target: { unit: target.id }, source, last }, { vs: target, tags: opts.tags ?? [] })
    }
  })

  // 貞潔鎖：快感不加沉溺
  k.battle.on('sink.before', OWNER, ({ unit, type, out }) => {
    if (type === 'pleasure' && unit.tags.includes(NO_SINK_PLEASURE)) out.block = true
  })
}

/** 資料檢查的警告（不擋載入）：構裝的 start_status 寫了查不到的戰鬥狀態（開打時不會掛，也不會丟錯）。 */
export function constructWarnings(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('construct')) return []
  const out: string[] = []
  for (const e of k.content.list<ConstructInfo>('construct')) {
    for (const [at, b] of [['', e], ['advanced.', e.advanced], ['ultimate.', e.ultimate]] as const) {
      for (const st of b?.start_status ?? []) {
        const id = typeof st === 'string' ? st : st.status
        if (isText(id) && !statusRuleOf(k.content, id)) out.push(`構裝 ${e.id} 的 ${at}start_status 寫了 ${id}，但 battle_status 裡沒有它：開打時不會掛上。`)
      }
    }
  }
  return out
}
