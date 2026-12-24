// L6 功能：人情（FIXER 第 8 節；EVENTS 2.4 節的 owed、owed_to_pc；TRADE 4.4 節；dev/adr/0015 E2；dev/work/M2-favors.md）。
//
// 第二種貨幣：欠你的與你欠的分開記，有對象（人或勢力）與大小（小、中、大），只記在主角名下，放在 state.ext.favors。
// 這個功能只管「記帳」：加、用掉、被討、作價。拿人情去做什麼（請人、買情報、殺價）是用的那個功能的事，它們呼叫 spend()／
// 把 favor.spend 併進自己的報告；戰鬥裡的人情池（favor_small／favor_mid／favor_big）由 abilities 讀下面的衍生數值建池、結束時寫回。
//
// 接上核心的地方：
//   變更  favor.add、favor.spend
//   效果  owed_to_pc（別人欠主角）、owed（主角欠別人）：{ kind, who, size, note? }。AI 給的只收小與中，大的整筆拿掉並提醒；一件事最多一個
//         favor_spend：{ dir?, size, who? } 用掉一筆人情（內建的結算用，不給 AI；輿論戰裡掮客的招「花人情」在結算時走它；沒有這一筆就整筆拿掉）
//   條件  has_favor：{ who?, size?, dir }（dir 是 owed_to_pc 或 owed_by_pc；size 要剛好是那一種大小）
//   衍生  favor_small、favor_mid、favor_big：主角名下「欠你的」各有幾個（不是主角、或沒有主角時是 0）
//   掛點  save.loaded、rewind.keep：舊存檔裡沒有名字的人情，從留著的紀錄補回名字
//   內容  favor_rule（id: default）：作價、拒絕被討的信譽、答應還人情的時間，蓋掉內建的預設
// 報告：favor.use（spend）、favor.called（call）。

import type { Change, Condition, Effect, EffectCtx, Feature, GameState, Kernel } from '../../core'
import { isSafeInt } from '../../core'
import type { Favor, FavorDir, FavorSize } from './model'
import { DIRS, EXT, FAVOR_RULE_KIND, OWNER, SIZES, SIZE_NAME, favorCount, favorRuleProblems, favorWho, favorsOf, isDir, isSize, nameOf, repairFavorNames, whoProblem, isCastRef } from './model'

export { DEFAULT_FAVOR_RULES, call, callBlock, callMinutes, favorCount, favorPrice, favorRules, favorWho, favorsOf, spend, spendBlock, SIZES, SIZE_NAME, DIRS } from './model'
export type { Favor, FavorDir, FavorRules, FavorSize, FavorsState, SpendQuery } from './model'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const NOTE_MAX = 80

interface FavorEffect extends Effect { who: string; size: FavorSize; note?: string }
interface AddChange extends Change { dir: FavorDir; who: string; size: FavorSize; note?: string; at?: { day: number; hour: number; minute: number }; /** 寫日誌用的名字（0g5：勢力與內容裡的人不是狀態裡的角色，change 的 describe 只拿得到狀態，查不到名字就露出代號）；who 是狀態裡的角色時不寫 */ name?: string }
interface SpendChange extends Change { dir?: FavorDir; id?: string; who?: string; size?: FavorSize; /** 寫日誌用的名字：用掉的那一筆是誰的（用掉之後帳上查不到） */ name?: string }
interface SpendEffect extends Effect { dir?: FavorDir; size: FavorSize; who?: string }

/** favor.spend 要用掉的那一筆：指定了 id 就是那一筆；否則是這個大小（加上對象）最早記下的一筆。 */
function target(state: GameState, c: SpendChange): { dir: FavorDir; favor?: Favor } {
  const dir = c.dir ?? 'owed_to_pc'
  const list = favorsOf(state)[dir]
  if (c.id !== undefined) return { dir, favor: list.find((f) => f.id === c.id) }
  return { dir, favor: list.find((f) => f.size === c.size && (c.who === undefined || f.who === c.who)) }
}

