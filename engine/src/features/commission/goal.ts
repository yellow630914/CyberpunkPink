// L6 功能 commission：現實面每一段的目標與 ★（SITES 12.5 節「每一段的目標」；COMMISSIONS 2.3 節；dev/adr/0111 第五節）。
//
// ★ 是執行時算的，不存：goalAt 看這一段的目標種類、版面與地圖實例上的狀態（拿到了沒有），回傳 ★ 在哪一張圖的哪一格。
// 打倒守衛的段，★ 放在核心的 pickSpot 選出的遭遇點（和探索開戰用同一份）；選路時還沒開地圖，用 starOf 照同一個算法算。

import type { GameState, Kernel, MarkerDef, SheetDef } from '../../core'
import { Sheet, gridHere, mapDef, pickSpot, pointKey } from '../../core'
import type { GoalDef, Run } from './model'
import { FACE_NAME, faceOf, gradeOf } from './model'
import { KIND_ASSASSINATE, KIND_ESCORT, mainGuardText, pickPost, planGuards, standNear } from './guards'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 這一段的 ★：哪一張圖的哪一格；marker 是標記（或遭遇點）的 id；moved 只有「拿到了，★ 移到撤離點」時是 true。 */
export interface GoalAt {
  sheet: string
  at: [number, number]
  marker?: string
  moved?: boolean
}

export interface GoalView {
  kind: GoalDef['kind'] | 'face'
  /** 給玩家看的一句話（狀態列、日誌第一則與進這一段那份報告的摘要都寫它） */
  text: string
  /**
   * 站在目標點上時 ★ 按鈕的字（0if；check、scene 才有）：不再照抄 text（人已經站在那裡還寫「走到」）。
   * check 是動手用的基本功名字（例：「機械」，按鈕寫成「★ 機械」加一行小字；基本功是目標寫的 basic）；scene 是「進行場景」或失敗後的「再來一次」。
   */
  button?: string
  /** scene 的目標寫了 alt（不走成人場景的檢定；v0.1.7 決定 7）時，那一顆按鈕的字（例：「套話（交涉）」）；沒寫 alt 沒有這個鍵 */
  alt?: string
  done: boolean
  /** 人已經站在要動手的那一格、還沒做成（check、take 還沒拿到、scene）；有才有這個鍵（請求的委託進度用） */
  here?: true
  /** ★（現實面、地圖開著才有；其餘是 null） */
  at: GoalAt | null
}

export function markerFor(k: Kernel, run: Run, id: string): { sheet: string; marker: MarkerDef } | undefined {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return undefined
  const map = mapDef(k, face.map)
  const first = face.sheet ?? map.sheets[0]!.id
  for (const sh of [map.sheets.find((s) => s.id === first), ...map.sheets.filter((s) => s.id !== first)]) {
    const m = sh?.cells?.find((c) => c.id === id)
    if (sh && m) return { sheet: sh.id, marker: m }
  }
  return undefined
}

/**
 * 遭遇放的保全崗（G 標記）：寫了 post 用寫的，沒寫是版面上第一個 G。
 * 同一張地圖接著走（0la-A）：那個崗位前面的段打倒過（或人站在上面）時，換成 guards.ts 的 pickPost 換到的那一個（和開圖放人的是同一個）；
 * 一個空的都沒有（這一段不放人）時照資料寫的那一個（★ 還是放在那一區的遭遇點）。
 */
export function postOf(k: Kernel, run: Run): { sheet: string; marker: MarkerDef } | undefined {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return undefined
  const map = mapDef(k, face.map)
  const sh = map.sheets.find((x) => x.id === (face.sheet ?? map.sheets[0]!.id))
  if (sh) {
    const picked = pickPost(run, face, new Sheet(sh))
    if (picked.post && picked.post !== picked.want) return { sheet: sh.id, marker: picked.post }
  }
  if (face.post !== undefined) return markerFor(k, run, face.post)
  const m = sh?.cells?.find((c) => c.mark === 'G')
  return sh && m ? { sheet: sh.id, marker: m } : undefined
}

