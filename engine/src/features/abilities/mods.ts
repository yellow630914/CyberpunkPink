// 被動、姿態、共鳴、預備與 buff 的修正：meat.mods 的每一筆 { kind, value, tags?, who?, when?, per_fight?, per_turn?, to? }。
// 規格：dev/work/M1b-skill-format.md 第三節。誰吃得到：被動的裝著就有；姿態的開著才有；共鳴的照階數；預備的整場有效；buff 的在期限內有效。
// who 是「修正落在誰身上」：self（預設）、adjacent（相鄰的隊友）、allies（我方在場的每個人）、behind（自己後面那一格的人）；
// when 看的是給修正的那個人自己（再加對手的 other_*）。
// buff 這個效果也由這裡註冊：在對象身上掛一段時間的修正，結束時做 on_end；任何來源都能用。

import type { BattleRun, BattleStatusKind, BattleToken, BattleTokenSource, BattleUnit, BattleView, Kernel, ModQuery, RollPart } from '../../core'
import { AREA_MAIN_TAG, AREA_SPLASH_TAG, BATTLE_STATUS_KINDS, STATUS_UNTILS, amount, onField, statusRuleOf, unitTag, unitsOf } from '../../core'
import { colIn, gearOf, layerOf } from './column'
import { whenBlocks } from './conditions'
import { modsProblems } from './format'
import type { AnyModKind, FeatureModKind, ModEntry, PathEntry, UnitBuff } from './types'
import { OWNER } from './types'
import { broughtPrep, broughtTargets, equippedOf, isPerson, isRec, linkedIds, setBuffs, tierIn, unitAbilities, unitBuffs } from './unitdata'
import { abilityEntry } from './outside'

/** 一批修正的來源：哪個技能（或共鳴、預備、buff）、誰是給的人、這棵樹幾階。 */
interface Source {
  key: string
  name: string
  holder: BattleUnit
  tier: number
  mods: ModEntry[]
  /** buff 的給的人（vs_source 的修正認它） */
  by?: string
  /** 只對這個人有效（預備選了人：讀人）：問修正時的對手要是他 */
  vs?: string
  /** 曲目：給的人的同步檔位在淺檔時，數字減半（無條件捨去） */
  song?: true
  /** 被反轉過的 buff（M7-DD4，AR3）：每一筆的數字取負號 */
  flipped?: true
}

function sourcesOf(view: Pick<BattleView, 'k' | 'mode'>, holder: BattleUnit): Source[] {
  const out: Source[] = []
  const d = unitAbilities(holder)
  if (d.equipped.length) {
    for (const ab of equippedOf(view, holder)) {
      // 這一層的那一欄（照戰場；淺檔的專屬構裝整欄不算）
      const m = colIn(view, holder, ab)
      if (!m?.mods) continue
      if (ab.kind === 'passive' || (ab.kind === 'stance' && holder.stance === ab.id)) out.push({ key: ab.id, name: ab.name, holder, tier: tierIn(holder, ab.path), mods: m.mods, ...(m.song ? { song: true as const } : {}) })
    }
    // 共鳴：這棵樹的階數到了 N，tier <= N 的共鳴都生效（要裝著這棵樹的招牌才算）
    for (const p of view.k.content.list<PathEntry>('path')) {
      if (!d.equipped.includes(p.signature)) continue
      const tier = d.tiers[p.id] ?? 1
      p.resonance.forEach((r, i) => {
        if (r.effect?.mods && r.tier <= tier) out.push({ key: `res:${p.id}:${i}`, name: p.tree, holder, tier, mods: r.effect.mods })
        // 只在內海生效的共鳴（media 型現實沒有效果；M3-skill-net-b）
        if (layerOf(view) === 'net' && r.net?.mods && r.tier <= tier) out.push({ key: `res:${p.id}:${i}:net`, name: p.tree, holder, tier, mods: r.net.mods })
      })
    }
  }
  for (const b of unitBuffs(holder)) out.push({ key: `buff:${b.id}`, name: b.name, holder, tier: b.tier, mods: b.mods, by: b.by, ...(b.flipped ? { flipped: true as const } : {}) })
  const targets = broughtTargets(holder)
  for (const id of broughtPrep(holder)) {
    const ab = abilityEntry(view.k, id)
    const mods = layerOf(view) === 'net' ? ab?.prep?.net?.mods : ab?.prep?.meat?.mods
    if (ab && mods) out.push({ key: `prep:${id}`, name: ab.name, holder, tier: tierIn(holder, ab.path), mods, ...(ab.prep?.target === 'person' ? { vs: targets[id] ?? '' } : {}) })
  }
  return out
}