function effectDef(kind: 'owed_to_pc' | 'owed', dir: FavorDir) {
  const group = `favor:${kind}`
  const describe = (e: FavorEffect, ctx: EffectCtx) => {
    const who = nameOf(ctx, ctx.state, e.who)
    return kind === 'owed_to_pc' ? `人情：${who}欠你一個${SIZE_NAME[e.size]}人情` : `人情：你欠${who}一個${SIZE_NAME[e.size]}人情`
  }
  return {
    kind, owner: OWNER,
    guide: { name: kind === 'owed_to_pc' ? '別人欠你人情' : '你欠別人人情', fields: { who: '人的 id（必填）', size: 'small（小）或 mid（中）（必填）', note: `一句話的說明（選填，${NOTE_MAX} 字以內）` } },
    validate(raw: Record<string, unknown>, ctx: EffectCtx): string[] {
      const p: string[] = []
      // 只驗格式時存檔裡的角色查不到：人只要是 id（M7-engine-H BO10）
      const w = ctx.formatOnly && typeof raw.who === 'string' && raw.who.trim() ? null : whoProblem(ctx.content, ctx.state, raw.who)
      if (w) p.push(w)
      if (!isSize(raw.size)) p.push(`size 只能是 ${SIZES.join('、')}`)
      if (raw.note !== undefined && !(isText(raw.note) && raw.note.length <= NOTE_MAX)) p.push(`note 要是一句話（${NOTE_MAX} 字以內）`)
      return p
    },
    // EVENTS 2.4 節：一件事最多一個小或中人情（只有 AI 給的才算；大的由 clamp 整筆拿掉）
    budget(e: FavorEffect, ctx: { level: string }) {
      if (ctx.level !== 'cap' || e.size === 'big') return null
      return { group, amount: 1, min: -Infinity, max: 1, resize: () => e, notice: () => '一件事最多只收一個人情，多的沒有算。' }
    },
    clamp(e: FavorEffect, ctx: { level: string }) {
      if (ctx.level === 'cap' && e.size === 'big') {
        return { effect: null, note: { from: 'big', to: null, limit: 'mid', notice: '人情只收小與中的，大人情不能這樣就記下，所以沒有算。' } }
      }
      return { effect: e }
    },
    toChanges: (e: FavorEffect, ctx: EffectCtx): Change[] => {
      const name = ctx.state?.actors[e.who] ? undefined : nameOf(ctx, ctx.state, e.who)
      return [{ op: 'favor.add', dir, who: e.who, size: e.size, ...(e.note !== undefined ? { note: e.note } : {}), ...(name !== undefined && name !== e.who ? { name } : {}) }]
    },
    describe,
  }
}