const usedAt = (state: GameState, map: string, sheet: string, m: MarkerDef): boolean => !!state.maps.instances[map]?.sheets[sheet]?.cells[pointKey(m.at[0], m.at[1])]?.used
export const standingAt = (state: GameState, map: string, sheet: string, at: readonly [number, number]): boolean => {
  const here = state.maps.at
  return !!here && here.map === map && here.sheet === sheet && here.x === at[0] && here.y === at[1]
}
/** 站在 ★ 上下左右相鄰的一格（斜角不算）。 */
const nextTo = (state: GameState, map: string, star: GoalAt): boolean => {
  const here = state.maps.at
  return !!here && here.map === map && here.sheet === star.sheet && Math.abs(here.x - star.at[0]) + Math.abs(here.y - star.at[1]) === 1
}

/**
 * ★ 照目標算（不看地圖實例，選路時也能問）：taken 是「這一段的東西已經拿到了」（take 用）、spot 是地圖實例的 ext.spot（指定的遭遇點）。
 * fight：核心 pickSpot 選的遭遇點；那張圖沒有遭遇點時是崗位上下左右相鄰站得上去的一格；版面沒有崗位時是第一個遭遇點。
 * reach、check：goal.at。take：先是 goal.at，拿到之後移到第一個 X。scene：goal.at，沒寫是這張圖頁第一個 T。
 * 這一段不是現實面、或標記找不到是 null。
 */
export function starOf(k: Kernel, run: Run, o: { taken?: boolean; spot?: string } = {}): GoalAt | null {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return null
  const map = mapDef(k, face.map)
  const first = face.sheet ?? map.sheets[0]!.id
  const firstDef = map.sheets.find((s) => s.id === first) ?? map.sheets[0]!
  const goal: GoalDef = face.goal ?? { kind: 'fight' }
  const at = (sheet: SheetDef, m: MarkerDef, moved?: boolean): GoalAt => ({ sheet: sheet.id, at: [m.at[0], m.at[1]], marker: m.id, ...(moved ? { moved: true } : {}) })
  const found = (id: string): { def: SheetDef; marker: MarkerDef } | undefined => {
    const m = markerFor(k, run, id)
    const def = m ? map.sheets.find((s) => s.id === m.sheet) : undefined
    return m && def ? { def, marker: m.marker } : undefined
  }
  switch (goal.kind) {
    case 'reach':
    case 'check': {
      const m = found(goal.at)
      return m ? at(m.def, m.marker) : null
    }
    case 'take': {
      const m = found(goal.at)
      if (!m) return null
      if (o.taken) {
        const exit = [m.def, ...map.sheets.filter((s) => s !== m.def)].flatMap((def) => (def.cells ?? []).filter((c) => c.mark === 'X').map((c) => ({ def, marker: c }))).at(0)
        if (exit) return at(exit.def, exit.marker, true)
      }
      return at(m.def, m.marker)
    }
    case 'scene': {
      if (isText(goal.at)) {
        const m = found(goal.at)
        if (m) return at(m.def, m.marker)
      }
      const t = [firstDef, ...map.sheets.filter((s) => s !== firstDef)].flatMap((def) => (def.cells ?? []).filter((c) => c.mark === 'T').map((c) => ({ def, marker: c }))).at(0)
      return t ? at(t.def, t.marker) : null
    }
    case 'fight': {
      const post = postOf(k, run)
      if (!post) {
        const spot = (firstDef.spots ?? [])[0]
        return spot ? { sheet: firstDef.id, at: [spot.at[0], spot.at[1]], marker: spot.id } : null
      }
      const def = map.sheets.find((s) => s.id === post.sheet)!
      const sheet = new Sheet(def)
      const spot = pickSpot(map.sheets, sheet, post.marker.at, o.spot)
      if (spot) {
        const home = map.sheets.find((s) => (s.spots ?? []).some((x) => x === spot || x.id === spot.id)) ?? def
        return { sheet: home.id, at: [spot.at[0], spot.at[1]], marker: spot.id }
      }
      const near = standNear(sheet, post.marker.at)
      return { sheet: def.id, at: near ?? [post.marker.at[0], post.marker.at[1]] }
    }
  }
}

/** 代勞（連動 skip_explore）出發站的地方：to 是 guard（站在守衛旁邊，進圖跳「要先動手嗎」）或 goal（這一段沒有守衛，站在 ★ 旁邊）。 */
export interface SkipStand {
  sheet: string
  at: [number, number]
  to: 'guard' | 'goal'
}