const counterKey = (src: Source, i: number, perTurn: boolean): string => `${perTurn ? 'turn:' : ''}mod:${src.key}#${i}`

/**
 * 這一筆修正的數字（公式與 by_tier 照給的人的樹階；crit_margin 的 to 換成和核心預設的差；action_ap 的 to 換成「改成只花 to 點」的差：
 * 原價比 to 少就是 0，沒有原價（沒人問花費）也是 0）。寫了 min 的不低於它。被反轉過的 buff（M7-DD4）最後取負號。
 */
function valueOf(view: BattleView, src: Source, e: ModEntry, base?: number): number {
  const v = e.value
  let n = 0
  if (e.to !== undefined) n = e.kind === 'action_ap' ? (base === undefined ? 0 : Math.min(0, e.to - base)) : e.to - view.n.critMargin
  else if (typeof v === 'number') n = v
  else if (typeof v === 'string') n = Math.round(amount({ run: view as unknown as BattleRun, user: src.holder, n: { tier: src.tier } }, v))
  else if (isRec(v) && Array.isArray(v.by_tier)) n = Number(v.by_tier[Math.min(4, Math.max(0, src.tier - 1))] ?? 0)
  if (src.song && gearOf(src.holder) === 'shallow') n = Math.trunc(n / 2)
  // 護甲的上限（機甲版的堡壘姿態：機師護甲加機體護甲最高 8）：加上去之後超過就只加到上限
  if (e.kind === 'armor' && e.armor_cap !== undefined) n = Math.max(0, Math.min(n, e.armor_cap - src.holder.armor - (src.holder.hull?.armor ?? 0)))
  const v2 = e.min !== undefined ? Math.max(e.min, n) : n
  return src.flipped ? -v2 : v2
}

interface Applied {
  src: Source
  index: number
  entry: ModEntry
  value: number
}

/** 問 unit 的某一種數字時，現在算數的每一筆修正。base 是問 action_ap 時行動自己算的原價（to 要用）。 */
function applied(view: BattleView, unit: BattleUnit, kind: AnyModKind, tags: readonly string[], other?: BattleUnit, base?: number): Applied[] {
  const b = view.battle
  // 替身（和人重疊的東西自己開火）不在單位清單裡，吃不到技能的修正
  if (b.units[unit.id] !== unit) return []
  const out: Applied[] = []
  const holders = new Set<BattleUnit>(unitsOf(b, unit.side))
  holders.add(unit)
  for (const holder of holders) {
    for (const src of sourcesOf(view, holder)) {
      src.mods.forEach((entry, index) => {
        if (entry.kind !== kind) return
        switch (entry.who ?? 'self') {
          case 'self': if (holder !== unit) return; break
          case 'adjacent': if (holder === unit || !onField(holder) || !onField(unit) || Math.abs(holder.slot - unit.slot) !== 1) return; break
          case 'allies': if (!onField(holder)) return; break
          case 'behind': if (!onField(holder) || !onField(unit) || unit.slot !== holder.slot + 1) return; break
          case 'linked': if (holder === unit || !linkedIds(holder).includes(unit.id)) return; break
        }
        if (entry.tags && !entry.tags.every((t) => tags.includes(t))) return
        if (entry.tags_any && !entry.tags_any.some((t) => tags.includes(t))) return
        if (entry.when && whenBlocks(view, holder, entry.when, other).length) return
        if (entry.vs_source && !(other && src.by !== undefined && other.id === src.by)) return
        if (src.vs !== undefined && !(other && src.vs !== '' && isPerson(other, src.vs))) return
        if (entry.per_fight !== undefined && (unit.uses[counterKey(src, index, false)] ?? 0) >= entry.per_fight) return
        if (entry.per_turn !== undefined && (unit.uses[counterKey(src, index, true)] ?? 0) >= entry.per_turn) return
        out.push({ src, index, entry, value: valueOf(view, src, entry, base) })
      })
    }
  }
  return out
}

