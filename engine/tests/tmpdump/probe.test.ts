import { it } from 'vitest'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params'
import { readdirSync, writeFileSync } from 'node:fs'
const ANY = /至少寫一個|至少要寫一個|至少寫一種/
const ONE = /二選一|只能寫一種|只能寫一個|不能同時|擇一/
type R = Record<string, any>
it('dump', () => {
  const files = readdirSync('data/schemas/params', { recursive: true }).filter((f) => String(f).endsWith('.json'))
  console.log('PFILES', JSON.stringify(Object.keys(PARAM_TABLES).slice(0,5)), files.length, Object.keys(PARAM_TABLES).length)
  const walk = (n: any, at: string, out: string[]) => {
    if (!n || typeof n !== 'object' || Array.isArray(n)) return
    const m = n['x-cpp'] ?? {}
    const h = `${n.help ?? ''} ${m.help ?? ''}`
    if (ANY.test(h) || ONE.test(h)) out.push(`${at} :: ${h.trim()} :: props=${Object.entries(n.properties ?? {}).map(([k, v]: any) => k + (v['x-cpp']?.requiredWhen ? '[R]' : '') + (v['x-cpp']?.onlyWhen ? '[O]' : '')).join(',')} t=${n.type}`)
    for (const [k, v] of Object.entries(n.properties ?? {})) walk(v, `${at}.properties.${k}`, out)
    for (const [k, v] of Object.entries(n.$defs ?? {})) walk(v, `${at}.$defs.${k}`, out)
    if (n.items) walk(n.items, `${at}.items`, out)
    if (n.additionalProperties) walk(n.additionalProperties, `${at}.additionalProperties`, out)
  }
  const out: string[] = []
  for (const [k, t] of (PARAM_TABLES as any[]).map((t, i) => [String(i), t] as [string, any])) { const o: string[] = []; walk(t, '', o); if (o.length) out.push(`## params ${k} id=${(t as R).$id ?? (t as R).title ?? ''}\n` + o.join('\n')) }
  writeFileSync('/tmp/dump.txt', out.join('\n'))
})
