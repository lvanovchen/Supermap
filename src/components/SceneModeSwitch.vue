<script setup lang="ts">
import { ready, sceneMode, setSceneMode, type SceneMode } from '../clientx/viewerStore'

const modes: Array<{ id: SceneMode; label: string }> = [
  { id: '3D', label: '三维' },
  { id: '2D', label: '二维' },
  { id: 'CV', label: '平面' },
]
</script>

<template>
  <div class="scene-switch" role="group" aria-label="场景模式">
    <button
      v-for="mode in modes"
      :key="mode.id"
      type="button"
      class="scene-switch__item"
      :class="{ 'is-active': sceneMode === mode.id }"
      :disabled="!ready"
      @click="setSceneMode(mode.id)"
    >
      {{ mode.label }}
    </button>
  </div>
</template>
