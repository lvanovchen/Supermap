/**
 * 拾取层：把一次点击解析成统一的 QueryHit。
 * 覆盖 3D Tiles、S3M、Entity、MVT、示例 GeoJSON 五种来源，
 * 并提供要素高亮 / 取消高亮能力。
 */
import { getClientX } from './runtime'
import { screenToPoint } from './coords'

export type QuerySource = 'entity' | 's3m' | '3dtiles' | 'mvt'

export interface QueryHit {
  source: QuerySource
  title: string
  properties: Record<string, unknown>
  lon?: number
  lat?: number
  entity?: any
  layer?: any
  feature?: any
  objectId?: any
}

/** 判断是否普通对象（非数组、非 null），用于属性归一化。 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 把 Map / 普通对象统一转成 `Record<string, unknown>`。
 * 其他类型（数组、原始值）一律返回空对象，保证 UI 层拿到稳定结构。
 */
function normalizeProperties(value: unknown): Record<string, unknown> {
  if (!value) return {}
  if (value instanceof Map) return Object.fromEntries(value.entries())
  if (isPlainObject(value)) return value
  return {}
}

/**
 * 读取实体 / 图层的 PropertyBag 属性集合。
 * 优先走 getValue(now)；失败后逐个属性取值，单个字段异常不影响其余字段。
 */
export function readPropertyBag(C: any, bag: any): Record<string, unknown> {
  if (!bag) return {}

  try {
    if (typeof bag.getValue === 'function') {
      const value = bag.getValue(C.JulianDate.now())
      const normalized = normalizeProperties(value)
      if (Object.keys(normalized).length > 0) return normalized
    }
  } catch {
    /* fall through */
  }

  const result: Record<string, unknown> = {}
  const names: string[] = Array.isArray(bag.propertyNames)
    ? bag.propertyNames
    : Object.keys(bag).filter((key) => key !== '_propertyNames')

  for (const name of names) {
    try {
      const raw =
        bag[name] !== undefined
          ? bag[name]
          : typeof bag.get === 'function'
            ? bag.get(name)
            : undefined
      const value =
        raw && typeof raw.getValue === 'function' ? raw.getValue(C.JulianDate.now()) : raw
      if (value !== undefined && value !== null) result[name] = value
    } catch {
      /* 单个属性读取失败不影响其他字段 */
    }
  }

  return result
}

/** 取实体属性，并补上实体自身 name/id（属性里没有时）。 */
function entityProperties(C: any, entity: any): Record<string, unknown> {
  const properties = readPropertyBag(C, entity?.properties)
  if (entity?.name && properties.name === undefined) properties.name = entity.name
  if (entity?.id && properties.id === undefined) properties.id = entity.id
  return properties
}

/** 取实体当前时刻的经纬度（度）；无 position 或解析失败返回 undefined。 */
function entityLonLat(C: any, entity: any): { lon: number; lat: number } | undefined {
  try {
    const position = entity?.position?.getValue?.(C.JulianDate.now())
    const cartographic = position ? C.Cartographic.fromCartesian(position) : null
    if (!cartographic) return undefined
    return {
      lon: C.Math.toDegrees(cartographic.longitude),
      lat: C.Math.toDegrees(cartographic.latitude),
    }
  } catch {
    return undefined
  }
}

/** 粗判一个 picked.id 是否为 Entity（看几何/属性特征字段）。 */
function isEntity(value: any): boolean {
  return Boolean(
    value &&
      (value.entityCollection ||
        value.properties ||
        value.position ||
        value.point ||
        value.polyline ||
        value.polygon),
  )
}

/** 3D Tiles 要素 → QueryHit，标题按 name/Name/NAME 兜底。 */
function hitFromTileFeature(C: any, picked: any): QueryHit {
  const properties: Record<string, unknown> = {}
  try {
    const ids = picked.getPropertyIds?.() || []
    for (const id of ids) {
      try {
        properties[id] = picked.getProperty(id)
      } catch {
        /* noop */
      }
    }
  } catch {
    /* noop */
  }

  const title =
    (properties.name as string) ||
    (properties.Name as string) ||
    (properties.NAME as string) ||
    '3D Tiles 要素'

  return {
    source: '3dtiles',
    title,
    properties,
    feature: picked,
  }
}

/** Entity → QueryHit，附带经纬度以支持相机定位。 */
function hitFromEntity(C: any, entity: any): QueryHit {
  const properties = entityProperties(C, entity)
  const position = entityLonLat(C, entity)
  return {
    source: 'entity',
    title: (entity.name as string) || (properties.name as string) || '实体',
    properties,
    lon: position?.lon,
    lat: position?.lat,
    entity,
  }
}

