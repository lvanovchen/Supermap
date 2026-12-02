<script setup lang="ts">
import { activeTool, activateTool } from '../../clientx/interaction'
import {
  clearMeasurements,
  measureMode,
  measureResult,
  measureTip,
  measurements,
} from '../../composables/useMeasure'
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>测量</h3>
      <span class="section-note">左键加点 · 右键结束</span>
    </div>

    <div class="tool-grid tool-grid--two">
      <button
        type="button"
        class="tool-btn"
        :class="{ 'is-active': activeTool === 'measure-distance' }"
        @click="activateTool('measure-distance')"
      >
        <span class="tool-icon">↔</span>
        距离
      </button>
      <button
        type="button"
        class="tool-btn"
        :class="{ 'is-active': activeTool === 'measure-area' }"
        @click="activateTool('measure-area')"
      >
        <span class="tool-icon">◫</span>
        面积
      </button>
    </div>

    <p v-if="measureTip" class="hint">{{ measureTip }}</p>
    <p v-else class="hint">距离使用测地线逐段累加，面积按经纬度球面计算。</p>

    <div v-if="measureResult" class="metric-card">
      <span>{{ measureMode === 'area' ? '面积结果' : '距离结果' }}</span>
      <strong>{{ measureResult }}</strong>
    </div>

    <div class="button-row">
      <button type="button" class="btn" @click="clearMeasurements">清除测量</button>
      <span class="section-note">{{ measurements.length }} 条记录</span>
    </div>

    <div v-if="measurements.length === 0" class="empty-state">还没有测量结果</div>

    <div v-for="item in measurements" :key="item.id" class="list-row">
      <div>
        <strong>{{ item.text }}</strong>
        <small>{{ item.type === 'distance' ? '距离测量' : '面积测量' }}</small>
      </div>
    </div>
  </section>
</template>
