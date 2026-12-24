<script setup lang="ts">
import type { WayView } from '../lib/wayView'

/** 指路那一行（lib/wayView）：整句一行，放不下時縮長的地名（完整的寫在 title），「走」「出口」不拆開；走不了的原因另起一行。 */
defineProps<{ way: WayView; /** 目的地的店現在沒開（lib/wayView 的 wayShut）：照樣指路，另寫一行 */ shut?: string | null }>()
const emit = defineEmits<{ (e: 'cancel'): void }>()
/** 比這個短的地名不縮 */
const SHORT = 6
const cut = (name: string) => ({ cut: [...name].length > SHORT })
</script>

<template>
  <div class="wayline" role="status" data-way>
    <span class="say" :title="way.text">
      <b><i>往&nbsp;</i><i class="nm" :class="cut(way.to)" data-way-to>{{ way.to }}</i><template v-if="way.via !== null"><i>：走&nbsp;</i><i class="nm" :class="cut(way.via)" data-way-via>{{ way.via }}</i></template><i>{{ way.tail.replace(' ', '\u00a0') }}</i></b>
      <small v-if="way.why" data-way-why>{{ way.why }}</small>
      <small v-if="shut" data-way-shut>{{ shut }}</small>
    </span>
    <button type="button" class="btn sm" data-way-cancel title="取消指路" @click="emit('cancel')">取消</button>
  </div>
</template>

<style scoped>
.wayline { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-3); padding: var(--space-2) var(--space-3); background: var(--bg-2); border-left: 3px solid var(--a); font-size: var(--fs-sm); }
.say { min-width: 0; }
.say b { display: flex; white-space: nowrap; }
.say i { flex: none; font-style: normal; }
.say .cut { flex: 0 1 auto; min-width: 4em; overflow: hidden; text-overflow: ellipsis; }
.say small { display: block; color: var(--warn); font-size: var(--fs-fine); font-weight: 700; overflow-wrap: anywhere; }
.wayline .btn { flex: none; }
</style>
