<script setup lang="ts">
import { activeTool, activateTool } from '../../clientx/interaction'
import {
  bufferBusy,
  bufferRadius,
  bufferResult,
  bufferSource,
  clearBuffer,
  clearSunlight,
  clearViewshed,
  is3D,
  runBuffer,
  runSunlight,
  slopeActive,
  slopeBusy,
  slopeSupported,
  sunActive,
  sunEnd,
  sunMode,
  sunStart,
  sunlightSupported,
  toggleSlope,
  viewshedActive,
  viewshedBusy,
  viewshedParams,
  viewshedSupported,
} from '../../composables/useAnalysis'
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>缓冲区分析</h3>
      <span class="section-note">二维 / 三维通用</span>
    </div>

    <label class="field">
      <span>缓冲半径（米）</span>
      <input v-model.number="bufferRadius" type="number" min="1" step="50" />
    </label>

    <div class="segmented">
      <button
        type="button"
        :class="{ 'is-active': bufferSource === 'click' }"
        @click="bufferSource = 'click'"
      >
        点击选点
      </button>
      <button
        type="button"
        :class="{ 'is-active': bufferSource === 'last-draw' }"
        @click="bufferSource = 'last-draw'"
      >
        最后绘制图形
      </button>
    </div>

    <button
      v-if="bufferSource === 'click'"
      type="button"
      class="btn btn-primary btn-block"
      :class="{ 'is-active': activeTool === 'buffer-pick' }"
      :disabled="bufferBusy"
      @click="activateTool('buffer-pick')"
    >
      在地图上选择中心点
    </button>
    <button
      v-else
      type="button"
      class="btn btn-primary btn-block"
      :disabled="bufferBusy"
      @click="runBuffer"
    >
      生成缓冲区
    </button>

    <p v-if="bufferBusy" class="inline-status">正在计算...</p>
    <div v-if="bufferResult" class="metric-card">
      <span>缓冲结果</span>
      <strong>{{ bufferResult }}</strong>
    </div>
    <button type="button" class="btn btn-block" @click="clearBuffer">清除缓冲区</button>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>可视域分析</h3>
      <span class="section-note">仅三维</span>
    </div>

    <p v-if="!is3D" class="hint hint--warning">切换到三维模式后可用。</p>
    <p v-else-if="!viewshedSupported" class="hint hint--warning">
      当前 ClientX 版本未提供 ViewShed3D，功能不可用。
    </p>

    <div class="param-grid">
      <label class="field">
        <span>距离（m）</span>
        <input v-model.number="viewshedParams.distance" type="number" min="10" step="50" />
      </label>
      <label class="field">
        <span>方向（°）</span>
        <input v-model.number="viewshedParams.direction" type="number" min="0" max="360" />
      </label>
      <label class="field">
        <span>俯仰（°）</span>
        <input v-model.number="viewshedParams.pitch" type="number" min="-90" max="90" />
      </label>
      <label class="field">
        <span>水平视角（°）</span>
        <input v-model.number="viewshedParams.horizontalFov" type="number" min="1" max="360" />
      </label>
      <label class="field">
        <span>垂直视角（°）</span>
        <input v-model.number="viewshedParams.verticalFov" type="number" min="1" max="180" />
      </label>
    </div>

    <button
      type="button"
      class="btn btn-primary btn-block"
      :class="{ 'is-active': activeTool === 'viewshed-pick' }"
      :disabled="!is3D || !viewshedSupported || viewshedBusy"
      @click="activateTool('viewshed-pick')"
    >
      在地图上放置观察点
    </button>
    <p v-if="viewshedBusy" class="inline-status">正在构建可视域...</p>
    <button
      type="button"
      class="btn btn-block"
      :disabled="!viewshedActive"
      @click="clearViewshed()"
    >
      清除可视域
    </button>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>日照分析</h3>
      <span class="section-note">仅三维</span>
    </div>

    <p v-if="!is3D" class="hint hint--warning">切换到三维模式后可用。</p>
    <p v-else-if="!sunlightSupported" class="hint hint--warning">
      当前 ClientX 版本未提供 sunlightAnalysis。
    </p>

    <div class="param-grid">
      <label class="field">
        <span>开始时间</span>
        <input v-model="sunStart" type="datetime-local" />
      </label>
      <label class="field">
        <span>结束时间</span>
        <input v-model="sunEnd" type="datetime-local" />
      </label>
    </div>

    <label class="field">
      <span>分析模式</span>
      <select v-model="sunMode">
        <option value="sunlight">日照时长</option>
        <option value="shadow">阴影时长</option>
      </select>
    </label>

    <div class="button-row">
      <button
        type="button"
        class="btn btn-primary"
        :disabled="!is3D || !sunlightSupported"
        @click="runSunlight"
      >
        {{ sunActive ? '重新运行' : '运行分析' }}
      </button>
      <button type="button" class="btn" :disabled="!sunActive" @click="clearSunlight()">
        清除
      </button>
    </div>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>坡度坡向</h3>
      <span class="section-note">需地形服务</span>
    </div>

    <p v-if="!is3D" class="hint hint--warning">切换到三维模式后可用。</p>
    <p v-else-if="!slopeSupported" class="hint hint--warning">
      未检测到可用地形。请在设置中填写地形服务并刷新页面。
    </p>

    <button
      type="button"
      class="btn btn-block"
      :class="{ 'btn-primary': slopeActive }"
      :disabled="!slopeSupported || slopeBusy"
      @click="toggleSlope"
    >
      {{ slopeActive ? '关闭坡度坡向' : '开启坡度坡向' }}
    </button>
  </section>
</template>
