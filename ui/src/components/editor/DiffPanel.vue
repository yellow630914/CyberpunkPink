<script setup lang="ts">
import { computed } from 'vue'
import { useEditor } from '../../stores/editor'

/** 右欄的「差異」：這一筆和內建（前面的版本）逐欄的差別，每一欄可以單獨還原；整筆還原成內建、或從世界包拿掉。 */
const ed = useEditor()
const OP: Record<string, string> = { added: '加了', removed: '拿掉了', changed: '改了' }
const show = (v: unknown): string => (v === undefined ? '（沒有）' : typeof v === 'string' ? v : JSON.stringify(v))
const status = computed(() => (ed.isNew && !ed.saved ? 'draft' : ed.mine ? ed.mine.status : ed.saved ? 'builtin' : 'none'))
</script>

<template>
  <div class="dp">
    <div v-if="!ed.sel" class="empty-note">選一筆內容。</div>
    <template v-else>
      <p v-if="status === 'draft'" class="empty-note" data-diff-note>這一筆還沒存進世界包，沒有可以比的內建版本。</p>
      <p v-else-if="status === 'new'" class="empty-note" data-diff-note>這一筆是這個世界包新增的，內建的世界裡沒有它。</p>
      <p v-else-if="!ed.base" class="empty-note" data-diff-note>沒有前面的版本可以比。</p>
      <template v-else>
        <p class="k" data-diff-note>{{ status === 'override' ? '這個世界包蓋掉了內建的這一筆' : '內建的這一筆（還沒有覆寫）' }}；下面是你的草稿和內建的差別。</p>
        <div v-if="!ed.changes.length" class="empty-note" data-same>和內建的一模一樣。</div>
        <div v-for="c in ed.changes" :key="c.path" class="chg" data-change>
          <div class="top"><b class="mono">{{ c.path }}</b><span class="tag">{{ OP[c.op] }}</span><button v-if="ed.canEdit" type="button" class="btn sm ghost" @click="ed.revertAt(c.at)">還原這一欄</button></div>
          <small v-if="c.op !== 'added'" class="mono old">內建：{{ show(c.before) }}</small>
          <small v-if="c.op !== 'removed'" class="mono new">草稿：{{ show(c.after) }}</small>
        </div>
      </template>
      <div v-if="ed.mine" class="go left"><button type="button" class="btn sm" data-drop @click="ed.dropMine()">{{ ed.mine.status === 'override' ? '整筆還原成內建的' : '從這個世界包拿掉' }}</button></div>
    </template>
  </div>
</template>

<style scoped>
.dp { display: grid; gap: var(--space-3); min-width: 0; }
.chg { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); }
.top { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.top b { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: var(--fs-sm); }
.old { color: var(--ink-3); } .new { color: var(--ink); }
.chg small { overflow-wrap: anywhere; white-space: pre-wrap; font-size: var(--fs-fine); }
</style>
