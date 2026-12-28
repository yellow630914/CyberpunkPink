<script setup lang="ts">
import { computed } from 'vue'
import { flagName } from '@engine/src'
import type { SeriesFlagRef } from '@engine/src'
import Hint from '../Hint.vue'
import { useEditor } from '../../stores/editor'
import { useUi } from '../../stores/ui'
import { MEMBER_TYPE_NAME, kindName } from '../../lib/seriesView'

/**
 * 右欄的「系列」頁（0cs-3D；SERIES 第 9 節）：這個系列的成員清單（照分段排；世界裡沒有的成員標出來）、
 * 旗標讀寫（系列自己與成員讀、寫的旗標；讀了沒人寫、寫了沒人讀）、匯出這一個系列。全是引擎 studio/world/series 的結果。
 */
const ed = useEditor()
const ui = useUi()
const info = computed(() => ed.seriesInfo)
const flags = computed(() => ed.seriesFlagInfo)
const refText = (r: SeriesFlagRef): string => `${ed.tables[r.kind]?.['x-cpp'].label ?? r.kind}・${r.id}`
function open(type: string, id: string, exists: boolean): void { if (exists) ed.select(type, id) }
function download(): void {
  const id = ed.seriesId
  const ex = id ? ed.exportSeriesJson(id) : null
  if (!ex) { ui.toast('這個系列匯不出來。', 'warn'); return }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([ex.json], { type: 'application/json' }))
  a.download = `${ex.name}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  ui.toast(`匯出了 ${ex.name}.json（系列本身加成員的內容；疊在有地圖、中間人的世界上用）。`)
}
</script>

<template>
  <div v-if="!info" class="empty-note" data-series-empty>選一個系列。</div>
  <div v-else class="sp" data-series-panel :data-series="info.id">
    <p class="h idh" data-series-title>{{ info.name }}<small class="mono"> {{ info.id }}・{{ kindName(info.kind) }}</small></p>
    <p v-if="info.derived" class="note" data-series-derived>這個系列是任務線推出來的。<Hint>資料裡沒有它的那一筆。要加分段與簡介，另外寫一筆 id 相同的系列。</Hint></p>

    <p class="h">成員（{{ info.members.length }}）</p>
    <template v-for="(sec, i) in info.sections" :key="i">
      <p v-if="sec.title" class="k gh" data-series-section>{{ sec.title }}</p>
      <button v-for="m in sec.members" :key="m.type + m.id" type="button" class="row btnish" data-series-member :data-member="m.id" :aria-disabled="!m.exists ? 'true' : undefined" @click="open(m.type, m.id, m.exists)">
        <span class="tag">{{ MEMBER_TYPE_NAME[m.type] ?? m.type }}</span>
        <span class="grow"><b>{{ m.name }}</b><small class="mono">{{ m.id }}</small></span>
        <small v-if="m.issuer" class="mono">{{ m.issuer.fixer ?? m.issuer.npc }}</small>
        <small v-if="!m.exists" class="miss" data-series-member-missing>世界裡沒有這一筆</small>
      </button>
    </template>

    <p class="h">旗標的讀寫<Hint>列出系列自己的條件與效果，以及各成員的內容讀取、寫入的旗標。系列只是分組：別的系列或世界其他地方的旗標也會列出，請看名字是不是屬於自己的命名空間（s:{{ info.id }}:）。</Hint></p>
    <template v-if="flags">
      <div v-if="!flags.flags.length" class="empty-note" data-series-noflags>這個系列沒有讀寫旗標。</div>
      <div v-for="f in flags.flags" :key="f.name" class="kv" data-series-flag :data-flag="f.name">
        <span class="mono nm">{{ flagName(f.name) }}</span>
        <small data-flag-writers>寫它：<template v-if="f.writers.length">{{ f.writers.map(refText).join('、') }}</template><template v-else>系列裡沒有</template></small>
        <small data-flag-readers>讀它：<template v-if="f.readers.length">{{ f.readers.map(refText).join('、') }}</template><template v-else>系列裡沒有</template></small>
        <small v-if="f.outside.writers.length || f.outside.readers.length" data-flag-outside>系列以外：<template v-if="f.outside.writers.length">寫＝{{ f.outside.writers.map(refText).join('、') }}　</template><template v-if="f.outside.readers.length">讀＝{{ f.outside.readers.map(refText).join('、') }}</template></small>
      </div>
      <div v-if="flags.orphans.readNoWriter.length" class="iss" data-series-orphan-read><b>讀了卻整個世界沒人寫的旗標</b><span v-for="n in flags.orphans.readNoWriter" :key="n" class="mono">{{ flagName(n) }}</span></div>
      <div v-if="flags.orphans.writtenNoReader.length" class="iss" data-series-orphan-write><b>寫了卻整個世界沒人讀的旗標</b><span v-for="n in flags.orphans.writtenNoReader" :key="n" class="mono">{{ flagName(n) }}</span></div>
      <div v-if="flags.missing.length" class="iss" data-series-missing-list><b>引用了不存在的成員</b><span v-for="n in flags.missing" :key="n" class="mono">{{ n }}</span></div>
    </template>

    <p class="h">匯出</p>
    <div class="go"><button type="button" class="btn sm" data-series-export @click="download()">匯出這個系列</button><Hint>把系列本身（只有資料裡寫了才有）與每個成員的內容存成一個世界包。成員引用的地圖、中間人、勢力不在包裡，要疊在有它們的世界上使用。</Hint></div>
  </div>
</template>

<style scoped>
.sp { display: grid; gap: var(--space-3); align-content: start; min-width: 0; }
/* 代號很長又斷不了行：不用 .h 的橫排，名字才不會被擠成一字一行 */
.idh { display: block; overflow-wrap: anywhere; }
.idh small { display: block; }
.sp small.mono { color: var(--ink-3); font-weight: 600; }
.note { font-size: var(--fs-fine); color: var(--ink-3); line-height: 1.6; margin: 0; }
.gh { padding: var(--space-2) 0 0; }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; width: 100%; font-family: inherit; min-width: 0; flex-wrap: wrap; }
.row.btnish { cursor: pointer; }
.row[aria-disabled='true'] { cursor: default; opacity: .8; }
.row .grow { flex: 1; min-width: 0; }
.row small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); overflow-wrap: anywhere; }
.tag { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); flex: none; }
.miss { color: var(--danger) !important; }
.kv { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.kv small { font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.nm { overflow-wrap: anywhere; }
.iss { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); }
.iss .mono { font-size: var(--fs-fine); overflow-wrap: anywhere; }
</style>
