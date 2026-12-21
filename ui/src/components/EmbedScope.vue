<script setup lang="ts">
import { provide } from 'vue'

/** 包住嵌進外殼視窗（人脈、媒體）的分頁內容：裡面的 Dialog 不畫自己的外框與遮罩（見 Dialog.vue 的 dialogEmbedded） */
provide('dialogEmbedded', true)
</script>

<template><slot /></template>
