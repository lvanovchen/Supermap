<script setup lang="ts">
import { computed, ref } from 'vue'
import LayerPanel from './panels/LayerPanel.vue'
import DrawPanel from './panels/DrawPanel.vue'
import QueryPanel from './panels/QueryPanel.vue'
import MeasurePanel from './panels/MeasurePanel.vue'
import AnalysisPanel from './panels/AnalysisPanel.vue'
import SettingsPanel from './panels/SettingsPanel.vue'

const tabs = [
  { id: 'layers', label: '图层', component: LayerPanel },
  { id: 'draw', label: '绘制', component: DrawPanel },
  { id: 'query', label: '查询', component: QueryPanel },
  { id: 'measure', label: '测量', component: MeasurePanel },
  { id: 'analysis', label: '分析', component: AnalysisPanel },
  { id: 'settings', label: '设置', component: SettingsPanel },
]

const activeTab = ref('layers')
const currentComponent = computed(
  () => tabs.find((tab) => tab.id === activeTab.value)?.component || LayerPanel,
)
</script>

<template>
  <aside class="side-panel">
    <header class="panel-head">
      <div>
        <h2>工具箱</h2>
        <p>底图 · 服务 · 绘制 · 查询 · 分析</p>
      </div>
      <span class="panel-badge">DEMO</span>
    </header>

    <nav class="panel-tabs" aria-label="功能面板">
      <button
        v-for="tab in tabs"
        :key="tab.id"
        type="button"
        class="panel-tab"
        :class="{ 'is-active': activeTab === tab.id }"
        @click="activeTab = tab.id"
      >
        {{ tab.label }}
      </button>
    </nav>

    <div class="panel-body">
      <component :is="currentComponent" />
    </div>
  </aside>
</template>
