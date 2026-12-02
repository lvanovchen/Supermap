<script setup lang="ts">
import { activeTool, activateTool } from '../../clientx/interaction'
import ResultTable from '../ResultTable.vue'
import {
  clearQueryResults,
  queryBusy,
  queryMode,
  queryResults,
  selectResult,
  selectedResultIndex,
} from '../../composables/useQuery'

const sourceLabels: Record<string, string> = {
  entity: '实体',
  s3m: 'S3M',
  '3dtiles': '3D Tiles',
  mvt: 'MVT',
}
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>点击查询</h3>
      <span class="section-note">Entity / S3M / 3D Tiles / MVT</span>
    </div>

    <button
      type="button"
      class="btn btn-block"
      :class="{ 'btn-primary': activeTool === 'query' }"
      @click="activateTool('query')"
    >
      {{ queryMode ? '退出查询模式' : '开始点击查询' }}
    </button>
    <p v-if="queryBusy" class="inline-status">正在查询...</p>

    <div class="button-row">
      <button type="button" class="btn" :disabled="queryResults.length === 0" @click="clearQueryResults">
        清空结果
      </button>
      <span class="section-note">最近 {{ queryResults.length }} 条</span>
    </div>

    <div v-if="queryResults.length === 0" class="empty-state">点击地图上的要素查看属性</div>

    <div v-for="(result, index) in queryResults" :key="`${result.source}-${index}`" class="query-card">
      <button type="button" class="query-card__head" @click="selectResult(index)">
        <span class="source-badge">{{ sourceLabels[result.source] || result.source }}</span>
        <strong>{{ result.title }}</strong>
      </button>
      <div v-if="selectedResultIndex === index" class="query-card__body">
        <ResultTable :data="result.properties" />
      </div>
    </div>
  </section>
</template>
