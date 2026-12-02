/**
 * Viewer 生命周期与全局场景状态：
 * 初始化/销毁地球、场景模式切换、初始视角、鼠标经纬度跟踪。
 * 其他模块统一从这里读取 viewer / scene / ready 等状态。
 */
import { reactive, ref, shallowRef } from 'vue'
import { appConfig } from '../config/appConfig'
import { getClientX, describeError } from './runtime'
import { screenToPoint } from './coords'

export type SceneMode = '3D' | '2D' | 'CV'

export const viewer = shallowRef<any>(null)
export const scene = shallowRef<any>(null)
export const ready = ref(false)
export const initError = ref<string | null>(null)
export const terrainReady = ref(false)
export const sceneMode = ref<SceneMode>('3D')

export const cursor = reactive({
  lon: 0,
  lat: 0,
  height: 0,
})

let cursorHandler: any = null
let pickHandler: any = null
let cursorTimer: number | null = null
let lastCursorPosition: any = null

/**
 * 组装 Viewer 初始化参数：关闭所有默认控件，按配置挂地形服务。
 * 地形构造失败不阻断 Viewer 启动（退化为椭球体地形）。
 */
function createViewerOptions(C: any): any {
  const options: any = {
    animation: false,
    timeline: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    baseLayerPicker: false,
    navigationHelpButton: false,
    fullscreenButton: false,
    selectionIndicator: false,
    infoBox: false,
    sceneMode: C.SceneMode.SCENE3D,
    navigation: true,
  }

  if (appConfig.terrainService) {
    try {
      options.terrainProvider = new C.SuperMapTerrainProvider({
        url: appConfig.terrainService,
        isSct: true,
        requestVertexNormals: true,
      })
    } catch {
      /* 地形构造失败不应阻断 Viewer 初始化 */
    }
  }

  return options
}

/**
 * 初始化 Viewer 并写入全局状态（viewer / scene / ready）。
 * 已完成初始化则直接返回；失败时记录 initError 并向上抛出。
 * 成功后设置初始视角、启用深度测试、绑定鼠标经纬度跟踪。
 */
export async function initViewer(container: string | HTMLElement): Promise<void> {
  if (viewer.value) return
  const C = getClientX()
  initError.value = null

  try {
    const instance = new C.Viewer(container, createViewerOptions(C))
    viewer.value = instance

    const sceneValue =
      instance.scenePromise && typeof instance.scenePromise.then === 'function'
        ? await instance.scenePromise
        : instance.scene

    scene.value = sceneValue
    instance.resolutionScale = window.devicePixelRatio || 1

    const provider = instance.terrainProvider
    const isEllipsoid =
      C.EllipsoidTerrainProvider && provider instanceof C.EllipsoidTerrainProvider
    if (provider && !isEllipsoid) {
      if (provider.readyPromise && typeof provider.readyPromise.then === 'function') {
        provider.readyPromise
          .then(() => {
            terrainReady.value = true
          })
          .catch(() => {
            terrainReady.value = false
          })
      } else {
        terrainReady.value = true
      }
    }

    if (sceneValue?.globe) {
      sceneValue.globe.depthTestAgainstTerrain = true
    }

    instance.camera.setView({
      destination: C.Cartesian3.fromDegrees(
        appConfig.initialView.lon,
        appConfig.initialView.lat,
        appConfig.initialView.height,
      ),
    })

    attachCursorWatcher(C, instance)
    attachClickCoordinateLogger(C, instance)
    ready.value = true
  } catch (error) {
    initError.value = describeError(error)
    ready.value = false
    throw error
  }
}

/**
 * 监听鼠标移动，节流 120ms 后反算经纬高写入 cursor。
 * 节流避免高频 pickPosition 拖慢渲染；异步结果回来前会丢弃过期位置。
 */
function attachCursorWatcher(C: any, instance: any): void {
  try {
    cursorHandler = new C.ScreenSpaceEventHandler(instance.scene.canvas)
    cursorHandler.setInputAction((movement: any) => {
      lastCursorPosition = movement.endPosition
      if (cursorTimer !== null) return
      cursorTimer = window.setTimeout(async () => {
        cursorTimer = null
        const position = lastCursorPosition
        if (!position) return
        const point = await screenToPoint(instance, position)
        if (!point) return
        cursor.lon = point.lon
        cursor.lat = point.lat
        cursor.height = point.height
      }, 120)
    }, C.ScreenSpaceEventType.MOUSE_MOVE)
  } catch {
    cursorHandler = null
  }
}

/**
 * 监听地图左键点击，按当前场景模式（三维/二维/平面）反算经纬高，
 * 更新 cursor 并打印到控制台。
 */
function attachClickCoordinateLogger(C: any, instance: any): void {
  try {
    pickHandler = new C.ScreenSpaceEventHandler(instance.scene.canvas)
    pickHandler.setInputAction(async (movement: any) => {
      const point = await screenToPoint(instance, movement.position)
      if (!point) {
        console.log('[坐标拾取] 未取到坐标', { mode: sceneMode.value, position: movement.position })
        return
      }

      cursor.lon = point.lon
      cursor.lat = point.lat
      cursor.height = point.height

      console.log('[坐标拾取]', {
        mode: sceneMode.value,
        lon: Number(point.lon.toFixed(6)),
        lat: Number(point.lat.toFixed(6)),
        height: Number(point.height.toFixed(2)),
        screen: { x: Math.round(movement.position.x), y: Math.round(movement.position.y) },
      })
    }, C.ScreenSpaceEventType.LEFT_CLICK)
  } catch {
    pickHandler = null
  }
}

/**
 * 切换场景模式（3D / 2D / 哥伦布视图），带 1 秒形变动画。
 * 同时更新 sceneMode 状态，供图层显隐等逻辑响应。
 */
export function setSceneMode(mode: SceneMode): void {
  const instance = viewer.value
  if (!instance) return
  const target = instance.scene
  if (!target) return

  if (mode === '3D') {
    target.morphTo3D(1.0)
  } else if (mode === '2D') {
    target.morphTo2D(1.0)
  } else {
    target.morphToColumbusView(1.0)
  }
  sceneMode.value = mode
}

/** 飞回配置中的初始视角（带 1.5 秒动画）。 */
export function goHome(): void {
  const instance = viewer.value
  if (!instance) return
  const C = getClientX()
  instance.camera.flyTo({
    destination: C.Cartesian3.fromDegrees(
      appConfig.initialView.lon,
      appConfig.initialView.lat,
      appConfig.initialView.height,
    ),
    duration: 1.5,
  })
}

/**
 * 销毁 Viewer 并复位所有全局状态。
 * 会先清理节流定时器和鼠标监听，再调用 Viewer.destroy 释放 WebGL 资源。
 */
export function destroyViewer(): void {
  if (cursorTimer !== null) {
    window.clearTimeout(cursorTimer)
    cursorTimer = null
  }
  try {
    cursorHandler?.destroy()
  } catch {
    /* noop */
  }
  cursorHandler = null

  try {
    pickHandler?.destroy()
  } catch {
    /* noop */
  }
  pickHandler = null

  try {
    viewer.value?.destroy()
  } catch {
    /* noop */
  }
  viewer.value = null
  scene.value = null
  ready.value = false
  terrainReady.value = false
}