/**
 * 代勞（連動 skip_explore；COMMISSIONS 第 4 節「不必探索直接到遭遇」；SITES 12.5 節）出發站的地方：
 * 這一段有主遭遇（plan.guards.main）就站在崗位上、右、下、左第一個站得上去的格子（0ew）；
 * 沒有主遭遇（最後一段是動手的檢定、前面的段把崗位都清掉了、版面沒有崗位）就站在 ★ 上、右、下、左第一個站得上去的格子（0lf-A：以前站到空的崗位旁邊，或什麼都沒發生）。
 * ★ 也算不出來是 undefined（照舊從入口或接著上一段走）。開圖（run.ts 的 planMeat）與選路時的預覽（preview.ts）用同一個。
 */
export function skipStand(k: Kernel, run: Run, sheet: Sheet, plan: { guards: Record<string, unknown>; post: MarkerDef | undefined }): SkipStand | undefined {
  const star = starOf(k, run, { taken: false })
  if (plan.guards.main && plan.post) {
    // 不能站進死角（0lh-A；guards.ts 的 standNear）：守衛站的格子走不過去，要從站的地方走得到 ★（或出入口）
    const posts = Object.values(plan.guards).flatMap((g) => ((g as { members?: Array<{ post: string }> }).members ?? []).map((m) => sheet.marker(m.post)?.at).filter((a): a is [number, number] => !!a))
    const goals = star && star.sheet === sheet.def.id ? [star.at] : []
    return { sheet: sheet.def.id, at: standNear(sheet, plan.post.at, { blocked: posts, goals, avoid: goals }) ?? [plan.post.at[0], plan.post.at[1]], to: 'guard' }
  }
  const face = faceOf(run, run.stage, 'meat')
  const def = star && face && isText(face.map) ? mapDef(k, face.map).sheets.find((s) => s.id === star.sheet) : undefined
  if (!star || !def) return undefined
  return { sheet: def.id, at: standNear(new Sheet(def), star.at) ?? [star.at[0], star.at[1]], to: 'goal' }
}

/** 地圖開著時的 ★（看地圖實例：拿到了沒有、ext.spot）。這一段不是現實面、或地圖還沒開（選面、選路時）是 null。 */
export function goalAt(k: Kernel, state: GameState, run: Run): GoalAt | null {
  if (run.face !== 'meat' || !run.map) return null
  const instance = state.maps.instances[run.map]
  if (!instance) return null
  const goal = faceOf(run)?.goal
  let taken = false
  if (goal?.kind === 'take') {
    const m = markerFor(k, run, goal.at)
    taken = !!m && usedAt(state, run.map, m.sheet, m.marker)
  }
  const spot = (instance.ext as Record<string, unknown> | undefined)?.spot
  return starOf(k, run, { taken, ...(typeof spot === 'string' ? { spot } : {}) })
}

/** ★ 所在的地方叫什麼：那一格所在區塊的名字（zone_names）；沒有名字是「遭遇的地方」。 */
function placeName(k: Kernel, run: Run, star: GoalAt): string {
  const face = faceOf(run, run.stage, 'meat')
  const def = face && isText(face.map) ? mapDef(k, face.map).sheets.find((s) => s.id === star.sheet) : undefined
  const zone = def ? new Sheet(def).zoneAt(star.at[0], star.at[1]) : undefined
  const name = zone !== undefined ? def?.zone_names?.[zone] : undefined
  return isText(name) ? name : '遭遇的地方'
}

/**
 * 這一段的目標一句話（給狀態列與日誌的第一則用；進這一段那份報告的摘要第一句也是它）：
 * hasGuards 是這一段有沒有守衛（打倒守衛的段才用得到）、taken 是東西拿到了沒有（take 用）。
 */
export function goalText(k: Kernel, run: Run, o: Parameters<typeof baseGoalText>[2]): string {
  const who = run.def.who
  if (!isText(who) || run.def.kind !== KIND_ESCORT) return baseGoalText(k, run, o)
  const goal = faceOf(run, run.stage, 'meat')?.goal
  // 護送（v0.1.7 決定 14）：送到終點那一段寫把誰送到哪；路上的段前面寫護送的是誰；第一段是出發前的安排，照舊
  if (goal?.kind === 'reach') return `把${who}送到${markerFor(k, run, goal.at)?.marker.name ?? goal.at}。`
  return run.stage > 1 ? `護送${who}：${baseGoalText(k, run, o)}` : baseGoalText(k, run, o)
}