/** 這個功能自己認的修正（FEATURE_MOD_KINDS）：問 unit 的這個數字，現在算數的每一筆。數字在這裡才算（damage_roll 的公式會擲骰，所以只在要用的那一刻問一次）。 */
export function featureMods(view: BattleView, unit: BattleUnit, kind: FeatureModKind, tags: readonly string[] = [], other?: BattleUnit): Array<{ label: string; value: number }> {
  return applied(view, unit, kind, tags, other).map((a) => ({ label: a.src.name, value: a.value }))
}

/** featureMods 的合計（不擲骰的修正用；damage_roll 不要用它問，它每問一次擲一次）。 */
export const featureTotal = (view: BattleView, unit: BattleUnit, kind: FeatureModKind, tags: readonly string[] = [], other?: BattleUnit): number => featureMods(view, unit, kind, tags, other).reduce((sum, p) => sum + p.value, 0)

// ---- buff ----

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 一個到期的 buff：記一拍，做 on_end（做的人是給 buff 的人，還在的話；落在 buff 的主人身上）。 */
export function endBuff(run: BattleRun, holder: BattleUnit, b: UnitBuff): void {
  run.say(`${unitTag(holder)} 的${b.name}結束了。`, 'status.end', { target: holder.id, buff: b.id })
  if (b.on_end.length) {
    run.effects(b.on_end, { user: run.battle.units[b.by] ?? holder, target: { unit: holder.id }, source: b.source as never, n: { tier: b.tier } })
  }
}

/**
 * 這個人身上「到某件事發生」的 buff（next_overload、next_attack、next_hit_taken）現在結束：拿掉、記一拍、做 on_end。
 * 不數回合（turns 不看）；DD1 的疊層要「每次掉一層」改這裡
 */
function endUntil(run: BattleRun, unit: BattleUnit, until: 'next_overload' | 'next_attack' | 'next_hit_taken' | 'next_attacked'): void {
  const buffs = unitBuffs(unit)
  const ended = buffs.filter((b) => b.until === until)
  if (!ended.length) return
  setBuffs(unit, buffs.filter((b) => !ended.includes(b)))
  for (const b of ended) endBuff(run, unit, b)
  // 一份的（shared；M7-skill-mech-a K13，代理）：同一個人給的同 id 的 buff，別人身上的也一起結束
  for (const b of ended) {
    if (!b.shared) continue
    for (const other of Object.values(run.battle.units)) {
      if (other === unit) continue
      const list = unitBuffs(other)
      const same = list.filter((x) => x.shared && x.id === b.id && x.by === b.by)
      if (!same.length) continue
      setBuffs(other, list.filter((x) => !same.includes(x)))
      for (const x of same) endBuff(run, other, x)
    }
  }
}

/** 範圍的一擊的目標那一擊記下「下一擊的加成還沒收」的旗標（attacker.uses；0km-FU1）。 */
const AREA_PENDING = 'area_pending'

/**
 * 「下一擊」的加成用掉了：超頻（boost_ 開頭、有命中加值的狀態）拿掉，到下一次攻擊（until: next_attack）的 buff 結束。
 * 一般的一擊在 attack.after 就收；範圍的一擊要等被波及的人也打完（AREA_PENDING），收的時機是下一次攻擊開打前、行動做完、回合結束。
 */
function settleOneShots(run: BattleRun, attacker: BattleUnit): void {
  delete attacker.uses[AREA_PENDING]
  for (const st of [...attacker.statuses]) {
    if (st.id.startsWith('boost_') && (statusRuleOf(run.k.content, st.id)?.mods?.hit ?? 0) > 0) run.removeStatus(attacker, st.id)
  }
  // 到下一次攻擊（until: next_attack）的 buff：這一次攻擊結算完就結束（AR10，M7-DD3；和核心狀態的 next_attack 一致：命中與否都算）
  endUntil(run, attacker, 'next_attack')
}

