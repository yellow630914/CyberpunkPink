// 營業時間的顯示字（0jt）：引擎寫的「19:00～15:00」跨夜時，結束的鐘點前面補「隔天」。只改顯示，不判斷開不開。
export function hoursShown(text: string): string {
  return text.replace(/(\d{1,2}):(\d\d)～(\d{1,2}):(\d\d)/g, (m, h1: string, m1: string, h2: string, m2: string) =>
    Number(h2) * 60 + Number(m2) <= Number(h1) * 60 + Number(m1) ? `${h1}:${m1}～隔天 ${h2}:${m2}` : m)
}

/**
 * 任務提示、作息的顯示字（0jv-5、0jv-6）：跨夜補「隔天」；「平常：」那一串裡同一個時段列了兩處以上（例如 15:00～19:00 糖罐、半夢各一筆），
 * 合成「15:00～19:00 在糖罐（…）或半夢（…）」，免得看起來像同時在兩個地方。只改顯示，不判斷人在哪。
 */
export function hintShown(text: string): string {
  const m = /^(平常：)(.+?)(…)?$/.exec(text)
  if (!m) return hoursShown(text)
  const rows = m[2]!.split('；')
  const parsed = rows.map((r) => { const i = r.indexOf(' 在'); return i < 0 ? null : { when: r.slice(0, i), place: r.slice(i + 2) } })
  if (parsed.some((p) => p === null)) return hoursShown(text)
  const order: string[] = []
  const by = new Map<string, string[]>()
  for (const p of parsed as Array<{ when: string; place: string }>) {
    if (!by.has(p.when)) { by.set(p.when, []); order.push(p.when) }
    by.get(p.when)!.push(p.place)
  }
  return hoursShown(`${m[1]}${order.map((w) => `${w} 在${by.get(w)!.join('或')}`).join('；')}${m[3] ?? ''}`)
}
