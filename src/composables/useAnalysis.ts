/**
 * 空间分析能力：缓冲分析、可视域、日照/阴影、坡度坡向。
 * 同时负责各能力可用性探测（版本/模式/地形），并在切到二维时自动清理三维分析。
 */
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { describeError, getClientX } from '../clientx/runtime'
import { ready, sceneMode, terrainReady, viewer } from '../clientx/viewerStore'
import {
  createSinglePicker,
  deactivateTool,
  registerTool,
  type SinglePicker,
} from '../clientx/interaction'
import { DATA_SOURCE_NAMES } from '../clientx/constants'
import type { PickedPoint } from '../clientx/coords'
import { areaFromLonLat, bufferGeometry, formatArea } from '../utils/geo'
import { lastDrawing } from './useDrawing'
import { pushToast } from './useToast'

export type BufferSource = 'click' | 'last-draw'

export const bufferRadius = ref(500)
export const bufferSource = ref<BufferSource>('click')
export const bufferResult = ref('')
export const bufferBusy = ref(false)
export const bufferPickPoint = shallowRef<PickedPoint | null>(null)
export const bufferDataSource = shallowRef<any>(null)

export const viewshedActive = ref(false)
export const viewshedBusy = ref(false)
export const viewshedParams = reactive({
  distance: 800,
  direction: 0,
  pitch: 0,
  horizontalFov: 90,
  verticalFov: 60,
})

export const sunStart = ref('2024-12-21T09:00')
export const sunEnd = ref('2024-12-21T17:00')
export const sunMode = ref<'sunlight' | 'shadow'>('sunlight')
export const sunActive = ref(false)

export const slopeActive = ref(false)
export const slopeBusy = ref(false)

let bufferPicker: SinglePicker | null = null
let viewshedPicker: SinglePicker | null = null
let viewshedRef: any = null
let registered = false

/** 安全获取 ClientX：未加载时返回 null，供能力探测使用。 */
function safeClientX(): any | null {
  try {
    return getClientX()
  } catch {
    return null
  }
}

export const is3D = computed(() => sceneMode.value === '3D')

export const viewshedSupported = computed(() => {
  const C = safeClientX()
  return Boolean(C && typeof C.ViewShed3D === 'function')
})

export const sunlightSupported = computed(() => {
  const C = safeClientX()
  if (!C || !viewer.value?.scene) return false
  try {
    return Boolean(C.SunLightAnalysisMode && viewer.value.scene.sunlightAnalysis)
  } catch {
    return false
  }
})

export const slopeSupported = computed(() => {
  const C = safeClientX()
  if (!C || !ready.value || sceneMode.value !== '3D' || !terrainReady.value) return false
  const provider = viewer.value?.terrainProvider
  if (!provider) return false
  return !(C.EllipsoidTerrainProvider && provider instanceof C.EllipsoidTerrainProvider)
})

/** 获取分析专用数据源（缓冲结果），不存在则创建并挂到 Viewer。 */
function ensureBufferDataSource(): any {
  if (bufferDataSource.value) return bufferDataSource.value
  const C = getClientX()
  const ds = new C.CustomDataSource(DATA_SOURCE_NAMES.analysis)
  viewer.value.dataSources.add(ds)
  bufferDataSource.value = ds
  return ds
}

/**
 * 把「最近一次绘制」转成 GeoJSON 几何，作为缓冲分析源。
 * 面会自动补闭合环；无绘制记录时抛错由调用方提示。
 */
function geometryFromLastDrawing(): any {
  const drawing = lastDrawing.value
  if (!drawing) throw new Error('请先在“绘制”面板中绘制一个点、线或面')
  const coords = drawing.coordinates.map(([lon, lat]) => [lon, lat] as [number, number])

  if (drawing.type === 'Point') {
    return { type: 'Point', coordinates: coords[0] }
  }
  if (drawing.type === 'LineString') {
    return { type: 'LineString', coordinates: coords }
  }
  const first = coords[0]
  const last = coords[coords.length - 1]
  const ring =
    first[0] === last[0] && first[1] === last[1] ? coords : [...coords, first]
  return { type: 'Polygon', coordinates: [ring] }
}

/** 把地图上点选的中心点转成 GeoJSON Point；未选点时抛错。 */
function geometryFromClick(): any {
  const point = bufferPickPoint.value
  if (!point) throw new Error('请先在地图上选择缓冲中心点')
  return { type: 'Point', coordinates: [point.lon, point.lat] }
}

/**
 * 执行缓冲分析：取源几何 → 本地计算缓冲面 → 以 GeoJsonDataSource 渲染。
 * 每次执行前先移除上一次结果；成功后把半径与面积写入 bufferResult。
 */
