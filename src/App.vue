<script setup lang="ts">
import { ref } from 'vue'
import ViewerCanvas from './components/ViewerCanvas.vue'
import SidePanel from './components/SidePanel.vue'
import SceneModeSwitch from './components/SceneModeSwitch.vue'
import StatusBar from './components/StatusBar.vue'
import ToastHost from './components/ToastHost.vue'
import SetupNotice from './components/SetupNotice.vue'
import { goHome, initError, ready } from './clientx/viewerStore'
import { hasWebGL, isClientXReady } from './clientx/runtime'

const clientxReady = ref(isClientXReady())
const webglOk = ref(hasWebGL())

function reload(): void {
  window.location.reload()
}
</script>

<template>
  <SetupNotice v-if="!clientxReady || !webglOk" :webgl="webglOk" />

  <div v-else class="app-shell">
    <ViewerCanvas />

    <header class="topbar">
      <div class="brand">
        <span class="brand-mark">SM</span>
        <div>
          <strong>ClientX</strong>
          <small>二三维 GIS Demo</small>
        </div>
      </div>

      <SceneModeSwitch />

      <div class="topbar-right">
        <StatusBar />
        <button type="button" class="icon-btn" :disabled="!ready" @click="goHome">
          初始视角
        </button>
      </div>
    </header>

    <SidePanel v-if="ready" />

    <div v-if="!ready && !initError" class="boot-screen">
      <span class="spinner"></span>
      <p>正在初始化 ClientX...</p>
    </div>

    <div v-if="initError" class="boot-screen boot-screen--error">
      <h2>初始化失败</h2>
      <p>{{ initError }}</p>
      <button type="button" class="btn btn-primary" @click="reload">重试</button>
    </div>

    <ToastHost />
  </div>
</template>
