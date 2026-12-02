/**
 * 坐标工具：屏幕坐标与经纬高之间的互转、以及坐标展示格式化。
 * 所有对外方法失败时均返回 null 或占位文案，不抛异常。
 */
import { getClientX } from './runtime'

export interface PickedPoint {
  cartesian: any
  cartographic: any
  lon: number
  lat: number
  height: number
}

/**
 * 把笛卡尔空间坐标转成经纬高（度 + 米）封装对象。
 * 转换失败或为空时返回 null，避免调用方重复判空。
 */
function fromCartesian(C: any, cartesian: any): PickedPoint | null {
  if (!cartesian) return null
  try {
    const cartographic = C.Cartographic.fromCartesian(cartesian)
    if (!cartographic) return null
    return {
      cartesian,
      cartographic,
      lon: C.Math.toDegrees(cartographic.longitude),
      lat: C.Math.toDegrees(cartographic.latitude),
      height: Number.isFinite(cartographic.height) ? cartographic.height : 0,
    }
  } catch {
    return null
  }
}

/**
 * 屏幕坐标 → 地表点，三级降级策略：
 * 1. pickPositionAsync（有深度 / 3D Tiles 时最准）
 * 2. pickPosition（同步版本）
 * 3. camera.pickEllipsoid（只打在地球椭球面上，无地形高度）
 * 全部失败返回 null。
 */
export async function screenToPoint(viewer: any, screenPosition: any): Promise<PickedPoint | null> {
  if (!viewer || !screenPosition) return null
  const C = getClientX()
  const scene = viewer.scene

  try {
    if (typeof scene.pickPositionAsync === 'function') {
      const picked = await scene.pickPositionAsync(screenPosition)
      const point = fromCartesian(C, picked)
      if (point) return point
    }
  } catch {
    /* fall through */
  }

  try {
    if (scene.pickPositionSupported && typeof scene.pickPosition === 'function') {
      const point = fromCartesian(C, scene.pickPosition(screenPosition))
      if (point) return point
    }
  } catch {
    /* fall through */
  }

  try {
    const cartesian = viewer.camera.pickEllipsoid(screenPosition, scene.globe.ellipsoid)
    return fromCartesian(C, cartesian)
  } catch {
    return null
  }
}

/**
 * 经纬高（度 / 米）→ PickedPoint。
 * 与 screenToPoint 的输出保持同构，便于统一处理绘制、测量等点位。
 */
export function pointFromLonLat(lon: number, lat: number, height = 0): PickedPoint | null {
  const C = getClientX()
  const cartesian = C.Cartesian3.fromDegrees(lon, lat, height)
  return fromCartesian(C, cartesian)
}

/**
 * 取 PickedPoint 的 [经度, 纬度, 高程]，用于导出 GeoJSON 等需要数组的场景。
 */
export function pointToLonLat(point: PickedPoint): [number, number, number] {
  return [point.lon, point.lat, point.height]
}

/**
 * 经纬度格式化：保留 6 位小数（约 0.1m 精度）；非法值显示 "--"。
 */
export function formatCoord(value: number): string {
  return Number.isFinite(value) ? value.toFixed(6) : '--'
}

/**
 * 高程格式化：保留 1 位小数并带 "m" 单位；非法值显示 "--"。
 */
export function formatHeight(value: number): string {
  if (!Number.isFinite(value)) return '--'
  return `${value.toFixed(1)} m`
}
