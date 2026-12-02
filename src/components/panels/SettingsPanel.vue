<script setup lang="ts">
import { reactive } from 'vue'
import {
  appConfig,
  resetConfig,
  saveConfig,
  type AppConfigState,
} from '../../config/appConfig'
import { pushToast } from '../../composables/useToast'

const draft = reactive<AppConfigState>({
  ...appConfig,
  initialView: { ...appConfig.initialView },
})

function save(): void {
  const saved = saveConfig({
    ...draft,
    initialView: { ...appConfig.initialView },
  })
  Object.assign(appConfig, saved)
  Object.assign(draft, saved, { initialView: { ...saved.initialView } })
  pushToast('配置已保存；地图/场景服务下次加载生效，地形修改需刷新页面', 'success', 6000)
}

function reset(): void {
  const next = resetConfig()
  Object.assign(appConfig, next)
  Object.assign(draft, next, { initialView: { ...next.initialView } })
  pushToast('已恢复默认配置', 'success')
}
</script>

<template>
  <section class="panel-section">
    <div class="section-head">
      <h3>服务配置</h3>
      <span class="section-note">保存到 localStorage</span>
    </div>

    <label class="field">
      <span>iServer 根地址</span>
      <input v-model="draft.iserverBase" type="url" />
    </label>

    <label class="field">
      <span>默认底图（VITE_BASEMAP_SERVICE）</span>
      <input v-model="draft.basemapService" type="url" />
    </label>

    <label class="field">
      <span>地图服务（VITE_MAP_SERVICE，初始化定位到其范围）</span>
      <input v-model="draft.mapService" type="url" />
    </label>

    <label class="field">
      <span>数据服务（要素上图）</span>
      <input v-model="draft.dataService" type="url" placeholder="https://.../rest/data" />
    </label>

    <label class="field">
      <span>MVT 矢量瓦片服务</span>
      <input v-model="draft.mvtService" type="url" placeholder="可选" />
    </label>

    <label class="field">
      <span>三维场景服务</span>
      <input v-model="draft.sceneService" type="url" placeholder="https://.../rest/realspace" />
    </label>

    <label class="field">
      <span>地形服务</span>
      <input v-model="draft.terrainService" type="url" placeholder="可选，填写后刷新页面" />
    </label>

    <div class="button-row">
      <button type="button" class="btn btn-primary" @click="save">保存配置</button>
      <button type="button" class="btn" @click="reset">恢复默认</button>
    </div>

    <p class="hint">
      底图/服务地址可在图层面板直接加载；此处保存后会作为下一次加载的默认值。地形服务在
      Viewer 初始化时创建，修改后需要刷新页面。
    </p>
  </section>

  <section class="panel-section">
    <div class="section-head">
      <h3>运行信息</h3>
    </div>
    <dl class="info-list">
      <div><dt>渲染库</dt><dd>SuperMap ClientX</dd></div>
      <div><dt>二维模式</dt><dd>SCENE2D</dd></div>
      <div><dt>三维模式</dt><dd>SCENE3D</dd></div>
      <div><dt>平面模式</dt><dd>COLUMBUS_VIEW</dd></div>
    </dl>
  </section>
</template>
