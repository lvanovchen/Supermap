<script setup lang="ts">
import { ref } from 'vue'
import { appConfig } from '../../config/appConfig'
import {
  addImageryService,
  addMvtService,
  addSceneService,
  baseBusy,
  baseMapKind,
  flyToLayer,
  layerBusy,
  layers,
  removeLayer,
  switchBaseMap,
  toggleLayer,
  type LayerKind,
} from '../../composables/useLayers'

const imageryUrl = ref(appConfig.mapService)
const mvtUrl = ref(appConfig.mvtService)
const sceneUrl = ref(appConfig.sceneService)

const kindLabels: Record<LayerKind, string> = {
  basemap: '底图',
  imagery: '影像服务',
  mvt: 'MVT 矢量瓦片',
  s3m: 'S3M 三维',
  geojson: 'GeoJSON',
  custom: '自定义',
}
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>底图</h3>
      <span class="section-note">二维 / 三维通用</span>
    </div>

    <div class="segmented">
      <button
        type="button"
        :class="{ 'is-active': baseMapKind === 'iserver' }"
        :disabled="baseBusy"
        @click="switchBaseMap('iserver', imageryUrl)"
      >
        iServer
      </button>
      <button
        type="button"
        :class="{ 'is-active': baseMapKind === 'none' }"
        :disabled="baseBusy"
        @click="switchBaseMap('none')"
      >
        无底图
      </button>
    </div>
    <p v-if="baseBusy" class="inline-status">正在切换底图...</p>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>加载服务</h3>
      <span v-if="layerBusy" class="inline-status">加载中...</span>
    </div>

    <label class="field">
      <span>iServer 地图服务</span>
      <input v-model="imageryUrl" type="url" placeholder="https://.../rest/maps/..." />
    </label>
    <button
      type="button"
      class="btn btn-primary btn-block"
      :disabled="layerBusy"
      @click="addImageryService(imageryUrl)"
    >
      叠加地图服务
    </button>

    <label class="field">
      <span>MVT 矢量瓦片</span>
      <input v-model="mvtUrl" type="url" placeholder="https://.../rest/maps/..." />
    </label>
    <button
      type="button"
      class="btn btn-block"
      :disabled="layerBusy || !mvtUrl"
      @click="addMvtService(mvtUrl)"
    >
      加载 MVT
    </button>

    <label class="field">
      <span>三维场景服务</span>
      <input v-model="sceneUrl" type="url" placeholder="https://.../rest/realspace" />
    </label>
    <button
      type="button"
      class="btn btn-block"
      :disabled="layerBusy || !sceneUrl"
      @click="addSceneService(sceneUrl)"
    >
      加载三维场景
    </button>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>图层</h3>
      <span class="section-note">{{ layers.length }} 个</span>
    </div>

    <div v-if="layers.length === 0" class="empty-state">暂无图层</div>

    <div v-for="layer in layers" :key="layer.id" class="layer-row">
      <div class="layer-main">
        <span class="layer-dot" :class="`layer-dot--${layer.kind}`"></span>
        <div class="layer-info">
          <strong>{{ layer.name }}</strong>
          <small>
            {{ kindLabels[layer.kind] }}
            <span v-if="layer.error" class="text-error"> · {{ layer.error }}</span>
          </small>
        </div>
      </div>
      <div class="layer-actions">
        <button type="button" @click="toggleLayer(layer.id)">
          {{ layer.visible ? '隐藏' : '显示' }}
        </button>
        <button type="button" @click="flyToLayer(layer.id)">定位</button>
        <button
          v-if="layer.removable"
          type="button"
          class="text-danger"
          @click="removeLayer(layer.id)"
        >
          移除
        </button>
      </div>
    </div>
  </section>
</template>