/** 暗殺做完時目標的下場（v0.1.7 決定 15）：打過是倒下，談妥是答應消失，潛行是沒有驚動人；不寫過程。別的類型、沒寫 who 是 undefined。 */
export function targetFate(run: Run): string | undefined {
  const who = run.def.who
  if (run.def.kind !== KIND_ASSASSINATE || !isText(who)) return undefined
  const last = run.route.at(-1)
  if (run.won === true || last?.stealth !== true) return `${who}倒下了，從此不會再出現。`
  return last.kind === 'talk' ? `${who}被說動了，答應換個名字離開，從此不再出現。` : `${who}從此不會再出現，沒有人發現你們來過。`
}

/** 不分類型的目標句。 */
function baseGoalText(k: Kernel, run: Run, o: { star: GoalAt | null; hasGuards: boolean; taken: boolean; /** 人已經站在目標那一格上（check、reach；fight 是在 ★ 上或相鄰而且還沒打贏。站著了就不寫「走到」、也不寫「你在」；0ih、0jf） */ here?: boolean }): string {
  const face = faceOf(run, run.stage, 'meat')
  const goal: GoalDef = face?.goal ?? { kind: 'fight' }
  const nameOf = (id: string): string => markerFor(k, run, id)?.marker.name ?? id
  switch (goal.kind) {
    case 'fight': {
      // 區塊名字不等於 ★ 那一格：入口常在同一個區塊裡（救援的第 2、3 段進場就站在「卸貨口」，目標也寫「走到卸貨口」，★ 卻在別處；0i8），
      // 所以寫成「某某的 ★」，叫玩家去找地圖上的那顆星
      const place = o.star ? `${placeName(k, run, o.star)}的 ★` : '遭遇的地方'
      if (!o.hasGuards) return `走到${place}。`
      const name = mainGuardText(k, run.def, face).name
      // 潛行、交涉過了：不必打，走到 ★ 就算（0hf：交涉的句子不再和潛行一樣：談妥了，光明正大走過去）
      const last = run.route.at(-1)
      if (last?.stealth === true) return last.kind === 'talk' ? `和${name}談妥了，大大方方走到${place}（要打也行）。` : `悄悄走到${place}，避開${name}（要打也行）。`
      // 一進場就在 ★ 那裡（崗位旁邊的遭遇點常在入口邊、★ 被自己的記號蓋住）：寫「走到」像已經到了卻不算完成，只寫還差什麼（v0.1.7 重驗 F25）
      return o.here ? `已經到了${place}，打倒${name}就完成。` : `打倒${name}，走到${place}。`
    }
    case 'reach':
      return o.here ? `到了${nameOf(goal.at)}。` : `走到${nameOf(goal.at)}。`
    case 'take':
      return o.taken ? '東西拿到了，帶著它走到撤離點。' : `拿到${nameOf(goal.at)}的東西，再走到撤離點。`
    case 'check':
      // 站在保險櫃上還寫「走到保險櫃」會叫人以為還沒到（0ih）
      // 0jf：沒過警戒會上升、可以再試，所以不寫「一次」；站著時也不寫「你在」（目標列讀起來像在說別人）
      return o.here ? `到了${nameOf(goal.at)}，動手（${k.stats.skillName(goal.basic)}），沒過可以再試。` : `走到${nameOf(goal.at)}，動手（${k.stats.skillName(goal.basic)}），沒過可以再試。`
    case 'scene': {
      const where = o.star?.marker ? nameOf(o.star.marker) : '目標的地方'
      const or = goal.alt ? `，或${goal.alt.name ?? '動手'}（${k.stats.skillName(goal.alt.basic)}）` : ''
      return run.scene === 'failed' ? `場景沒有達到目的，在${where}可以再來一次${or}。` : `走到${where}，進行一場有目的的場景${or}。`
    }
  }
}

