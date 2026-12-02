<script setup lang="ts">
import { activeTool, activateTool } from '../../clientx/interaction'
import {
  clearDrawings,
  drawnFeatures,
  drawingTip,
  exportDrawings,
  removeDrawing,
} from '../../composables/useDrawing'

const typeLabels: Record<string, string> = {
  Point: '点',
  LineString: '线',
  Polygon: '面',
}
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>绘制</h3>
      <span class="section-note">左键加点 · 右键结束</span>
    </div>

    <div class="tool-grid">
      <button
        type="button"
        class="tool-btn"
        :class="{ 'is-active': activeTool === 'draw-point' }"
        @click="activateTool('draw-point')"
      >
        <span class="tool-icon">●</span>
        点
      </button>
      <button
        type="button"
        class="tool-btn"
        :class="{ 'is-active': activeTool === 'draw-line' }"
        @click="activateTool('draw-line')"
      >
        <span class="tool-icon">╱</span>
        线
      </button>
      <button
        type="button"
        class="tool-btn"
        :class="{ 'is-active': activeTool === 'draw-polygon' }"
        @click="activateTool('draw-polygon')"
      >
        <span class="tool-icon">▰</span>
        面
      </button>
    </div>

    <p v-if="drawingTip" class="hint">{{ drawingTip }}</p>
    <p v-else class="hint">选择一种图形开始绘制；Esc 可取消当前图形。</p>

    <div class="button-row">
      <button type="button" class="btn" @click="clearDrawings">清空</button>
      <button type="button" class="btn btn-primary" @click="exportDrawings">
        导出 GeoJSON
      </button>
    </div>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>已绘制</h3>
      <span class="section-note">{{ drawnFeatures.length }} 个</span>
    </div>

    <div v-if="drawnFeatures.length === 0" class="empty-state">还没有绘制要素</div>

    <div v-for="feature in drawnFeatures" :key="feature.id" class="list-row">
      <div>
        <strong>{{ feature.name }}</strong>
        <small>{{ typeLabels[feature.type] }} · {{ feature.coordinates.length }} 节点</small>
      </div>
      <button type="button" class="text-danger" @click="removeDrawing(feature.id)">删除</button>
    </div>
  </section>
</template>
