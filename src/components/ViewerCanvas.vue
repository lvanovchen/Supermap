<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { destroyViewer, initError, initViewer } from '../clientx/viewerStore'
import { deactivateTool } from '../clientx/interaction'
import { initLayers } from '../composables/useLayers'
import { registerDrawingTools } from '../composables/useDrawing'
import { registerMeasureTools } from '../composables/useMeasure'
import { registerQueryTools } from '../composables/useQuery'
import { registerAnalysisTools } from '../composables/useAnalysis'
import { pushToast } from '../composables/useToast'
import { describeError } from '../clientx/runtime'

const container = ref<HTMLElement | null>(null)

onMounted(async () => {
  if (!container.value) return
  try {
    await initViewer(container.value)
    registerDrawingTools()
    registerMeasureTools()
    registerQueryTools()
    registerAnalysisTools()
    await initLayers()
  } catch (error) {
    initError.value = describeError(error)
    pushToast(`初始化失败：${initError.value}`, 'error', 8000)
  }
})

onBeforeUnmount(() => {
  deactivateTool()
  destroyViewer()
})
</script>

<template>
  <div ref="container" class="viewer-container"></div>
</template>