/** 某個人的回合開始或結束：數所有 buff 的回合，到期的拿掉（到某件事發生的 buff 不在這裡：endUntil）。 */
function tickBuffs(run: BattleRun, at: 'turn_start' | 'turn_end', of: BattleUnit): void {
  for (const holder of Object.values(run.battle.units)) {
    const buffs = unitBuffs(holder)
    if (!buffs.length) continue
    const kept: UnitBuff[] = []
    const ended: UnitBuff[] = []
    for (const b of buffs) {
      if (b.of !== of.id || !b.until.endsWith(`_${at}`)) {
        kept.push(b)
        continue
      }
      // 他在自己的回合裡給自己的 own_turn_end：這個回合的結束不算（registerBuff 標的 skip），數到第一次只拿掉記號
      if (b.skip) {
        delete b.skip
        kept.push(b)
        continue
      }
      b.turns -= 1
      ;(b.turns <= 0 ? ended : kept).push(b)
    }
    if (!ended.length) continue
    setBuffs(holder, kept)
    for (const b of ended) endBuff(run, holder, b)
  }
}

/** shared 的 buff 能寫的 until（到某件事發生才結束的；endUntil 管的那幾種）。 */
const SHARED_UNTILS: readonly string[] = ['next_overload', 'next_attack', 'next_hit_taken', 'next_attacked']

function buffProblems(k: Pick<Kernel, 'battle'>) {
  return (e: Record<string, unknown>): string[] => {
    const p: string[] = []
    for (const key of Object.keys(e)) if (!['op', 'who', 'if', 'id', 'name', 'turns', 'until', 'mods', 'on_end', 'mask', 'hull', 'kind', 'shared'].includes(key)) p.push(`不認得的欄位 ${key}（可以寫：id、name、turns、until、mods、on_end、mask、hull、kind、shared）`)
    // 一份的（M7-skill-mech-a K13）：只對「到某件事發生」的 until 有意思
    if (e.shared !== undefined && e.shared !== true) p.push('shared：只能是 true（同一個人給的同 id 的 buff 是一份：一個人用掉，大家的都結束）')
    if (e.shared === true && !SHARED_UNTILS.includes(e.until as string)) p.push(`shared：要和 until ${SHARED_UNTILS.join('、')} 一起寫（到某件事發生才結束的那幾種）`)
    if (e.hull !== undefined && e.hull !== true) p.push('hull：只能是 true（機體一拿下這段 buff 就結束；沒有機體時掛不上）')
    // 種類（M7-DD4）：驅散、偷取照它挑；沒寫是 buff。給敵人的負面 buff 寫 debuff
    if (e.kind !== undefined && !(BATTLE_STATUS_KINDS as readonly unknown[]).includes(e.kind)) p.push(`kind：「${String(e.kind)}」不是狀態的種類（可以寫：${BATTLE_STATUS_KINDS.join('、')}）`)
    if (!isText(e.id)) p.push('id：一定要寫（buff 的名字，同一個 id 再掛一次是重算時間）')
    if (e.name !== undefined && !isText(e.name)) p.push('name：要是給玩家看的名字')
    if (e.turns !== undefined && !(Number.isInteger(e.turns) && (e.turns as number) >= 1)) p.push('turns：要是 1 以上的整數')
    if (e.until !== undefined && !(STATUS_UNTILS as readonly unknown[]).includes(e.until)) p.push(`until：「${String(e.until)}」不在清單裡（可以寫：${STATUS_UNTILS.join('、')}）`)
    if (e.mask !== undefined) {
      if (e.mask !== true && !(isRec(e.mask) && Object.keys(e.mask).every((key) => key === 'rounds') && (e.mask.rounds === undefined || (Number.isInteger(e.mask.rounds) && (e.mask.rounds as number) >= 1)))) p.push('mask：要是 true，或 { rounds }（到第幾回合為止，含；1 以上的整數）。面具：AI 挑目標時不挑戴著的人（入戲）')
    }
    if (e.mods === undefined && e.on_end === undefined && e.mask === undefined) p.push('mods、on_end、mask：至少要寫一個')
    if (e.mods !== undefined) p.push(...modsProblems('mods', e.mods))
    if (e.on_end !== undefined) p.push(...k.battle.effectProblems(e.on_end).map((m) => `on_end：${m}`))
    return p
  }
}