export async function runBuffer(): Promise<boolean> {
  if (!viewer.value || bufferBusy.value) return false
  bufferBusy.value = true

  try {
    const radius = Number(bufferRadius.value)
    if (!Number.isFinite(radius) || radius <= 0) throw new Error('缓冲半径必须大于 0')

    const geometry =
      bufferSource.value === 'last-draw' ? geometryFromLastDrawing() : geometryFromClick()
    const feature = bufferGeometry(geometry, radius)
    if (!feature) throw new Error('缓冲计算失败')

    const C = getClientX()
    const color = new C.Color(1.0, 0.62, 0.11, 1.0)

    if (bufferDataSource.value) {
      viewer.value.dataSources.remove(bufferDataSource.value, true)
      bufferDataSource.value = null
    }

    const ds = await C.GeoJsonDataSource.load(feature, {
      fill: color.withAlpha(0.22),
      stroke: color,
      strokeWidth: 2,
      clampToGround: true,
    })
    await viewer.value.dataSources.add(ds)
    bufferDataSource.value = ds

    const geom = feature.geometry
    let ring: Array<[number, number]> = []
    if (geom.type === 'Polygon') ring = geom.coordinates[0]
    else if (geom.type === 'MultiPolygon') ring = geom.coordinates[0][0]

    const area = areaFromLonLat(ring)
    bufferResult.value = `半径 ${radius.toFixed(0)} m，面积 ${formatArea(area)}`
    pushToast('缓冲分析完成', 'success')
    return true
  } catch (error) {
    pushToast(`缓冲分析失败：${describeError(error)}`, 'error', 5000)
    return false
  } finally {
    bufferBusy.value = false
  }
}

/** 进入「点选缓冲中心」模式：点一下地图即记录中心并立即执行缓冲分析。 */
export function startBufferPick(): void {
  if (!ready.value || !viewer.value) {
    pushToast('地图尚未初始化', 'warning')
    return
  }
  bufferSource.value = 'click'
  bufferPicker?.destroy()
  bufferPicker = createSinglePicker(viewer.value, {
    onPick: (point) => {
      bufferPickPoint.value = point
      void runBuffer()
      deactivateTool()
    },
  })
}

/** 移除缓冲结果图层并清空中心点与统计文案。 */
export function clearBuffer(): void {
  if (bufferDataSource.value && viewer.value) {
    try {
      viewer.value.dataSources.remove(bufferDataSource.value, true)
    } catch {
      /* noop */
    }
  }
  bufferDataSource.value = null
  bufferPickPoint.value = null
  bufferResult.value = ''
}

/**
 * 在指定观察点创建 ViewShed3D 可视域分析。
 * 会先清除上一次结果；颜色区分可见区（绿）与遮挡区（红）。
 */
export function buildViewshed(point: PickedPoint): void {
  if (!viewshedSupported.value) {
    pushToast('当前 ClientX 版本未提供 ViewShed3D', 'warning')
    return
  }
  if (!viewer.value) return

  const C = getClientX()
  viewshedBusy.value = true

  try {
    clearViewshed(true)
    const vs = new C.ViewShed3D(viewer.value.scene)
    vs.viewPosition = [point.lon, point.lat, Math.max(point.height, 1)]
    vs.distance = Number(viewshedParams.distance) || 800
    vs.direction = Number(viewshedParams.direction) || 0
    vs.pitch = Number(viewshedParams.pitch) || 0
    vs.horizontalFov = Number(viewshedParams.horizontalFov) || 90
    vs.verticalFov = Number(viewshedParams.verticalFov) || 60
    vs.visibleAreaColor = new C.Color(0.2, 1.0, 0.4, 0.35)
    vs.hiddenAreaColor = new C.Color(1.0, 0.2, 0.2, 0.35)
    vs.build()

    viewshedRef = vs
    viewshedActive.value = true
    pushToast('可视域分析已生成', 'success')
  } catch (error) {
    pushToast(`可视域分析失败：${describeError(error)}`, 'error', 5000)
  } finally {
    viewshedBusy.value = false
  }
}

/** 进入「放置观察点」模式：仅 3D 且 SDK 支持 ViewShed3D 时可用。 */
export function startViewshedPick(): void {
  if (!is3D.value) {
    pushToast('可视域分析仅支持三维模式', 'warning')
    return
  }
  if (!viewshedSupported.value) {
    pushToast('当前 ClientX 版本未提供 ViewShed3D', 'warning')
    return
  }
  if (!viewer.value) return

  viewshedPicker?.destroy()
  viewshedPicker = createSinglePicker(viewer.value, {
    onPick: (point) => {
      buildViewshed(point)
      deactivateTool()
    },
  })
}

/**
 * 清除可视域分析结果。
 * silent 为 true 时不弹提示（场景切换等自动清理场景使用）。
 */
export function clearViewshed(silent = false): void {
  if (viewshedRef) {
    try {
      viewshedRef.clear?.()
      viewshedRef.destroy?.()
    } catch {
      /* noop */
    }
    viewshedRef = null
  }
  viewshedActive.value = false
  if (!silent) pushToast('已清除可视域分析', 'success')
}

