import { it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { mountHeadless } from '../helpers/headlessMount'
import NewGameScreen from '../../src/screens/NewGameScreen.vue'
import { nextTick } from 'vue'
import { appendFileSync } from 'node:fs'
import { vi } from 'vitest'
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: 'x' }], router: {} }))
it('probe', async () => {
  const pinia = createPinia(); setActivePinia(pinia)
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })
  const h = mountHeadless(NewGameScreen, {}, [pinia, r])
  const s = h.setup()
  const log = (m: string) => appendFileSync('/tmp/claude-0/probe2.out', m + '\n')
  for (const g of ['female', 'femboy', 'male', 'trans_f']) {
    s.basic.gender = g
    await nextTick(); await nextTick()
    log(g + ' face: ' + JSON.stringify(s.faceFields.map((f: any) => [f.field, f.options, f.default])) + ' bust: ' + JSON.stringify(s.bodyGroups[0].fields.map((f: any) => [f.field, f.options])))
  }
  s.basic.gender = 'femboy'; s.bodyPick.bust_size = '小'; await nextTick()
  log('femboy 小: ' + JSON.stringify(s.faceFields.map((f: any) => [f.field, f.options])))
  log('errors ' + h.errors.length)
})