/**
 * 效果 buff 的種類（M7-DD7，GDD4-1 (b)）：寫了 kind 照寫的；沒寫時做的人（user）和對象（unit）不同一方是 debuff，同一方是 buff。
 * 「同一方」看 side（被遠端操控的人替對面做事也照他自己的 side）。
 */
export function buffKindOf(kind: unknown, user: Pick<BattleUnit, 'side'>, unit: Pick<BattleUnit, 'side'>): BattleStatusKind {
  if (typeof kind === 'string' && (BATTLE_STATUS_KINDS as readonly string[]).includes(kind)) return kind as BattleStatusKind
  return user.side !== unit.side ? 'debuff' : 'buff'
}

export function registerBuff(k: Kernel): void {
  k.battle.effect('buff', OWNER, (ctx, e) => {
    const unit = ctx.unit
    if (!unit || ctx.run.isStandIn(unit) || unit.out) return
    // 機體綁定的 buff（hull: true）：身上沒有機體就掛不上（機甲狀態下才有意義）
    if (e.hull === true && !unit.hull) return
    const until = (typeof e.until === 'string' ? e.until : 'own_turn_end') as UnitBuff['until']
    const id = String(e.id)
    const source = ctx.source
    const ab = source.kind === 'ability' ? abilityEntry(ctx.run.k, source.id) : undefined
    const turns = typeof e.turns === 'number' ? e.turns : 1
    const buff: UnitBuff = {
      id, name: typeof e.name === 'string' ? e.name : id, turns, span: turns, until,
      of: until.startsWith('source') ? ctx.user.id : unit.id, by: ctx.user.id,
      tier: ctx.n.tier ?? (ab ? tierIn(ctx.user, ab.path) : 1), source: { kind: source.kind, id: source.id, name: source.name },
      mods: structuredClone((e.mods ?? []) as ModEntry[]), on_end: structuredClone((e.on_end ?? []) as Array<Record<string, unknown>>),
      // 到「他」的下一個回合結束：給自己、又在自己的回合裡給，這個回合的結束不算（同核心狀態的規則）
      ...(until === 'own_turn_end' && ctx.run.skipsOwnTurnEnd(unit, ctx.user) ? { skip: true as const } : {}),
      ...(e.mask === true ? { mask: {} } : isRec(e.mask) ? { mask: structuredClone(e.mask) as { rounds?: number } } : {}),
      ...(e.hull === true ? { hull: true as const } : {}),
      // 種類（M7-DD4）；沒寫時做的人和對象不同一方就當 debuff（M7-DD7，GDD4-1 (b)：給敵人的負面 buff 不必每筆寫 kind）
      ...(buffKindOf(e.kind, ctx.user, unit) !== 'buff' ? { kind: buffKindOf(e.kind, ctx.user, unit) } : {}),
      ...(e.shared === true ? { shared: true as const } : {}),
    }
    setBuffs(unit, [...unitBuffs(unit).filter((b) => b.id !== id), buff])
    ctx.run.say(`${unitTag(unit)}：${buff.name}。`, 'status', { target: unit.id, buff: id, by: ctx.user.id }, ctx.user)
  }, { problems: buffProblems(k) })
}

// ---- 代幣（M7-DD4，dev/adr/0051 第二節）：buff 登記成核心代幣登錄表的一個來源 ----

/** buff 這個代幣來源的 id。 */
export const BUFF_TOKENS = 'buff'

/** 反轉時名字前加的字（AR3）。 */
const FLIP_MARK = '反'

/** buff 的種類（沒寫是 buff）。 */
const buffKind = (b: UnitBuff): BattleStatusKind => b.kind ?? 'buff'

/** 反轉之後的名字：還沒反轉過的前面加「反」；反轉過的拿掉。 */
const flippedName = (b: UnitBuff): string => (b.flipped && b.name.startsWith(FLIP_MARK) ? b.name.slice(FLIP_MARK.length) : `${FLIP_MARK}${b.name}`)

