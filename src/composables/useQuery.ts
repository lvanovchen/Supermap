/**
 * 查询能力：地图点选查询、结果列表与高亮。
 * 依赖 clientx/pick 的多源拾取能力。
 */
import { ref, shallowRef } from 'vue'
import { describeError, getClientX } from '../clientx/runtime'
import { viewer, ready } from '../clientx/viewerStore'
import {
  createSinglePicker,
  registerTool,
  type SinglePicker,
} from '../clientx/interaction'
import {
  clearHighlight,
  highlightHit,
  pickAt,
  type QueryHit,
} from '../clientx/pick'
import { mvtLayer } from './useLayers'
import { pushToast } from './useToast'

export const queryMode = ref(false)
export const queryBusy = ref(false)
export const queryResults = shallowRef<QueryHit[]>([])
export const selectedResultIndex = ref(0)

let picker: SinglePicker | null = null
let registered = false

/** 创建单点拾取器；查询模式保持开启时，每次查询结束会重新创建一个。 */
function startPicker(): void {
  if (!viewer.value) return
  picker?.destroy()
  picker = createSinglePicker(viewer.value, {
    onPick: (_point, screenPosition) => {
      void runQuery(screenPosition)
    },
  })
}

/**
 * 在指定屏幕位置执行查询：调用 pickAt 多源拾取，命中后写入结果列表（最多 20 条）、
 * 高亮要素并提示；未命中时提示用户。查询模式下会自动重启拾取器。
 */
async function runQuery(screenPosition: any): Promise<void> {
  if (!viewer.value) return
  queryBusy.value = true
  try {
    const C = getClientX()
    const hit = await pickAt(viewer.value, screenPosition, mvtLayer.value)

    if (!hit) {
      pushToast('该位置未查询到要素', 'warning', 2200)
      return
    }

    queryResults.value = [hit, ...queryResults.value].slice(0, 20)
    selectedResultIndex.value = 0
    highlightHit(C, viewer.value, hit)
    pushToast(`已查询到 ${hit.source.toUpperCase()} 要素`, 'success', 1800)
  } catch (error) {
    pushToast(`查询失败：${describeError(error)}`, 'error', 5000)
  } finally {
    queryBusy.value = false
    if (queryMode.value) startPicker()
  }
}

/**
 * 选中某条查询结果：重新高亮，并把相机飞到该要素或经纬度位置。
 */
export function selectResult(index: number): void {
  const hit = queryResults.value[index]
  if (!hit || !viewer.value) return
  selectedResultIndex.value = index
  const C = getClientX()
  highlightHit(C, viewer.value, hit)
  try {
    if (hit.entity) viewer.value.flyTo(hit.entity, { duration: 1.2 })
    else if (hit.lon !== undefined && hit.lat !== undefined) {
      viewer.value.camera.flyTo({
        destination: C.Cartesian3.fromDegrees(hit.lon, hit.lat, 2_000),
        duration: 1.2,
      })
    }
  } catch {
    /* noop */
  }
}

/** 清空查询结果列表与选中索引，同时清除场景高亮。 */
export function clearQueryResults(): void {
  queryResults.value = []
  selectedResultIndex.value = 0
  if (viewer.value) clearHighlight(getClientX(), viewer.value)
}

/** 把「查询」工具注册到全局工具表（仅执行一次）。 */
export function registerQueryTools(): void {
  if (registered) return
  registered = true

  registerTool('query', {
    start: () => {
      if (!ready.value || !viewer.value) {
        pushToast('地图尚未初始化', 'warning')
        return
      }
      queryMode.value = true
      startPicker()
    },
    stop: () => {
      queryMode.value = false
      picker?.destroy()
      picker = null
      if (viewer.value) clearHighlight(getClientX(), viewer.value)
    },
  })
}
