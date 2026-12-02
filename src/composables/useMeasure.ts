/**
 * 测量能力：距离测量与面积测量。
 * 负责采集节点、实时预览、结果落图与历史记录维护，并向全局工具表注册工具。
 */
import { ref, shallowRef } from 'vue'
import { describeError, getClientX } from '../clientx/runtime'
import { viewer, ready } from '../clientx/viewerStore'
import {
  activeTool,
  createCollector,
  registerTool,
  type Collector,
} from '../clientx/interaction'
import { COLORS, DATA_SOURCE_NAMES, TOOL_TIPS, makeColor } from '../clientx/constants'
import type { PickedPoint } from '../clientx/coords'
import { areaFromLonLat, centroidLonLat, formatArea, formatDistance } from '../utils/geo'
import { pushToast } from './useToast'

export type MeasureMode = 'distance' | 'area'

export interface MeasureItem {
  id: string
  type: MeasureMode
  text: string
  value: number
  createdAt: number
  entities?: any[]
}

export const measureMode = ref<MeasureMode | null>(null)
export const measureTip = ref('')
export const measureResult = ref('')
export const measurements = shallowRef<MeasureItem[]>([])
export const measureDataSource = shallowRef<any>(null)

let collector: Collector | null = null
let previewLine: any = null
let previewPolygon: any = null
let currentPoints: PickedPoint[] = []
let currentVertices: any[] = []
let sequence = 0
let registered = false

/**
 * 获取测量专用数据源，不存在则创建并挂到 Viewer。
 * 所有测量图形集中在这里，便于一键清空。
 */
function ensureDataSource(): any {
  if (measureDataSource.value) return measureDataSource.value
  const C = getClientX()
  const ds = new C.CustomDataSource(DATA_SOURCE_NAMES.measure)
  viewer.value.dataSources.add(ds)
  measureDataSource.value = ds
  return ds
}

