<script setup lang="ts">
import { provide } from 'vue'
import { FORM_HINTS, onHintKey } from '../../lib/formHints'

/** 包住編輯器的表單（v0.1.9 E2c）：Tab 只走格子，「?」用滑過、點，或在那一格按 F1 看 */
provide(FORM_HINTS, true)
</script>

<template><div aria-keyshortcuts="F1" @keydown="onHintKey"><slot /></div></template>
