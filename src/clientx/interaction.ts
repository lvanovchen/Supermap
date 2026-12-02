/**
 * 交互层：全局工具注册表（同一时刻只激活一个工具），
 * 以及绘制/测量共用的多点采集器和一次性单点拾取器。
 */
import { ref } from 'vue'
import { getClientX } from './runtime'
import { screenToPoint, type PickedPoint } from './coords'

export type ToolId =
  | 'none'
  | 'draw-point'
  | 'draw-line'
  | 'draw-polygon'
  | 'measure-distance'
  | 'measure-area'
  | 'query'
  | 'buffer-pick'
  | 'viewshed-pick'

export interface ToolHandler {
  start: () => void
  stop: () => void
}

export const activeTool = ref<ToolId>('none')

const registry = new Map<ToolId, ToolHandler>()

/**
 * 注册一个工具（绘制 / 测量 / 查询 / 分析）到全局注册表。
 * 由各 composable 的 registerXxxTools 在应用启动时调用一次。
 */
export function registerTool(id: ToolId, handler: ToolHandler): void {
  registry.set(id, handler)
}

/**
 * 激活指定工具，全局同一时刻只允许一个工具生效。
 * 若点击的是当前已激活工具则相当于再次点击按钮 → 关闭它。
 */
export function activateTool(id: ToolId): void {
  if (id === 'none' || !registry.has(id)) return

  if (activeTool.value === id) {
    deactivateTool()
    return
  }

  deactivateTool()
  activeTool.value = id
  try {
    registry.get(id)?.start()
  } catch (error) {
    activeTool.value = 'none'
    throw error
  }
}

/**
 * 停用当前工具并调用其 stop 回调清理事件监听、临时图形等资源。
 * 即使 stop 抛错也会继续复位状态，避免工具卡死。
 */
export function deactivateTool(): void {
  const id = activeTool.value
  if (id === 'none') return
  const handler = registry.get(id)
  activeTool.value = 'none'
  try {
    handler?.stop()
  } catch {
    /* 工具停止失败不应阻断其他工具 */
  }
}

export interface CollectorOptions {
  minPoints?: number
  maxPoints?: number
  onAdd?: (point: PickedPoint, points: PickedPoint[]) => void
  onMove?: (point: PickedPoint | null, points: PickedPoint[]) => void
  onFinish: (points: PickedPoint[]) => void
  onCancel?: () => void
  onInvalid?: (points: PickedPoint[]) => void
  disableRotate?: boolean
}

export interface Collector {
  finish: () => void
  destroy: () => void
}

/**
 * 判断键盘事件是否来自输入框 / 文本域等可编辑元素。
 * 用于避免用户在输入框里按 Esc 时误触发工具取消。
 */
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

/**
 * 创建一个多点采集器：左键加节点、鼠标移动预览、右键结束、Esc 取消。
 * 绘制与测量共用；支持最少/最多节点数、旋转锁定、右键菜单屏蔽。
 * 返回 finish（手动结束）和 destroy（直接销毁不回调）两个句柄。
 */
export function createCollector(viewer: any, options: CollectorOptions): Collector {
  const C = getClientX()
  const scene = viewer.scene
  const handler = new C.ScreenSpaceEventHandler(scene.canvas)
  const points: PickedPoint[] = []
  const minPoints = options.minPoints ?? 1
  const maxPoints = options.maxPoints ?? Number.POSITIVE_INFINITY
  const disableRotate = options.disableRotate !== false

  let destroyed = false
  let movePending = false

  const controller = scene.screenSpaceCameraController
  const previousRotate = controller?.enableRotate

  if (disableRotate && controller) {
    controller.enableRotate = false
  }

  const preventContextMenu = (event: MouseEvent) => event.preventDefault()
  scene.canvas.addEventListener('contextmenu', preventContextMenu)

  /** 释放事件监听并恢复相机旋转能力；幂等，重复调用无副作用。 */
  function destroy(): void {
    if (destroyed) return
    destroyed = true
    try {
      handler.destroy()
    } catch {
      /* noop */
    }
    scene.canvas.removeEventListener('contextmenu', preventContextMenu)
    window.removeEventListener('keydown', onKeyDown)
    if (disableRotate && controller) {
      controller.enableRotate = previousRotate ?? true
    }
  }

  /** 清空已采集的节点并通知取消（预览图形由调用方自行清理）。 */
  function resetCurrent(): void {
    points.length = 0
    options.onCancel?.()
  }

  /** 结束采集：节点数不足走 onInvalid，否则销毁并回调 onFinish。 */
  function finish(): void {
    if (destroyed) return
    if (points.length < minPoints) {
      options.onInvalid?.(points.slice())
      return
    }
    const snapshot = points.slice()
    destroy()
    options.onFinish(snapshot)
  }

  /** Esc：有节点先清空当前图形，无节点则退出整个工具。 */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || isEditableTarget(event.target)) return
    if (points.length > 0) {
      resetCurrent()
      return
    }
    destroy()
    options.onCancel?.()
    deactivateTool()
  }

  window.addEventListener('keydown', onKeyDown)

  handler.setInputAction(async (event: any) => {
    const point = await screenToPoint(viewer, event.position)
    if (destroyed || !point) return
    points.push(point)
    options.onAdd?.(point, points.slice())
    if (points.length >= maxPoints) finish()
  }, C.ScreenSpaceEventType.LEFT_CLICK)

  handler.setInputAction((movement: any) => {
    if (destroyed || movePending) return
    movePending = true
    screenToPoint(viewer, movement.endPosition)
      .then((point) => {
        if (!destroyed) options.onMove?.(point, points.slice())
      })
      .finally(() => {
        movePending = false
      })
  }, C.ScreenSpaceEventType.MOUSE_MOVE)

  handler.setInputAction(() => finish(), C.ScreenSpaceEventType.RIGHT_CLICK)

  return { finish, destroy }
}

export interface SinglePickerOptions {
  onPick: (point: PickedPoint, screenPosition: any) => void
  onCancel?: () => void
  disableRotate?: boolean
}

export interface SinglePicker {
  destroy: () => void
}

/**
 * 创建一个单点拾取器：左键取一个点后自动销毁，Esc 取消。
 * 用于「点选查询」「选择缓冲中心」「放置观察点」等一次性交互。
 */
export function createSinglePicker(viewer: any, options: SinglePickerOptions): SinglePicker {
  const C = getClientX()
  const scene = viewer.scene
  const handler = new C.ScreenSpaceEventHandler(scene.canvas)
  const controller = scene.screenSpaceCameraController
  const previousRotate = controller?.enableRotate
  const disableRotate = options.disableRotate === true

  let destroyed = false

  if (disableRotate && controller) controller.enableRotate = false

  /** Esc 退出拾取模式。 */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || isEditableTarget(event.target)) return
    destroy()
    options.onCancel?.()
    deactivateTool()
  }

  /** 释放事件监听并恢复相机旋转；幂等。 */
  function destroy(): void {
    if (destroyed) return
    destroyed = true
    try {
      handler.destroy()
    } catch {
      /* noop */
    }
    window.removeEventListener('keydown', onKeyDown)
    if (disableRotate && controller) controller.enableRotate = previousRotate ?? true
  }

  window.addEventListener('keydown', onKeyDown)

  handler.setInputAction(async (event: any) => {
    const point = await screenToPoint(viewer, event.position)
    if (destroyed || !point) return
    destroy()
    options.onPick(point, event.position)
  }, C.ScreenSpaceEventType.LEFT_CLICK)

  return { destroy }
}