/**
 * 技能的 buff 當成代幣：list 照 ext.abilities.buffs 的順序（一層、沒有記號、不算持續傷害；有修正的才反轉得了；反轉過的帶 flipped）；
 * remove 拿掉、記「某某的X結束了。」（不做 on_end：被拿掉不是到期）；
 * take 整筆搬到 to 身上：給的人與數回合的人換成 to、時間照給的時候的回合數（span）重算、他在自己的回合裡偷的 own_turn_end 這一回合的結束不算；綁機體的 buff to 沒有機體就搬不過去；
 * flip 每一筆修正取負號（valueOf）、名字前加「反」、增益與減益互換；再反轉一次還原。
 */
export const buffTokens: BattleTokenSource = {
  list(_content, unit) {
    return unitBuffs(unit).map((b): BattleToken => ({
      source: BUFF_TOKENS, id: b.id, name: b.name, kind: buffKind(b), tags: [], stacks: 1, dot: false, by: b.by,
      ...(b.mods.length ? { flipTo: flippedName(b) } : {}),
      // 被反轉過的（M7-DD7，UT2）：畫面照它標「反」
      ...(b.flipped ? { flipped: true as const } : {}),
    }))
  },
  remove(run, unit, id, o) {
    const buffs = unitBuffs(unit)
    const b = buffs.find((x) => x.id === id)
    if (!b) return false
    setBuffs(unit, buffs.filter((x) => x !== b))
    if (!o.quiet) run.say(`${unitTag(unit)} 的${b.name}結束了。`, 'status.end', { target: unit.id, buff: id }, undefined)
    return true
  },
  take(run, from, to, id) {
    const buffs = unitBuffs(from)
    const b = buffs.find((x) => x.id === id)
    if (!b || to.out || run.isStandIn(to) || (b.hull && !to.hull)) return false
    setBuffs(from, buffs.filter((x) => x !== b))
    const { skip: _skip, ...rest } = b
    const moved: UnitBuff = { ...rest, by: to.id, of: to.id, turns: b.span ?? b.turns, ...(b.until === 'own_turn_end' && run.skipsOwnTurnEnd(to, to) ? { skip: true as const } : {}) }
    setBuffs(to, [...unitBuffs(to).filter((x) => x.id !== id), moved])
    return true
  },
  flip(_run, unit, id) {
    const b = unitBuffs(unit).find((x) => x.id === id)
    if (!b || !b.mods.length) return false
    const kind = buffKind(b)
    const next: BattleStatusKind = kind === 'buff' ? 'debuff' : kind === 'debuff' ? 'buff' : kind
    b.name = flippedName(b)
    if (b.flipped) delete b.flipped
    else b.flipped = true
    if (next === 'buff') delete b.kind
    else b.kind = next
    return true
  },
}

// ---- 掛上去 ----