/**
 * S3M 对象 → QueryHit：用 objectId 异步请求属性表。
 * objectId 非法或非图层对象时返回 null；属性请求失败时仍返回带 objectId 的最小结果。
 */
async function hitFromS3M(C: any, picked: any): Promise<QueryHit | null> {
  const layer = picked?.primitive
  const objectId = picked?.id
  if (typeof objectId !== 'number' || !Number.isFinite(objectId)) return null

  try {
    const attributes = await layer.getAttributesById(objectId)
    const properties = normalizeProperties(attributes)
    return {
      source: 's3m',
      title:
        (properties.name as string) ||
        (properties.Name as string) ||
        (properties.NAME as string) ||
        `S3M 对象 ${objectId}`,
      properties,
      layer,
      objectId,
      feature: picked,
    }
  } catch {
    return {
      source: 's3m',
      title: `S3M 对象 ${objectId}`,
      properties: { objectId },
      layer,
      objectId,
      feature: picked,
    }
  }
}

/**
 * MVT 要素 → QueryHit：MVT 不在 scene.pick 体系内，需按渲染要素单独查。
 * 无渲染要素或查询异常返回 null。
 */
async function hitFromMvt(mvtLayer: any, point: any): Promise<QueryHit | null> {
  if (!mvtLayer || !point?.cartographic) return null

  try {
    const features = mvtLayer.queryRenderedFeatures?.([point.cartographic], {}) || []
    if (!features.length) return null
    const feature = features[0]
    const properties = normalizeProperties(feature.properties)
    return {
      source: 'mvt',
      title:
        (properties.name as string) ||
        (properties.Name as string) ||
        (properties.NAME as string) ||
        'MVT 要素',
      properties,
      lon: point.lon,
      lat: point.lat,
      feature,
    }
  } catch {
    return null
  }
}

/**
 * 统一拾取入口：按优先级依次尝试 3D Tiles → S3M → Entity → MVT。
 * 全程不抛错（内部已捕获），未命中返回 null。
 */
export async function pickAt(
  viewer: any,
  screenPosition: any,
  mvtLayer: any,
): Promise<QueryHit | null> {
  const C = getClientX()
  const scene = viewer.scene
  let picked: any = null

  try {
    picked =
      typeof scene.pickAsync === 'function'
        ? await scene.pickAsync(screenPosition)
        : scene.pick(screenPosition)
  } catch {
    picked = null
  }

  if (picked) {
    if (C.Cesium3DTileFeature && picked instanceof C.Cesium3DTileFeature) {
      return hitFromTileFeature(C, picked)
    }

    if (C.S3MTilesLayer && picked.primitive instanceof C.S3MTilesLayer) {
      const hit = await hitFromS3M(C, picked)
      if (hit) return hit
    }

    if (isEntity(picked.id)) {
      return hitFromEntity(C, picked.id)
    }
  }

  const point = await screenToPoint(viewer, screenPosition)

  const mvtHit = await hitFromMvt(mvtLayer, point)
  if (mvtHit) return mvtHit

  return null
}

let activeHighlight: {
  entity?: any
  feature?: any
  layer?: any
  originalColor?: any
} | null = null

/** 清除上一次高亮：还原 3D Tiles 颜色、释放 S3M 选中、取消实体选中。 */
export function clearHighlight(C: any, viewer: any): void {
  if (!activeHighlight) return

  try {
    if (activeHighlight.entity) viewer.selectedEntity = undefined
    if (activeHighlight.feature && activeHighlight.originalColor) {
      activeHighlight.feature.color = activeHighlight.originalColor
    }
    if (activeHighlight.layer?.releaseSelection) activeHighlight.layer.releaseSelection()
  } catch {
    /* noop */
  }

  activeHighlight = null
}

/**
 * 高亮命中的要素，并记录原状态供下次清除。
 * Entity 走 selectedEntity，3D Tiles 改 color，S3M 调 setSelection。
 */
export function highlightHit(C: any, viewer: any, hit: QueryHit | null): void {
  clearHighlight(C, viewer)
  if (!hit) return

  try {
    if (hit.entity) {
      viewer.selectedEntity = hit.entity
      activeHighlight = { entity: hit.entity }
      return
    }

    if (hit.source === '3dtiles' && hit.feature) {
      const original = hit.feature.color?.clone?.() || new C.Color()
      hit.feature.color = new C.Color(1, 0.9, 0.1, 1)
      activeHighlight = { feature: hit.feature, originalColor: original }
      return
    }

    if (hit.source === 's3m' && hit.layer && hit.objectId !== undefined) {
      hit.layer.setSelection?.([hit.objectId])
      activeHighlight = { layer: hit.layer }
    }
  } catch {
    activeHighlight = null
  }
}
