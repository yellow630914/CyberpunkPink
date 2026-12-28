// L7 外殼：某人此刻在哪（0h9；dev/work/0h9-partner-whereabouts.md；使用者 2026-12-11「開場白照夥伴實際位置寫」「點任務列說她現在在哪並走過去」）。
//
// 純讀：不改狀態、不問 AI。位置照管人的功能（npcs）的 whereNow（出沒表加約見面、不算不在城裡的人），再補上名字、「在不在主角這一塊」與走過去的下一塊街區：
//   - 名字：區、街區、設施都查內容那一筆的 name（設施寫的是種類時，取這塊街區第一間那個種類的設施）。
//   - here：她在主角現在站的這塊街區（街上、設施裡都算）。
//   - next：不在這一塊時，沿街區之間的出口（cityGraph 的走道）到她那一塊的路上，下一塊街區（廣度優先，最少塊數；先避開現在封住的橋，避不開才照原來最短的走，封住的原因由畫面照引擎的出口寫；v0.1.7 C8a）；找不到路是 null。
// 這個檔案放在外殼是因為它同時用到 npcs（人）與 world（街區怎麼連）兩個功能，功能之間不能互相 import（分層檢查）。字都是內容資料的名字，原樣照用。

import { gridPeople } from '../core'
import type { Kernel } from '../core/kernel'
import type { GameState } from '../core/types'
import { isRecord } from '../core/util/sanitize'
import { mainBase } from '../features/home'
import { npcOf, npcsHere, whereNow } from '../features/npcs'
import { cityGraph, exitClosed } from '../features/world'

export interface WhereNowView {
  id: string
  name: string
  district: { id: string; name: string }
  block: { id: string; name: string }
  /** 設施（出沒表寫了設施才有）：marker 是那一塊街區上那一間的標記 id（查不到對應的一間時沒有），name 是設施的名字 */
  facility?: { marker?: string; name: string }
  /** 「區・街區的街上」（沒有設施：在街上走動）或「設施（區・街區）」，給畫面與提示直接寫 */
  text: string
  /** 她在主角現在這塊街區（街上、設施裡都算） */
  here: boolean
  /** 她在主角這塊街區的格子圖上的那一格（視野外也有；0i8：「在這一塊卻看不到」時畫面走過去找她）；不在這一塊、不在圖上是 null */
  cell: [number, number] | null
  /** 不在這一塊：走過去的下一塊街區（沿出口）；在這一塊、或找不到路是 null */
  next: { block: string; name: string } | null
  /** 到她那一塊街區要過幾個出口（在這一塊是 0；找不到路是 null） */
  hops: number | null
}

/**
 * 往一塊街區怎麼走（0hi；跨街區的「下一步」沿街區帶路）：path 是從主角現在站的街區到目的地的每一塊（含頭尾；同一塊是一塊），
 * next 是下一塊（在這一塊或找不到路是 null），hops 是要過幾個出口。沿街區之間的走道（cityGraph），不看橋現在封不封，封了走的時候引擎說原因。
 */
export interface RouteView {
  /** 目的地的街區 */
  block: { id: string; name: string }
  here: boolean
  next: { block: string; name: string } | null
  hops: number | null
  path: Array<{ block: string; name: string }>
}

const nameIn = (k: Pick<Kernel, 'content'>, kind: string, id: string): string => {
  const e = k.content.hasKind(kind) ? (k.content.get(kind, id) as { name?: unknown } | undefined) : undefined
  return typeof e?.name === 'string' && e.name.trim() !== '' ? e.name : id
}

/** 出沒表寫的設施（標記 id 或種類）換成那一塊街區上的一間：標記存在就是它，種類就取第一間那個種類的。 */
function facilityIn(k: Pick<Kernel, 'content'>, block: string, want: string): { marker?: string; name: string } {
  const b = k.content.hasKind('block') ? (k.content.get('block', block) as { facilities?: unknown } | undefined) : undefined
  const fac = b && isRecord(b.facilities) ? b.facilities : {}
  const named = (m: string): string => { const f = fac[m]; return isRecord(f) && typeof f.name === 'string' && f.name.trim() !== '' ? f.name : m }
  if (isRecord(fac[want])) return { marker: want, name: named(want) }
  const hit = Object.entries(fac).find(([, f]) => isRecord(f) && f.type === want)
  if (hit) return { marker: hit[0], name: named(hit[0]) }
  return { name: nameIn(k, 'facility_type', want) }
}

