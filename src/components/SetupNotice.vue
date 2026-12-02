<script setup lang="ts">
defineProps<{
  webgl: boolean
}>()

function reload(): void {
  window.location.reload()
}
</script>

<template>
  <main class="setup-page">
    <section class="setup-card">
      <div class="setup-brand">
        <span class="brand-mark">SM</span>
        <div>
          <h1>SuperMap ClientX 二三维 Demo</h1>
          <p>Vue 3 + Vite + TypeScript</p>
        </div>
      </div>

      <div class="setup-alert" :class="{ 'setup-alert--error': !webgl }">
        <strong>{{ webgl ? '渲染环境初始化失败' : '当前浏览器不支持 WebGL' }}</strong>
        <p v-if="webgl">
          ClientX 通过 npm 安装。请确认依赖与 Vite 插件配置正确，然后重启开发服务器。
        </p>
        <p v-else>
          请启用浏览器硬件加速，或更换支持 WebGL / WebGPU 的浏览器后重新打开页面。
        </p>
      </div>

      <template v-if="webgl">
        <ol class="setup-steps">
          <li><span>1</span>安装依赖 <code>npm install</code></li>
          <li><span>2</span>确认 <code>@supermapgis/clientx</code> 已安装</li>
          <li><span>3</span>确认 Vite 已启用 <code>vite-plugin-loadsdk</code></li>
          <li><span>4</span>重启开发服务器</li>
        </ol>

        <pre class="setup-tree">npm install @supermapgis/clientx
npm install -D @supermapgis/vite-plugin-loadsdk

// vite.config.tsq
plugins: [
  vue(),
  SuperMapLoadSDKVitePlugin({ target: 'clientx' })
]</pre>

        <div class="setup-actions">
          <button class="btn btn-primary" type="button" @click="reload">重新加载</button>
          <code>npm run dev</code>
        </div>
      </template>

      <div v-else class="setup-actions">
        <button class="btn btn-primary" type="button" @click="reload">重新检测</button>
      </div>
    </section>
  </main>
</template>
