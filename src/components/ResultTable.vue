<script setup lang="ts">
import { computed } from 'vue'
import { formatValue } from '../utils/geo'

const props = defineProps<{
  data: Record<string, unknown>
}>()

const entries = computed(() => Object.entries(props.data || {}))
</script>

<template>
  <div class="result-table-wrap">
    <table v-if="entries.length" class="result-table">
      <tbody>
        <tr v-for="[key, value] in entries" :key="key">
          <th>{{ key }}</th>
          <td>{{ formatValue(value) }}</td>
        </tr>
      </tbody>
    </table>
    <p v-else class="empty-text">无属性字段</p>
  </div>
</template>
