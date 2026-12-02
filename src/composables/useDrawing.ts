/**
 * 绘制能力：点 / 线 / 面绘制。
 * 负责采集节点、实时预览、成品落图、要素列表维护与 GeoJSON 导出，
 * 并向全局工具表注册绘制工具。
 */
import { computed, ref, shallowRef } from 'vue'
import { describeError, getClientX } from '../clientx/runtime'
import { viewer, ready } from '../clientx/viewerStore'
import {
  activeTool,
  createCollector,
  createSinglePicker,
  registerTool,
  type Collector,
  type SinglePicker,
} from '../clientx/interaction'
import { COLORS, DATA_SOURCE_NAMES, TOOL_TIPS, makeColor } from '../clientx/constants'
import type { PickedPoint } from '../clientx/coords'
import { closeRing } from '../utils/geo'
import { downloadText } from '../utils/download'
import { pushToast } from './useToast'

export type DrawMode = 'point' | 'line' | 'polygon'
export type DrawGeometryType = 'Point' | 'LineString' | 'Polygon'

export interface DrawnFeature {
  id: string
  name: string
  type: DrawGeometryType
  coordinates: Array<[number, number, number]>
  createdAt: number
  entities?: any[]
}

export const drawMode = ref<DrawMode | null>(null)
export const drawingTip = ref('')
export const drawnFeatures = shallowRef<DrawnFeature[]>([])
export const drawnDataSource = shallowRef<any>(null)
export const lastDrawing = computed(
  () => drawnFeatures.value[drawnFeatures.value.length - 1] || null,
)

let collector: Collector | null = null
let picker: SinglePicker | null = null
let previewLine: any = null
let previewPolygon: any = null
let currentPoints: PickedPoint[] = []
let currentVertices: any[] = []
let sequence = 0
let registered = false

/** 绘制模式 → 全局工具 id 的映射。 */
function toolIdForMode(mode: DrawMode): 'draw-point' | 'draw-line' | 'draw-polygon' {
  if (mode === 'point') return 'draw-point'
  if (mode === 'line') return 'draw-line'
  return 'draw-polygon'
}

/**
 * 获取绘制专用数据源，不存在则创建并挂到 Viewer。
 * 所有绘制要素集中管理，便于移除单个或整体清空。
 */
function ensureDataSource(): any {
  if (drawnDataSource.value) return drawnDataSource.value
  const C = getClientX()
  const ds = new C.CustomDataSource(DATA_SOURCE_NAMES.drawn)
  viewer.value.dataSources.add(ds)
  drawnDataSource.value = ds
  return ds
}

/** 创建一条隐藏的折线实体，绘制过程中实时更新作为预览。 */
function createPreviewLine(): any {
  if (!drawnDataSource.value) return null
  const C = getClientX()
  const color = makeColor(C, COLORS.line)
  return drawnDataSource.value.entities.add({
    show: false,
    polyline: {
      positions: [],
      width: 2,
      material: color.withAlpha(0.75),
      clampToGround: true,
      arcType: C.ArcType.GEODESIC,
    },
  })
}

/**
 * 根据已落点 + 当前鼠标位置刷新预览。
 * 线模式只画折线；面模式在 ≥3 点时额外画半透明闭合面。
 */
function updatePreview(hover: PickedPoint | null): void {
  if (!drawnDataSource.value) return
  const C = getClientX()
  const mode = drawMode.value

  const points = currentPoints.map((point) => point.cartesian)
  const previewPoints = hover ? [...points, hover.cartesian] : points

  if (previewLine) {
    previewLine.show = previewPoints.length >= 2
    previewLine.polyline.positions = previewPoints
  }

  if (mode !== 'polygon') {
    if (previewPolygon) {
      drawnDataSource.value.entities.remove(previewPolygon)
      previewPolygon = null
    }
    return
  }

  if (previewPoints.length < 3) {
    if (previewPolygon) {
      drawnDataSource.value.entities.remove(previewPolygon)
      previewPolygon = null
    }
    return
  }

  if (!previewPolygon) {
    const color = makeColor(C, COLORS.polygon)
    previewPolygon = drawnDataSource.value.entities.add({
      polygon: {
        hierarchy: new C.PolygonHierarchy(previewPoints),
        material: color.withAlpha(0.25),
        outline: true,
        outlineColor: color.withAlpha(0.9),
        perPositionHeight: false,
      },
    })
  } else {
    previewPolygon.polygon.hierarchy = new C.PolygonHierarchy(previewPoints)
  }
}