/** 這一段有沒有守衛：地圖開著看實例的 ext.guards，還沒開照分站算。 */
function hasGuards(k: Kernel, state: GameState, run: Run): boolean {
  const face = faceOf(run, run.stage, 'meat')
  if (!face || !isText(face.map)) return false
  const ext = run.map ? state.maps.instances[run.map]?.ext : undefined
  const g = (ext as Record<string, unknown> | undefined)?.guards
  if (g !== undefined && typeof g === 'object' && g !== null) return Object.keys(g).length > 0
  const map = mapDef(k, face.map)
  const def = map.sheets.find((s) => s.id === (face.sheet ?? map.sheets[0]!.id)) ?? map.sheets[0]!
  const grade = gradeOf(run.def.grade) ?? 1
  return Object.keys(planGuards(k, state, run, face, new Sheet(def), grade).guards).length > 0
}

/** 這一段的目標現在做到哪：現實面看標記與位置，別的面看它的玩法交回的結果。 */
export function goalView(k: Kernel, state: GameState, run: Run): GoalView {
  if (run.face !== 'meat') return { kind: 'face', text: `完成${run.face ? FACE_NAME[run.face] : ''}面這一段。`, done: run.done === true, at: null }
  const face = faceOf(run)
  const goal: GoalDef = face?.goal ?? { kind: 'fight' }
  const map = run.map
  const live = !!map && !!state.maps.instances[map]
  const star = live ? goalAt(k, state, run) : starOf(k, run)
  const mark = goal.kind === 'take' || goal.kind === 'reach' || goal.kind === 'check' ? markerFor(k, run, goal.at) : undefined
  const taken = goal.kind === 'take' && live && !!mark && usedAt(state, map!, mark.sheet, mark.marker)
  const here = (goal.kind === 'check' || goal.kind === 'reach') && live && !!mark && standingAt(state, map!, mark.sheet, mark.marker.at)
  // 站在要動手的那一格（take：東西還沒拿到；scene：★ 那一格）
  const spot = goal.kind === 'check' ? here : goal.kind === 'take' ? live && !taken && !!mark && standingAt(state, map!, mark.sheet, mark.marker.at) : goal.kind === 'scene' && live && !!star && standingAt(state, map!, star.sheet, star.at)
  // 打倒守衛的段：人已經在 ★ 那裡（站在上面或相鄰）、還沒打贏（v0.1.7 重驗 F25）；打贏了、人還沒到的只剩走過去，不再寫打倒誰
  const reached = goal.kind === 'fight' && live && run.won !== true && !!star && (standingAt(state, map!, star.sheet, star.at) || nextTo(state, map!, star))
  const text = goalText(k, run, { star, hasGuards: goal.kind === 'fight' && run.won !== true && hasGuards(k, state, run), taken, here: here || reached })
  const button = goal.kind === 'check' ? k.stats.skillName(goal.basic) : goal.kind === 'scene' ? (run.scene === 'failed' ? '再來一次' : '進行場景') : undefined
  const alt = goal.kind === 'scene' && goal.alt ? (goal.alt.name ? `${goal.alt.name}（${k.stats.skillName(goal.alt.basic)}）` : k.stats.skillName(goal.alt.basic)) : undefined
  const view = (done: boolean): GoalView => ({ kind: goal.kind, text, ...(button !== undefined ? { button } : {}), ...(alt !== undefined ? { alt } : {}), done, ...(spot && !done ? { here: true as const } : {}), at: star })
  switch (goal.kind) {
    case 'fight': {
      if (!live) return view(false)
      const onStar = !!star && standingAt(state, map!, star.sheet, star.at)
      // 潛行、交涉過了：走到 ★ 站上去就算，不必打；強攻（或沒過）：打贏而且人在 ★ 上或上下左右相鄰
      if (run.route.at(-1)?.stealth === true) return view(onStar)
      // 這一段沒有守衛（沒有東西可打）就當作已經贏了
      const won = run.won === true || !hasGuards(k, state, run)
      return view(won && (onStar || (!!star && nextTo(state, map!, star))))
    }
    case 'reach':
      return view(live && !!star && standingAt(state, map!, star.sheet, star.at))
    case 'take': {
      const here = live ? gridHere(k, state) : null
      const onExit = !!here && here.at.map === map && here.sheet.markerAt(here.at.x, here.at.y)?.mark === 'X'
      return view(taken && onExit)
    }
    case 'check':
      return view(run.checked === true)
    case 'scene':
      return view(run.scene === 'done')
  }
}

/** 一段做完了嗎（里程碑的條件）。 */
export const achieved = (k: Kernel, state: GameState, run: Run): boolean => run.step === 'play' && goalView(k, state, run).done
