/**
 * 背包裡一件東西現在是誰穿著、帶著（0gz④）。
 * 穿著是引擎的 gear.dress（每個人的穿著與手上帶的）；名冊成員的名字是引擎的 people.roster。
 * 只讀名冊上的人（夥伴）；主角自己的穿著背包的按鈕已經標了（「卸下」）。
 */
export interface WearerLook {
  roster: () => { members: Array<{ id: string; name: string; in_party?: boolean }> }
  dress: (actor: string) => { slots: Array<{ item: string | null }>; carry?: Array<{ item: string }> } | null
}

/** 物品（uid 或物品 id）→ 穿著或帶著它的夥伴名字（名冊上的人；現在不在隊上的名字後面標「（不在隊上）」，0ip-B：不然像是她跟著你） */
export function wearerNames(look: WearerLook): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const m of look.roster().members) {
    const d = look.dress(m.id)
    if (!d) continue
    const refs = [...d.slots.map((s) => s.item), ...(d.carry ?? []).map((c) => c.item)]
    const who = m.in_party === false ? `${m.name}（不在隊上）` : m.name
    for (const ref of refs) {
      if (!ref) continue
      const list = out.get(ref) ?? []
      if (!list.includes(who)) list.push(who)
      out.set(ref, list)
    }
  }
  return out
}

/**
 * 送禮清單（0i8）：身上穿著、手上帶著的（主角自己的與夥伴的）不是「可以送的」，不列；同一個物品 id 只列一行（件數加總）。
 * dresses 是每個人的穿著（引擎的 gear.dress）；ref 可能是 uid（組好的成品）或物品 id，一件算一份。
 */
export interface GiftSource {
  key: string
  what: string | null
  qty: number
  stack: { id: string }
  name: string
}
export function giftEntries(entries: readonly GiftSource[], dresses: ReadonlyArray<{ slots: Array<{ item: string | null }>; carry?: Array<{ item: string }> } | null>): Array<{ id: string; qty: number; name: string }> {
  const held = new Map<string, number>()
  for (const d of dresses) {
    if (!d) continue
    for (const ref of [...d.slots.map((s) => s.item), ...(d.carry ?? []).map((c) => c.item)]) {
      if (ref) held.set(ref, (held.get(ref) ?? 0) + 1)
    }
  }
  const out = new Map<string, { id: string; qty: number; name: string }>()
  for (const e of entries) {
    const n = Math.min(e.qty, held.get(e.what ?? e.key) ?? 0)
    if (e.what !== null && n > 0) held.set(e.what, (held.get(e.what) ?? 0) - n)
    const qty = e.qty - n
    if (qty <= 0) continue
    const cur = out.get(e.stack.id)
    if (cur) cur.qty += qty
    else out.set(e.stack.id, { id: e.stack.id, qty, name: e.name })
  }
  return [...out.values()]
}