export function registerMods(k: Kernel): void {
  // buff 是代幣的一個來源（M7-DD4）：驅散、偷取、反轉、條件「帶著某一類」都看得到
  k.battle.tokens(BUFF_TOKENS, OWNER, buffTokens)
  k.battle.modifier(OWNER, (q: ModQuery): RollPart[] => {
    return applied(q.view, q.unit, q.kind, q.tags, q.other, q.base).map((a) => ({ label: a.src.name, value: a.value, source: 'skill' as const })).filter((p) => p.value !== 0)
  })

  // 每場、每回合只有前幾次的修正：行動做完時記一次（和定點射的減免同一個做法）。
  // 這時候次數還沒加，照同樣的條件再問一次，拿到的就是剛才算花費時用的那幾筆
  k.battle.on('action.done', OWNER, ({ run, unit, tags, base, cost }) => {
    if (unit.uses[AREA_PENDING]) settleOneShots(run, unit)
    for (const [kind, baseValue] of [['action_ap', base.ap], ['action_ram', base.ram ?? 0], ['ram_free', cost.ram ?? 0]] as const) {
      if (!baseValue) continue
      const hits = applied(run, unit, kind, tags, undefined, baseValue)
      // 花掉的 RAM 做完退回來（定調、曝光的共鳴）：同一個行動只退一次
      if (kind === 'ram_free' && hits.some((a) => a.value !== 0) && unit.pools.ram) {
        unit.pools.ram.now = Math.min(unit.pools.ram.max, unit.pools.ram.now + baseValue)
        run.say(`${unit.name}：這個行動不花 RAM，${baseValue} 點退回來了。`, 'skill', { unit: unit.id, refund: 'ram', amount: baseValue }, unit)
      }
      for (const a of hits) {
        if (a.value === 0) continue
        if (a.entry.per_fight !== undefined) unit.uses[counterKey(a.src, a.index, false)] = (unit.uses[counterKey(a.src, a.index, false)] ?? 0) + 1
        if (a.entry.per_turn !== undefined) unit.uses[counterKey(a.src, a.index, true)] = (unit.uses[counterKey(a.src, a.index, true)] ?? 0) + 1
      }
    }
  })

  // 這個功能自己認的幾種修正（核心不問）：每一次射擊都算瞄準過的；打在他身上的重創改成一般的命中；傷害多一個公式（命中確定之後才擲）
  k.battle.on('attack.before', OWNER, ({ run, attacker, target, opts }) => {
    // 上一次範圍的一擊還沒收的下一擊加成：這一擊不是它被波及的那幾擊就收掉（先收，這一擊才不會多吃一次）
    if (attacker.uses[AREA_PENDING] && !opts.tags?.includes(AREA_SPLASH_TAG)) settleOneShots(run, attacker)
    if (run.isStandIn(attacker) || opts.aimed) return
    if (featureTotal(run, attacker, 'aim_all', opts.tags ?? [], run.isStandIn(target) ? undefined : target) > 0) opts.aimed = true
  })
  k.battle.on('attack.hit', OWNER, ({ run, attacker, target, opts, roll, out }) => {
    if (!run.isStandIn(attacker)) for (const p of featureMods(run, attacker, 'damage_roll', opts.tags ?? [], target)) opts.damage = (opts.damage ?? 0) + p.value
    if (roll.wound && featureTotal(run, target, 'no_wound', opts.tags ?? [], attacker) > 0) out.wound = false
  })

  // 超頻的「下一次攻擊」（SKILL_TREES 超頻：義肢或智慧槍「他下一次攻擊命中 +2」）：規則表的 boost_limb、boost_smartgun 只寫得出「到他下一回合結束」的 +2，
  // 所以這裡補上「用掉」：帶著 boost_ 開頭、而且有命中加值的狀態的人，打完一次攻擊（擲過命中；卡彈、被取消的不算）就把那個狀態拿掉。
  // 「一次攻擊」是一次 run.attack：連射、掃射是一次，反應裡的攻擊也算；沒有命中加值的超頻（皮下裝甲的護甲、其他種類）不受影響，照樣到回合結束
  k.battle.on('attack.after', OWNER, ({ run, attacker, target, weapon, opts, result }) => {
    if (run.isStandIn(attacker) || result.aborted) return
    // 範圍的一擊裡被波及的那幾擊（0km-W8a）：一槍只算一次，攻擊的人這一邊（次數、超頻、到下一次攻擊）目標那一擊已經記過了；被打的人那一邊每個人各算一次
    const splash = !!opts.tags?.includes(AREA_SPLASH_TAG)
    if (splash) {
      if (!run.isStandIn(target) && target.side !== attacker.side) endUntil(run, target, 'next_attacked')
      return
    }
    // 命中的修正寫了 per_fight、per_turn 的（獵眼：每場第一次瞄準過的攻擊 +1；M7-skill-keys K6）：這一擊算過了，記一次。
    // 次數還沒加，照擲命中時同樣的標籤（瞄準過的多一個 aimed）再問一次，拿到的就是剛才算進命中的那幾筆
    const tags = opts.aimed || weapon.traits.includes('aimed') ? [...(opts.tags ?? []), 'aimed'] : (opts.tags ?? [])
    for (const a of applied(run, attacker, 'hit', tags, run.isStandIn(target) ? undefined : target)) {
      if (a.value === 0) continue
      if (a.entry.per_fight !== undefined) attacker.uses[counterKey(a.src, a.index, false)] = (attacker.uses[counterKey(a.src, a.index, false)] ?? 0) + 1
      if (a.entry.per_turn !== undefined) attacker.uses[counterKey(a.src, a.index, true)] = (attacker.uses[counterKey(a.src, a.index, true)] ?? 0) + 1
    }
    // 範圍的一擊的目標那一擊（0km-FU1，AREA_MAIN_TAG）：後面還有被波及的人，下一擊的加成（超頻、到下一次攻擊的 buff）先不收，撐到被波及的人也算完
    // （核心沒有「整個範圍打完」的掛點：記一個待收的旗標，這個人下一次不是被波及的攻擊開打前、做完行動或回合結束時收）
    if (opts.tags?.includes(AREA_MAIN_TAG)) attacker.uses[AREA_PENDING] = 1
    else settleOneShots(run, attacker)
    // 到下一次被攻擊（until: next_attacked；M7-skill-mech-a K3）：被敵人打的那一個（替身不算）
    if (!run.isStandIn(target) && target.side !== attacker.side) endUntil(run, target, 'next_attacked')
  })
  // 改打掛著的東西（擋槍）也是一次攻擊：核心發 attack.redirected、不發 attack.after
  k.battle.on('attack.redirected', OWNER, ({ run, attacker, target, result }) => {
    if (run.isStandIn(attacker) || result.aborted) return
    endUntil(run, attacker, 'next_attack')
    if (!run.isStandIn(target) && target.side !== attacker.side) endUntil(run, target, 'next_attacked')
  })
  // 造成的傷害加減（M7-skill-mech-a K21，媚態：你造成的快感傷害 +1d6）：每一筆傷害受傷之前問一次（公式可以擲骰）；標籤是 [傷害類型, ...那一下的標籤]
  k.battle.on('damage.before', OWNER, ({ run, target, by, type, tags, out }) => {
    if (!by || run.isStandIn(by) || by.out) return
    for (const p of featureMods(run, by, 'dealt_bonus', [type, ...(tags ?? [])], target)) out.add += p.value
  })
  // 到下一次受傷（until: next_hit_taken）的 buff：一筆傷害實際扣到他的生命或感載就結束（被機體吃下的不算；M7-DD3，dev/adr/0043 第二節）
  k.battle.on('damage.taken', OWNER, ({ run, target, track }) => {
    if (track === 'hp' || track === 'load') endUntil(run, target, 'next_hit_taken')
  })

  k.battle.on('turn.start', OWNER, ({ run, unit }) => tickBuffs(run, 'turn_start', unit))
  k.battle.on('turn.end', OWNER, ({ run, unit }) => {
    if (unit.uses[AREA_PENDING]) settleOneShots(run, unit)
    tickBuffs(run, 'turn_end', unit)
  })

  // 給的人退出（倒下、制伏、逃走……）：他再也沒有回合，「到他的回合開始／結束」的 buff 沒有人會數，現在結束（W012：和核心的狀態、守著一樣）。
  // 他自己身上的 buff 不在這裡處理：沒有人會再用到，救回來時清（revive）
  k.battle.on('out', OWNER, ({ run, unit }) => {
    for (const holder of Object.values(run.battle.units)) {
      if (holder === unit) continue
      const buffs = unitBuffs(holder)
      const ended = buffs.filter((b) => b.of === unit.id && b.until.startsWith('source_'))
      if (!ended.length) continue
      setBuffs(holder, buffs.filter((b) => !ended.includes(b)))
      for (const b of ended) endBuff(run, holder, b)
    }
  })

  // 救回來：狀態清空，buff 也是（W013；dev/adr/0015 revive「狀態清空」）。不做 on_end：被清掉的不是「到期」
  k.battle.on('revive', OWNER, ({ unit }) => {
    if (unitBuffs(unit).length) setBuffs(unit, [])
  })

  // 到下次過載（until: next_overload）：過載的那一刻結束；沒有過載就留到戰鬥結束（不變式第 69 條）
  // 一般的過載發 overload；餘韻疊滿再過載（昏過去）不論有沒有人擋下都先發 out.before { how: 'burnout' }，擋下的那一次沒有 overload（dev/adr/0015 補記 M1b-review-core）
  const endOnOverload = (run: BattleRun, unit: BattleUnit): void => endUntil(run, unit, 'next_overload')
  k.battle.on('overload', OWNER, ({ run, unit }) => endOnOverload(run, unit))
  k.battle.on('out.before', OWNER, ({ run, unit, how }) => {
    if (how === 'burnout') endOnOverload(run, unit)
  })
}
