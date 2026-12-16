// 營業時間的顯示字（0jt）：引擎寫的「19:00～15:00」跨夜時，結束的鐘點前面補「隔天」。只改顯示，不判斷開不開。
export function hoursShown(text: string): string {
  return text.replace(/(\d{1,2}):(\d\d)～(\d{1,2}):(\d\d)/g, (m, h1: string, m1: string, h2: string, m2: string) =>
    Number(h2) * 60 + Number(m2) <= Number(h1) * 60 + Number(m1) ? `${h1}:${m1}～隔天 ${h2}:${m2}` : m)
}