/** 從 from 到 to 的街區路徑（含頭尾；同一塊是 [from]；沒有路是 null）。邊是街區之間的走道（雙向）；shut 說走不進去的街區（封住的橋）不經過。 */
function blockPath(k: Pick<Kernel, 'content'>, from: string, to: string, shut: (block: string) => boolean = () => false): string[] | null {
  if (from === to) return [from]
  const adj = new Map<string, string[]>()
  const link = (a: string, b: string): void => { adj.set(a, [...(adj.get(a) ?? []), b]) }
  for (const l of cityGraph(k).links) { link(l.a, l.b); link(l.b, l.a) }
  const prev = new Map<string, string>([[from, from]])
  const queue = [from]
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]!
    for (const n of adj.get(cur) ?? []) {
      if (prev.has(n) || shut(n)) continue
      prev.set(n, cur)
      if (n === to) {
        const out = [to]
        for (let at = cur; ; at = prev.get(at)!) { out.unshift(at); if (at === from) break }
        return out
      }
      queue.push(n)
    }
  }
  return null
}

/** 往一塊街區怎麼走（純讀）：先避開現在封住的橋，避不開才照最短的（v0.1.7 C8a）。主角不在任何街區（網內、要地、委託的地圖裡）或街區不存在：null。 */
export function routeToBlock(k: Kernel, state: GameState, blockId: string): RouteView | null {
  if (!k.content.hasKind('block') || !k.content.get('block', blockId)) return null
  const from = state.location.block
  const path = from ? (blockPath(k, from, blockId, (b) => exitClosed(k, state, b) !== null) ?? blockPath(k, from, blockId)) : null
  return {
    block: { id: blockId, name: nameIn(k, 'block', blockId) },
    here: from === blockId,
    next: path && path.length > 1 ? { block: path[1]!, name: nameIn(k, 'block', path[1]!) } : null,
    hops: path ? path.length - 1 : null,
    path: (path ?? []).map((b) => ({ block: b, name: nameIn(k, 'block', b) })),
  }
}

/** 回家怎麼走：主要住處（家）所在的街區；有設施的多帶那一間（標記 id 與名字）。沒有家是 null。 */
export function routeToHome(k: Kernel, state: GameState): (RouteView & { facility?: { marker: string; name: string }; text: string }) | null {
  if (!k.features.includes('home')) return null
  const base = mainBase(state)
  if (!base) return null
  const r = routeToBlock(k, state, base.block)
  if (!r) return null
  const fac = base.facility !== undefined ? facilityIn(k, base.block, base.facility) : undefined
  const facility = fac?.marker ? { marker: fac.marker, name: fac.name } : undefined
  return { ...r, ...(facility ? { facility } : {}), text: facility ? `${facility.name}（${r.block.name}）` : r.block.name }
}

/**
 * 某人此刻在哪（純讀）。不在城裡的人（被移出名單、死了）、現在不在任何地方（缺席、出沒表這個時段沒寫）、解析不出街區：null。
 * 約好了見面的人（msg.ts 的「約見面」）照約好的那一塊街區（whereNow 已經算進去）。
 */
export function whereNowView(k: Kernel, state: GameState, id: string): WhereNowView | null {
  if (!k.features.includes('npcs')) return null
  const at = whereNow(k, state, id)
  if (!at) return null
  const district = { id: at.district, name: nameIn(k, 'district', at.district) }
  const block = { id: at.block, name: nameIn(k, 'block', at.block) }
  const facility = at.facility !== undefined ? facilityIn(k, at.block, at.facility) : undefined
  const place = `${district.name}・${block.name}`
  const route = routeToBlock(k, state, at.block)
  const here = route?.here ?? state.location.block === at.block
  const onGrid = here ? gridPeople(k, state).find((p) => p.id === id) : undefined
  return {
    id, name: npcOf(k, state, id)?.name ?? state.actors[id]?.name ?? id,
    district, block, ...(facility ? { facility } : {}),
    // 沒有設施是在那一塊的街上走動（使用者 2026-12-21，r47：玩家要知道去街上找）
    text: facility ? `${facility.name}（${place}）` : `${place}的街上`,
    here,
    cell: onGrid ? [onGrid.at[0], onGrid.at[1]] : null,
    next: route?.next ?? null,
    hops: route?.hops ?? null,
  }
}

/**
 * 開場白用：一位夥伴現在不在主角這一處（屋裡）時的一句話，寫成自然的位置描述「現在在 …」（0i8：舊寫法「不在主角屋裡，現在在 …」會被 AI 照抄成
 * 「這兩個人都在名冊上，也都不在這間屋子裡」這種交代規則的句子）；她就在這一處（npcsHere，例：家裡的訪客）、或管人的功能沒裝，回 undefined（不寫，當作在場）。
 * 查不到她在哪（缺席、這個時段不在任何地方）寫「現在不在附近」。
 */
export function awayNote(k: Kernel, state: GameState, id: string): string | undefined {
  if (!k.features.includes('npcs')) return undefined
  if (npcsHere(k, state).some((n) => n.id === id)) return undefined
  const w = whereNowView(k, state, id)
  return w ? `現在在${w.text}` : '現在不在附近'
}