/** 创建一条隐藏的折线实体，鼠标移动时实时更新作为预览。 */
function createPreviewLine(): any {
  if (!measureDataSource.value) return null
  const C = getClientX()
  const color = makeColor(C, COLORS.measure)
  return measureDataSource.value.entities.add({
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
 * 根据已落点 + 当前鼠标位置刷新预览图形。
 * 距离模式只画折线；面积模式在 ≥3 点时额外画闭合面。
 */
function updatePreview(hover: PickedPoint | null): void {
  if (!measureDataSource.value) return
  const C = getClientX()
  const positions = currentPoints.map((point) => point.cartesian)
  const previewPositions = hover ? [...positions, hover.cartesian] : positions

  if (previewLine) {
    previewLine.show = previewPositions.length >= 2
    previewLine.polyline.positions = previewPositions
  }

  if (measureMode.value !== 'area') return

  if (previewPositions.length < 3) {
    if (previewPolygon) {
      measureDataSource.value.entities.remove(previewPolygon)
      previewPolygon = null
    }
    return
  }

  if (!previewPolygon) {
    const color = makeColor(C, COLORS.measure)
    previewPolygon = measureDataSource.value.entities.add({
      polygon: {
        hierarchy: new C.PolygonHierarchy(previewPositions),
        material: color.withAlpha(0.2),
        outline: true,
        outlineColor: color.withAlpha(0.9),
        perPositionHeight: false,
      },
    })
  } else {
    previewPolygon.polygon.hierarchy = new C.PolygonHierarchy(previewPositions)
  }
}

/** 在落点处画一个小圆点作为节点标记，并记录以便取消时删除。 */
function addVertex(point: PickedPoint): void {
  if (!measureDataSource.value) return
  const C = getClientX()
  const entity = measureDataSource.value.entities.add({
    position: point.cartesian,
    point: {
      pixelSize: 8,
      color: makeColor(C, COLORS.measure),
      outlineColor: makeColor(C, [0.03, 0.07, 0.13, 1]),
      outlineWidth: 2,
      heightReference: C.HeightReference.CLAMP_TO_GROUND,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  })
  currentVertices.push(entity)
}

/** 添加带背景框的文字标签（显示测量结果）。 */
function addLabel(position: any, text: string): any {
  if (!measureDataSource.value) return null
  const C = getClientX()
  return measureDataSource.value.entities.add({
    position,
    label: {
      text,
      font: 'bold 13px "Microsoft YaHei", sans-serif',
      fillColor: makeColor(C, COLORS.labelText),
      showBackground: true,
      backgroundColor: makeColor(C, COLORS.labelBg),
      backgroundPadding: new C.Cartesian2(8, 5),
      horizontalOrigin: C.HorizontalOrigin.CENTER,
      verticalOrigin: C.VerticalOrigin.BOTTOM,
      pixelOffset: new C.Cartesian2(0, -8),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    },
  })
}

/** 计算两点间椭球面测地线距离（米），失败返回 0。 */
function distanceBetween(C: any, start: any, end: any): number {
  try {
    const a = C.Cartographic.fromCartesian(start)
    const b = C.Cartographic.fromCartesian(end)
    if (!a || !b) return 0
    return new C.EllipsoidGeodesic(a, b, C.Ellipsoid.WGS84).surfaceDistance
  } catch {
    return 0
  }
}

/**
 * 收尾距离测量：累加各段测地线距离，落地折线 + 结果标签，
 * 并追加到 measurements 记录列表。
 */
function finishDistance(points: PickedPoint[]): void {
  const C = getClientX()
  const ds = ensureDataSource()
  const positions = points.map((point) => point.cartesian)

  let total = 0
  for (let i = 1; i < positions.length; i += 1) {
    total += distanceBetween(C, positions[i - 1], positions[i])
  }

  const text = `总距离 ${formatDistance(total)}`
  const line = ds.entities.add({
    polyline: {
      positions,
      width: 4,
      material: makeColor(C, COLORS.measure),
      clampToGround: true,
      arcType: C.ArcType.GEODESIC,
    },
  })
  const label = addLabel(positions[positions.length - 1], text)
  const entities = [...currentVertices, line, label].filter(Boolean)

  const item: MeasureItem = {
    id: `distance-${Date.now()}-${++sequence}`,
    type: 'distance',
    text,
    value: total,
    createdAt: Date.now(),
    entities,
  }
  measurements.value = [...measurements.value, item]
  measureResult.value = text
}

/**
 * 收尾面积测量：按经纬度多边形计算面积（平方米），
 * 在质心处贴结果标签，并追加到 measurements 记录列表。
 */
function finishArea(points: PickedPoint[]): void {
  const C = getClientX()
  const ds = ensureDataSource()
  const positions = points.map((point) => point.cartesian)
  const lonLat = points.map((point) => [point.lon, point.lat] as [number, number])
  const area = areaFromLonLat(lonLat)
  const text = `总面积 ${formatArea(area)}`
  const center = centroidLonLat(points.map((point) => ({ lon: point.lon, lat: point.lat })))
  const height = Math.max(...points.map((point) => point.height), 0)

  const polygon = ds.entities.add({
    polygon: {
      hierarchy: new C.PolygonHierarchy(positions),
      material: makeColor(C, COLORS.measure).withAlpha(0.3),
      outline: true,
      outlineColor: makeColor(C, COLORS.measure),
      perPositionHeight: false,
    },
  })
  const label = addLabel(C.Cartesian3.fromDegrees(center.lon, center.lat, height), text)
  const entities = [...currentVertices, polygon, label].filter(Boolean)

  const item: MeasureItem = {
    id: `area-${Date.now()}-${++sequence}`,
    type: 'area',
    text,
    value: area,
    createdAt: Date.now(),
    entities,
  }
  measurements.value = [...measurements.value, item]
  measureResult.value = text
}

/** 只删除折线 / 面预览实体，保留已落节点。 */
function clearPreviewOnly(): void {
  if (!measureDataSource.value) return
  if (previewLine) {
    try {
      measureDataSource.value.entities.remove(previewLine)
    } catch {
      /* noop */
    }
    previewLine = null
  }
  if (previewPolygon) {
    try {
      measureDataSource.value.entities.remove(previewPolygon)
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
  if (removeVertices && measureDataSource.value) {
    currentVertices.forEach((entity) => {
      try {
        measureDataSource.value.entities.remove(entity)
      } catch {
        /* noop */
      }
    })
  }
  currentVertices = []
  currentPoints = []
}

/**
 * 创建测量采集器并绑定回调。
 * 结束后若工具仍处于激活状态会自动开始下一轮，支持连续测量。
 */
function beginCollector(): void {
  const mode = measureMode.value
  if (!mode || !viewer.value) return

  collector?.destroy()
  resetCurrent(true)
  previewLine = createPreviewLine()

  const minPoints = mode === 'distance' ? 2 : 3
  const toolId = mode === 'distance' ? 'measure-distance' : 'measure-area'

  collector = createCollector(viewer.value, {
    minPoints,
    onAdd: (point, points) => {
      currentPoints = points
      addVertex(point)
      updatePreview(null)
    },
    onMove: (point, points) => {
      currentPoints = points
      updatePreview(point)
    },
    onFinish: (points) => {
      try {
        if (mode === 'distance') finishDistance(points)
        else finishArea(points)
      } catch (error) {
        pushToast(`测量失败：${describeError(error)}`, 'error')
      }
      resetCurrent(false)
      if (activeTool.value === toolId) beginCollector()
    },
    onCancel: () => {
      resetCurrent(true)
      if (activeTool.value === toolId) previewLine = createPreviewLine()
    },
    onInvalid: () => {
      pushToast(`至少需要 ${minPoints} 个节点才能完成测量`, 'warning')
    },
  })
}

/** 进入指定测量模式（距离 / 面积），重置上一轮状态并提示操作方式。 */
function start(mode: MeasureMode): void {
  if (!ready.value || !viewer.value) {
    pushToast('地图尚未初始化', 'warning')
    return
  }

  stopCurrent()
  ensureDataSource()
  measureMode.value = mode
  measureTip.value = TOOL_TIPS[mode === 'distance' ? 'measure-distance' : 'measure-area'] || ''
  measureResult.value = ''
  beginCollector()
}

/** 停止当前测量，销毁采集器并清掉未完成的临时图形。 */
function stopCurrent(): void {
  collector?.destroy()
  collector = null
  resetCurrent(true)
  measureMode.value = null
  measureTip.value = ''
}

/** 清空所有测量结果和统计列表；若测量工具仍激活则继续新一轮。 */
export function clearMeasurements(): void {
  if (measureDataSource.value) {
    measureDataSource.value.entities.removeAll()
  }
  measurements.value = []
  measureResult.value = ''
  resetCurrent(true)
  if (activeTool.value === 'measure-distance' || activeTool.value === 'measure-area') {
    beginCollector()
  }
  pushToast('已清除测量结果', 'success')
}

/** 把距离 / 面积两个测量工具注册到全局工具表（仅执行一次）。 */
export function registerMeasureTools(): void {
  if (registered) return
  registered = true

  registerTool('measure-distance', { start: () => start('distance'), stop: stopCurrent })
  registerTool('measure-area', { start: () => start('area'), stop: stopCurrent })
}