/** 在落点处画节点标记，并记录以便取消时删除。 */
function addVertex(point: PickedPoint): void {
  if (!drawnDataSource.value) return
  const C = getClientX()
  const entity = drawnDataSource.value.entities.add({
    position: point.cartesian,
    point: {
      pixelSize: 8,
      color: makeColor(C, COLORS.point),
      outlineColor: makeColor(C, [0.05, 0.08, 0.12, 1]),
      outlineWidth: 2,
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  })
  currentVertices.push(entity)
}

/**
 * 点模式收尾：直接创建带名称标签的点实体，并登记到要素列表。
 * 不经过采集器，因为点只需一次点击。
 */
function addPointEntity(point: PickedPoint): void {
  const ds = ensureDataSource()
  const C = getClientX()
  sequence += 1
  const name = `点 ${sequence}`

  const entity = ds.entities.add({
    id: `drawn-point-${Date.now()}-${sequence}`,
    name,
    position: point.cartesian,
    point: {
      pixelSize: 12,
      color: makeColor(C, COLORS.point),
      outlineColor: makeColor(C, [0.05, 0.08, 0.12, 1]),
      outlineWidth: 2,
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
    label: {
      text: name,
      font: '12px "Microsoft YaHei", sans-serif',
      fillColor: makeColor(C, COLORS.labelText),
      showBackground: true,
      backgroundColor: makeColor(C, COLORS.labelBg),
      backgroundPadding: new C.Cartesian2(6, 4),
      pixelOffset: new C.Cartesian2(0, -22),
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  })

  const feature: DrawnFeature = {
    id: entity.id,
    name,
    type: 'Point',
    coordinates: [[point.lon, point.lat, point.height]],
    createdAt: Date.now(),
    entities: [entity],
  }
  drawnFeatures.value = [...drawnFeatures.value, feature]
  pushToast(`${name} 已添加`, 'success', 1800)
}

/**
 * 线 / 面模式收尾：按模式创建折线或面实体，
 * 连同节点标记一起登记到要素列表，供移除和导出使用。
 */
function addFinalShape(points: PickedPoint[]): void {
  const ds = ensureDataSource()
  const C = getClientX()
  const mode = drawMode.value
  if (!mode || mode === 'point') return

  sequence += 1
  const isLine = mode === 'line'
  const name = isLine ? `线 ${sequence}` : `面 ${sequence}`
  const positions = points.map((point) => point.cartesian)
  const coordinates = points.map(
    (point) => [point.lon, point.lat, point.height] as [number, number, number],
  )

  const color = makeColor(C, isLine ? COLORS.line : COLORS.polygon)
  const entity = ds.entities.add(
    isLine
      ? {
          id: `drawn-line-${Date.now()}-${sequence}`,
          name,
          polyline: {
            positions,
            width: 4,
            material: color,
            clampToGround: true,
            arcType: C.ArcType.GEODESIC,
          },
        }
      : {
          id: `drawn-polygon-${Date.now()}-${sequence}`,
          name,
          polygon: {
            hierarchy: new C.PolygonHierarchy(positions),
            material: color.withAlpha(0.35),
            outline: true,
            outlineColor: color,
            perPositionHeight: false,
          },
        },
  )

  const feature: DrawnFeature = {
    id: entity.id,
    name,
    type: isLine ? 'LineString' : 'Polygon',
    coordinates,
    createdAt: Date.now(),
    entities: [...currentVertices, entity],
  }
  drawnFeatures.value = [...drawnFeatures.value, feature]
  pushToast(`${name} 已绘制`, 'success', 1800)
}

/** 只删除折线 / 面预览实体，保留已落节点。 */
function clearPreviewOnly(): void {
  if (!drawnDataSource.value) return
  if (previewLine) {
    try {
      drawnDataSource.value.entities.remove(previewLine)
    } catch {
      /* noop */
    }
    previewLine = null
  }
  if (previewPolygon) {
    try {
      drawnDataSource.value.entities.remove(previewPolygon)
    } catch {
      /* noop */
    }
    previewPolygon = null
  }
}

/**
 * 复位本轮采集状态。
 * removeVertices 为 true 时连同节点标记一起删除（取消场景），false 时保留成品图形。
 */
function resetCurrent(removeVertices: boolean): void {
  clearPreviewOnly()
  if (removeVertices && drawnDataSource.value) {
    currentVertices.forEach((entity) => {
      try {
        drawnDataSource.value.entities.remove(entity)
      } catch {
        /* noop */
      }
    })
  }
  currentVertices = []
  currentPoints = []
}

/**
 * 创建绘制采集器并绑定回调。
 * 结束后若工具仍激活会自动开始下一轮，支持连续绘制。
 */
function beginCollector(): void {
  const mode = drawMode.value
  if (!mode || mode === 'point' || !viewer.value) return

  collector?.destroy()
  resetCurrent(true)
  previewLine = createPreviewLine()

  const toolId = toolIdForMode(mode)
  const minPoints = mode === 'line' ? 2 : 3

  collector = createCollector(viewer.value, {
    minPoints,
    onAdd: (_point, points) => {
      currentPoints = points
      addVertex(_point)
      updatePreview(null)
    },
    onMove: (point, points) => {
      currentPoints = points
      updatePreview(point)
    },
    onFinish: (points) => {
      try {
        addFinalShape(points)
      } catch (error) {
        pushToast(`绘制失败：${describeError(error)}`, 'error')
      }
      resetCurrent(false)
      if (activeTool.value === toolId) beginCollector()
    },
    onCancel: () => {
      resetCurrent(true)
      if (activeTool.value === toolId) {
        previewLine = createPreviewLine()
      }
    },
    onInvalid: () => {
      pushToast(`至少需要 ${minPoints} 个节点才能完成`, 'warning')
    },
  })
}

/** 点模式：单点拾取器，拾到一个点后若工具仍激活则继续等待下一个点。 */
function startPointPicker(): void {
  if (!viewer.value) return
  const toolId: 'draw-point' = 'draw-point'
  picker?.destroy()
  picker = createSinglePicker(viewer.value, {
    onPick: (point) => {
      try {
        addPointEntity(point)
      } catch (error) {
        pushToast(`绘制失败：${describeError(error)}`, 'error')
      }
      if (activeTool.value === toolId) startPointPicker()
    },
  })
}

/** 进入指定绘制模式，重置上一轮状态并按模式选择采集器或单点拾取。 */
function start(mode: DrawMode): void {
  if (!ready.value || !viewer.value) {
    pushToast('地图尚未初始化', 'warning')
    return
  }

  stopCurrent()
  ensureDataSource()
  drawMode.value = mode
  drawingTip.value = TOOL_TIPS[toolIdForMode(mode)] || ''

  if (mode === 'point') startPointPicker()
  else beginCollector()
}

/** 停止当前绘制，销毁采集器 / 拾取器并清掉未完成的临时图形。 */
function stopCurrent(): void {
  collector?.destroy()
  collector = null
  picker?.destroy()
  picker = null
  resetCurrent(true)
  drawMode.value = null
  drawingTip.value = ''
}

/** 清空所有绘制要素与序号；若绘制工具仍激活则继续新一轮。 */
export function clearDrawings(): void {
  if (drawnDataSource.value) {
    drawnDataSource.value.entities.removeAll()
  }
  drawnFeatures.value = []
  sequence = 0
  resetCurrent(true)
  if (activeTool.value === 'draw-line' || activeTool.value === 'draw-polygon') {
    beginCollector()
  }
  pushToast('已清空绘制要素', 'success')
}

/** 按 id 删除单个绘制要素（连同其节点标记）。 */
export function removeDrawing(id: string): void {
  const feature = drawnFeatures.value.find((item) => item.id === id)
  if (!feature) return
  feature.entities?.forEach((entity) => {
    try {
      drawnDataSource.value?.entities.remove(entity)
    } catch {
      /* noop */
    }
  })
  drawnFeatures.value = drawnFeatures.value.filter((item) => item.id !== id)
}

/**
 * 把所有绘制要素导出为 GeoJSON FeatureCollection 并触发下载。
 * 面会先补闭合环；无要素时给出警告提示。
 */
export function exportDrawings(): void {
  if (drawnFeatures.value.length === 0) {
    pushToast('暂无可导出的绘制要素', 'warning')
    return
  }

  const features = drawnFeatures.value.map((feature) => {
    let geometry: any
    if (feature.type === 'Point') {
      geometry = { type: 'Point', coordinates: feature.coordinates[0] }
    } else if (feature.type === 'LineString') {
      geometry = { type: 'LineString', coordinates: feature.coordinates }
    } else {
      const ring = closeRing(feature.coordinates.map(([lon, lat]) => [lon, lat]))
      geometry = { type: 'Polygon', coordinates: [ring] }
    }

    return {
      type: 'Feature',
      id: feature.id,
      geometry,
      properties: {
        name: feature.name,
        type: feature.type,
        createdAt: new Date(feature.createdAt).toISOString(),
      },
    }
  })

  const content = JSON.stringify(
    {
      type: 'FeatureCollection',
      name: 'clientx-drawings',
      features,
    },
    null,
    2,
  )
  downloadText(`clientx-drawings-${Date.now()}.geojson`, content)
  pushToast('GeoJSON 已导出', 'success')
}

/** 把点 / 线 / 面三个绘制工具注册到全局工具表（仅执行一次）。 */
export function registerDrawingTools(): void {
  if (registered) return
  registered = true

  registerTool('draw-point', { start: () => start('point'), stop: stopCurrent })
  registerTool('draw-line', { start: () => start('line'), stop: stopCurrent })
  registerTool('draw-polygon', { start: () => start('polygon'), stop: stopCurrent })
}