/**
 * 运行日照 / 阴影时长分析：校验时间区间后写入分析对象并执行。
 * 仅 3D 模式可用，颜色按日照 / 阴影两种模式区分。
 */
export function runSunlight(): boolean {
  if (!is3D.value) {
    pushToast('日照分析仅支持三维模式', 'warning')
    return false
  }
  if (!viewer.value?.scene) return false

  const C = getClientX()
  try {
    const analysis = viewer.value.scene.sunlightAnalysis
    if (!analysis) throw new Error('当前 ClientX 版本未提供 sunlightAnalysis')

    const start = new Date(sunStart.value)
    const end = new Date(sunEnd.value)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new Error('请选择有效的开始/结束时间')
    }
    if (end <= start) throw new Error('结束时间必须晚于开始时间')

    analysis.startTime = C.JulianDate.fromDate(start)
    analysis.endTime = C.JulianDate.fromDate(end)
    analysis.displayMode =
      sunMode.value === 'sunlight'
        ? C.SunLightAnalysisMode.SunlightDuration
        : C.SunLightAnalysisMode.ShadowDuration
    analysis.visualizationColor =
      sunMode.value === 'sunlight'
        ? new C.Color(0.1, 0.35, 1.0, 0.65)
        : new C.Color(0.15, 0.15, 0.18, 0.7)
    analysis.run()

    sunActive.value = true
    pushToast('日照分析已运行', 'success')
    return true
  } catch (error) {
    pushToast(`日照分析失败：${describeError(error)}`, 'error', 5000)
    return false
  }
}

/**
 * 清除日照分析结果。
 * silent 为 true 时不弹提示（场景切换时使用）。
 */
export function clearSunlight(silent = false): void {
  try {
    viewer.value?.scene?.sunlightAnalysis?.clear?.()
  } catch {
    /* noop */
  }
  sunActive.value = false
  if (!silent) pushToast('已清除日照分析', 'success')
}

/**
 * 切换坡度坡向分析：已开启则关闭，否则构建色带并挂到 globe.SlopeSetting。
 * 需要 3D 模式且已加载真实地形，否则提示不可用。
 */
export function toggleSlope(): void {
  if (!viewer.value?.scene) return
  if (slopeActive.value) {
    clearSlope()
    return
  }
  if (!slopeSupported.value) {
    pushToast('坡度坡向分析需要三维模式且已加载地形服务', 'warning', 5000)
    return
  }

  const C = getClientX()
  slopeBusy.value = true
  try {
    const colorTable = new C.ColorTable()
    colorTable.insert(80, new C.Color(1.0, 0.0, 0.0, 1.0))
    colorTable.insert(50, new C.Color(0.87, 0.88, 0.03, 1.0))
    colorTable.insert(30, new C.Color(0.08, 0.73, 0.07, 1.0))
    colorTable.insert(20, new C.Color(0.0, 0.63, 0.75, 1.0))
    colorTable.insert(0, new C.Color(0.04, 0.04, 1.0, 1.0))

    const slope = new C.SlopeSetting()
    slope.DisplayMode = C.SlopeSettingEnum.DisplayMode.FACE_AND_ARROW
    slope.MaxVisibleValue = 80
    slope.MinVisibleValue = 0
    slope.ColorTable = colorTable
    slope.Opacity = 0.55

    viewer.value.scene.globe.SlopeSetting = {
      slopeSetting: slope,
      analysisMode: C.HypsometricSettingEnum.AnalysisRegionMode.ARM_ALL,
    }
    slopeActive.value = true
    pushToast('坡度坡向分析已开启', 'success')
  } catch (error) {
    pushToast(`坡度坡向分析失败：${describeError(error)}`, 'error', 5000)
  } finally {
    slopeBusy.value = false
  }
}

/**
 * 关闭坡度坡向分析。
 * silent 为 true 时不弹提示（场景切换时使用）。
 */
export function clearSlope(silent = false): void {
  try {
    if (viewer.value?.scene?.globe) {
      viewer.value.scene.globe.SlopeSetting = undefined
    }
  } catch {
    /* noop */
  }
  slopeActive.value = false
  if (!silent) pushToast('已关闭坡度坡向分析', 'success')
}

/** 把缓冲点选 / 可视域点选两个工具注册到全局工具表（仅执行一次）。 */
export function registerAnalysisTools(): void {
  if (registered) return
  registered = true

  registerTool('buffer-pick', {
    start: startBufferPick,
    stop: () => {
      bufferPicker?.destroy()
      bufferPicker = null
    },
  })

  registerTool('viewshed-pick', {
    start: startViewshedPick,
    stop: () => {
      viewshedPicker?.destroy()
      viewshedPicker = null
    },
  })
}

/** 离开三维模式时自动清理可视域 / 日照 / 坡度分析（静默，不打扰用户）。 */
watch(sceneMode, (mode) => {
  if (mode !== '3D') {
    clearViewshed(true)
    clearSunlight(true)
    clearSlope(true)
  }
})
