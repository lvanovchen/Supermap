<script setup lang="ts">
import { cursor, sceneMode } from '../clientx/viewerStore'
import { formatCoord, formatHeight } from '../clientx/coords'

const modeLabel: Record<string, string> = {
  '3D': '三维',
  '2D': '二维',
  CV: '平面',
}
</script>

<template>
  <div class="status-bar">
    <span class="status-chip">经度 {{ formatCoord(cursor.lon) }}</span>
    <span class="status-chip">纬度 {{ formatCoord(cursor.lat) }}</span>
    <span class="status-chip">高程 {{ formatHeight(cursor.height) }}</span>
    <span class="status-mode">{{ modeLabel[sceneMode] || sceneMode }}</span>
  </div>
</template>