export const favorsFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    // 注入配方的資料種類：這一次涉及的人、話裡提到名字的人（或勢力）和主角之間還沒還的人情；是別人的人情時寫明對話的人不知情
    k.prompts.data.define({
      id: 'favors', owner: OWNER, name: '人情',
      rows: (state, q) => {
        const f = favorsOf(state)
        const talk = q.who.find((id) => id !== state.pc)
        return DIRS.flatMap((dir) => f[dir].flatMap((x) => {
          const name = favorWho(k, state, x)
          if (!q.who.includes(x.who) && !(q.said ?? '').includes(name)) return []
          const size = SIZE_NAME[x.size]
          const unaware = talk !== undefined && talk !== x.who ? `；${nameOf(k, state, talk)}不知情` : ''
          return [`${dir === 'owed_to_pc' ? `${name}欠你一個${size}人情` : `你欠${name}一個${size}人情`}（第 ${x.at.day} 天${x.note ? `：${x.note}` : ''}${unaware}）`]
        }))
      },
    })
    /** 對象的名字；查不到（已經離場的臨時人物）寫對方，不露 id。 */
    const personName = (state: GameState, who: string): string => {
      const name = nameOf(k, state, who)
      return name === who ? '對方' : name
    }
    // 舊存檔：臨時人物的人情沒有記名字，讀檔時從紀錄補回來；回到補名字之前存的快照時也補
    k.hooks.on('save.loaded', OWNER, ({ state }) => repairFavorNames(k, state))
    k.hooks.on('rewind.keep', OWNER, ({ current, restored }) => repairFavorNames(k, restored, [current]))
    k.content.defineKind({ kind: FAVOR_RULE_KIND, owner: OWNER, overridable: true, validate: favorRuleProblems })

    k.changes.register<AddChange>({
      op: 'favor.add', owner: OWNER,
      validate(state, c) {
        const p: string[] = []
        if (!state.pc) p.push('還沒有主角，人情沒有地方記（人情只記在主角名下）')
        if (!isDir(c.dir)) p.push(`dir 只能是 ${DIRS.join('、')}`)
        if (!isText(c.who)) p.push('who 要是人或勢力的 id')
        else if (isCastRef(c.who)) p.push(`who：登場角色的代號 ${c.who} 還沒有換成真的人`)
        if (!isSize(c.size)) p.push(`size 只能是 ${SIZES.join('、')}`)
        if (c.note !== undefined && !(isText(c.note) && c.note.length <= NOTE_MAX)) p.push(`note 要是一句話（${NOTE_MAX} 字以內）`)
        if (c.at !== undefined && !(c.at && isSafeInt(c.at.day) && isSafeInt(c.at.hour) && isSafeInt(c.at.minute))) p.push('at 要是 { day, hour, minute }')
        return p
      },
      apply(state, c) {
        const f = favorsOf(state)
        f.seq += 1
        // 臨時人物（事件或場景放的，結束就清掉）：連名字一起記，離場之後才不會只剩代號。其餘的人與勢力照舊現查
        const a = state.actors[c.who]
        const name = a && !k.content.has('npc', c.who) ? a.name : undefined
        f[c.dir].push({ id: `fv_${f.seq}`, who: c.who, size: c.size, at: c.at ? { ...c.at } : { ...state.time }, ...(c.note !== undefined ? { note: c.note } : {}), ...(name ? { name } : {}) })
        state.ext[EXT] = f
      },
      describe: (c, state) => {
        const who = favorWho(k, state, c)
        return c.dir === 'owed_to_pc' ? `人情：記下${who}欠你一個${SIZE_NAME[c.size]}人情` : `人情：記下你欠${who}一個${SIZE_NAME[c.size]}人情`
      },
    })

    k.changes.register<SpendChange>({
      op: 'favor.spend', owner: OWNER,
      validate(state, c) {
        const p: string[] = []
        if (c.dir !== undefined && !isDir(c.dir)) p.push(`dir 只能是 ${DIRS.join('、')}`)
        if (c.id === undefined && !isSize(c.size)) p.push('要指定哪一筆（id），或這個大小（size）加上對象（who，可以不寫）')
        if (p.length) return p
        if (!target(state, c).favor) p.push(c.id !== undefined ? `沒有 ${c.id} 這一筆人情` : `沒有這個大小${c.who ? '、這個對象' : ''}的人情可以用掉`)
        return p
      },
      apply(state, c) {
        const { dir, favor } = target(state, c)
        const f = favorsOf(state)
        f[dir] = f[dir].filter((x) => x.id !== favor!.id)
        state.ext[EXT] = f
      },
      describe(c, state) {
        // 紀錄是用掉之後才問的，那一筆已經不在帳上：只有指定 id 的查帳。照大小用掉的寫變更自己帶的名字或對象，都沒有就不指名——
        // 查帳會指到還沒用掉的下一筆，寫錯人
        const { dir, favor } = target(state, c)
        if (c.id !== undefined && !favor) return null
        const size = SIZE_NAME[c.id !== undefined ? favor!.size : c.size!]
        const who = c.id !== undefined ? favorWho(k, state, favor!) : c.name ?? (c.who === undefined ? '別人' : personName(state, c.who))
        return dir === 'owed_to_pc' ? `人情：用掉${who}欠你的一個${size}人情` : `人情：還清你欠${who}的一個${size}人情`
      },
    })

    // 用掉一筆人情（技能花人情的結算：輿論戰的 out）。內部結算用：不給 AI 與玩家的結果；手上沒有這一筆就整筆拿掉（不讓結算失敗）
    k.effects.register<SpendEffect>({
      kind: 'favor_spend', owner: OWNER, ai: false,
      validate(raw): string[] {
        const p: string[] = []
        if (raw.dir !== undefined && !isDir(raw.dir)) p.push(`dir 只能是 ${DIRS.join('、')}`)
        if (!isSize(raw.size)) p.push(`size 只能是 ${SIZES.join('、')}`)
        if (raw.who !== undefined && !isText(raw.who)) p.push('who 要是人或勢力的 id')
        return p
      },
      clamp: (e, ctx) => (target(ctx.state, { op: 'favor.spend', dir: e.dir, size: e.size, who: e.who }).favor ? { effect: e } : { effect: null }),
      toChanges: (e, ctx) => {
        const c: SpendChange = { op: 'favor.spend', dir: e.dir ?? 'owed_to_pc', size: e.size, ...(e.who !== undefined ? { who: e.who } : {}) }
        const { favor } = target(ctx.state, c)
        return favor ? [{ ...c, name: favorWho(k, ctx.state, favor) }] : []
      },
      describe: (e) => ((e.dir ?? 'owed_to_pc') === 'owed_to_pc' ? `人情：用掉別人欠你的一個${SIZE_NAME[e.size]}人情` : `人情：還清你欠別人的一個${SIZE_NAME[e.size]}人情`),
    })
    k.effects.register<FavorEffect>(effectDef('owed_to_pc', 'owed_to_pc'))
    k.effects.register<FavorEffect>(effectDef('owed', 'owed_by_pc'))

    k.conditions.register<Condition & { who?: string; size?: FavorSize; dir: FavorDir }>({
      kind: 'has_favor', owner: OWNER,
      validate: (raw) => [
        ...(isDir(raw.dir) ? [] : [`dir 只能是 ${DIRS.join('、')}`]),
        ...(raw.who === undefined || isText(raw.who) ? [] : ['who 要是人或勢力的 id']),
        ...(raw.size === undefined || isSize(raw.size) ? [] : [`size 只能是 ${SIZES.join('、')}`]),
      ],
      test: (c, { state }) => !!state.pc && favorsOf(state)[c.dir].some((f) => (c.who === undefined || f.who === c.who) && (c.size === undefined || f.size === c.size)),
      // 灰掉的原因（技能花人情用不了時看得到，例：「這一招要有人欠你一個大人情」）
      describe: (c) => (c.dir === 'owed_to_pc' ? `要有人欠你一個${c.size ? SIZE_NAME[c.size] : ''}人情` : `要欠別人一個${c.size ? SIZE_NAME[c.size] : ''}人情`),
    })

    const names: Record<FavorSize, string> = { small: '小人情', mid: '中人情', big: '大人情' }
    for (const size of SIZES) {
      k.stats.defineStat({
        id: `favor_${size}`, owner: OWNER, name: `${names[size]}（欠你的）`,
        base: (state, actor) => (actor === state.pc ? favorCount(state, size) : 0),
      })
    }
  },
}
