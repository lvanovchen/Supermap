/**
 * 图层管理：底图切换、影像/MVT/三维场景/示例 GeoJSON 加载，
 * 以及图层列表的显隐、定位、移除与初始化。
 * Viewer 就绪后由 initLayers 统一装配默认图层。
 */
import { ref, shallowRef, watch } from 'vue'
import { appConfig } from '../config/appConfig'
import { getClientX, describeError, withTimeout } from '../clientx/runtime'
import { viewer, ready, sceneMode, setSceneMode, goHome } from '../clientx/viewerStore'
import { LAYER_IDS } from '../clientx/constants'
import { pushToast } from './useToast'

export type LayerKind = 'basemap' | 'imagery' | 'mvt' | 's3m' | 'geojson' | 'custom'
export type BaseMapKind = 'iserver' | 'none'

export interface LayerItem {
  id: string
  name: string
  kind: LayerKind
  object: any
  visible: boolean
  removable: boolean
  loading?: boolean
  error?: string
}

export const layers = shallowRef<LayerItem[]>([])
export const baseMapKind = ref<BaseMapKind>('iserver')
export const mvtLayer = shallowRef<any>(null)
export const s3mLayers = shallowRef<any[]>([])
export const layerBusy = ref(false)
export const baseBusy = ref(false)

/** 已成功加载的三维场景服务地址，用于避免重复 open 导致重名报错。 */
const loadedSceneUrls = new Set<string>()

/** 自有影像层（底图 + 地图服务）。三维场景会自带全球影像并压住底图，需在场景加载后重新置顶。 */
const ownImageryLayers: any[] = []

/** 记录自有影像层。 */
function trackImagery(layer: any): void {
  if (layer && !ownImageryLayers.includes(layer)) ownImageryLayers.push(layer)
}

/** 移除自有影像层记录。 */
function untrackImagery(layer: any): void {
  const index = ownImageryLayers.indexOf(layer)
  if (index >= 0) ownImageryLayers.splice(index, 1)
}

let layerSequence = 0

/** 生成不重复的图层 id（时间戳 + 自增序号）。 */
function nextLayerId(prefix: string): string {
  layerSequence += 1
  return `${prefix}-${Date.now()}-${layerSequence}`
}

/** 追加一个图层到列表（整体替换数组以触发 shallowRef 更新）。 */
function addItem(item: LayerItem): void {
  layers.value = [...layers.value, item]
}

/** 局部更新某个图层的展示字段（显隐、loading、error 等）。 */
function patchItem(id: string, patch: Partial<LayerItem>): void {
  layers.value = layers.value.map((item) => (item.id === id ? { ...item, ...patch } : item))
}

/** 从列表移除指定图层（不负责销毁底层对象）。 */
function removeItem(id: string): void {
  layers.value = layers.value.filter((item) => item.id !== id)
}

/** 校验服务地址非空，为空时抛出带字段名的错误。 */
function ensureUrl(url: string, label: string): string {
  const value = url.trim()
  if (!value) throw new Error(`请填写${label}地址`)
  return value
}

/**
 * 等待影像 provider.readyPromise，超时抛出带排查建议的错误。
 * 没有 readyPromise 的 provider 直接视为就绪。
 */
async function waitProviderReady(provider: any, timeout = 30_000): Promise<void> {
  const promise = provider?.readyPromise
  if (!promise || typeof promise.then !== 'function') return
  await withTimeout(
    promise,
    timeout,
    '服务初始化超时。请检查服务地址是否可访问，并确认 iServer 已开启 CORS。',
  )
}

/**
 * 监听 provider 的瓦片请求错误，只提示一次避免刷屏。
 * 用于暴露 CORS / 404 等常见服务问题。
 */
function bindProviderErrors(provider: any, label: string): void {
  try {
    if (provider?.errorEvent?.addEventListener) {
      let reported = false
      provider.errorEvent.addEventListener((error: any) => {
        if (reported) return
        reported = true
        pushToast(`${label}瓦片请求失败：${describeError(error)}`, 'warning', 5000)
      })
    }
  } catch {
    /* noop */
  }
}

/**
 * 旧版 iServer 的 map.json 可能缺少 originLeftTop。
 * ClientX 12 在地理坐标系且 visibleScales 非空时会用 origin 构造 TilingScheme，
 * 缺少该字段会抛错，异常被吞掉后 readyPromise 永久挂起。
 * 这里按地图左上角补一个弧度制 originLeftTop，保留服务端 visibleScales，
 * 保证比例尺与最大层级正确（直接清空 visibleScales 会导致高缩放级别请求 404）。
 */
function patchLegacyMapMetadata(C: any): void {
  const proto = C?.Resource?.prototype
  if (!proto || proto.__clientxMetadataPatched) return
  const original = proto.fetchJson
  if (typeof original !== 'function') return

  proto.__clientxMetadataPatched = true
  proto.fetchJson = async function (...args: any[]) {
    const json = await original.apply(this, args)
    const url: string = this?.url || ''
    const isDegree = json?.prjCoordSys?.coordUnit === 'DEGREE'
    if (
      json &&
      isDegree &&
      /\/rest\/maps\/[^/]+\.json/i.test(url) &&
      !json.originLeftTop &&
      json.bounds
    ) {
      const toRad = Math.PI / 180
      json.originLeftTop = {
        longitude: json.bounds.left * toRad,
        latitude: json.bounds.top * toRad,
      }
    }
    return json
  }
}

/**
 * 创建 iServer 影像 provider。
 * useGSG 强制使用全球经纬网格：旧版 iServer 的 map.json 不返回 originLeftTop，
 * ClientX 12 默认的比例尺网格分支会读 origin.longitude 抛错并让 readyPromise 永久挂起。
 * 缓存服务（有 tilesets）不受该参数影响。
 */
function createIServerImageryProvider(C: any, url: string): any {
  patchLegacyMapMetadata(C)
  return new C.SuperMapImageryProvider({ url, useGSG: true })
}

/**
 * 切换底图（iServer / 无）。
 * 新底图就绪后才移除旧底图，避免加载过程中出现空白；带并发锁与失败提示。
 */
export async function switchBaseMap(kind: BaseMapKind, url = appConfig.basemapService): Promise<boolean> {
  if (!viewer.value || !ready.value) return false
  if (baseBusy.value) return false

  const C = getClientX()
  const current = layers.value.find((item) => item.id === LAYER_IDS.base)

  if (kind === 'none') {
    if (current) {
      try {
        viewer.value.imageryLayers.remove(current.object, true)
      } catch {
        /* noop */
      }
      untrackImagery(current.object)
      removeItem(current.id)
    }
    baseMapKind.value = 'none'
    return true
  }

  baseBusy.value = true
  try {
    const finalUrl = ensureUrl(url, 'iServer 地图服务')
    const provider = createIServerImageryProvider(C, finalUrl)
    bindProviderErrors(provider, 'iServer 地图')

    await waitProviderReady(provider)

    const layer = new C.ImageryLayer(provider)
    viewer.value.imageryLayers.add(layer, 0)
    trackImagery(layer)

    if (current) {
      try {
        viewer.value.imageryLayers.remove(current.object, true)
      } catch {
        /* noop */
      }
      untrackImagery(current.object)
      removeItem(current.id)
    }

    addItem({
      id: LAYER_IDS.base,
      name: 'iServer 地图服务',
      kind: 'basemap',
      object: layer,
      visible: true,
      removable: false,
    })
    baseMapKind.value = kind
    pushToast('已加载 iServer 底图', 'success')
    return true
  } catch (error) {
    if (!current) baseMapKind.value = 'none'
    pushToast(`底图切换失败：${describeError(error)}`, 'error', 6000)
    return false
  } finally {
    baseBusy.value = false
  }
}

/**
 * 叠加一个 iServer 地图服务作为额外影像图层（可移除）。
 * 会等待 provider 就绪并监听瓦片错误；成功返回 ImageryLayer，失败返回 null。
 */
export async function addImageryService(url: string, name = 'iServer 地图服务'): Promise<any | null> {
  if (!viewer.value || layerBusy.value) return null
  const C = getClientX()
  layerBusy.value = true

  try {
    const finalUrl = ensureUrl(url, 'iServer 地图服务')
    const provider = createIServerImageryProvider(C, finalUrl)
    bindProviderErrors(provider, name)
    await waitProviderReady(provider)

    const layer = viewer.value.imageryLayers.addImageryProvider(provider)
    trackImagery(layer)
    addItem({
      id: nextLayerId('imagery'),
      name,
      kind: 'imagery',
      object: layer,
      visible: layer.show !== false,
      removable: true,
    })
    pushToast('地图服务加载成功', 'success')
    return layer
  } catch (error) {
    pushToast(`地图服务加载失败：${describeError(error)}`, 'error', 6000)
    return null
  } finally {
    layerBusy.value = false
  }
}

/**
 * 加载 MVT 矢量瓦片服务（全局仅保留一个，加载新服务时隐藏旧服务）。
 * 等待 readyPromise，最长 30 秒。
 */
export async function addMvtService(url: string): Promise<boolean> {
  if (!viewer.value || layerBusy.value) return false
  layerBusy.value = true

  try {
    const finalUrl = ensureUrl(url, 'MVT 服务')
    const current = mvtLayer.value
    if (current) current.show = false

    const mvt = viewer.value.scene.addVectorTilesMap({
      url: finalUrl,
      name: nextLayerId('mvt'),
      viewer: viewer.value,
      canvasWidth: 512,
    })

    if (mvt?.readyPromise) {
      await withTimeout(mvt.readyPromise, 30_000, 'MVT 服务初始化超时')
    }

    mvtLayer.value = mvt
    addItem({
      id: nextLayerId('mvt-layer'),
      name: 'MVT 矢量瓦片',
      kind: 'mvt',
      object: mvt,
      visible: true,
      removable: false,
    })
    pushToast('MVT 服务加载成功', 'success')
    return true
  } catch (error) {
    pushToast(`MVT 服务加载失败：${describeError(error)}`, 'error', 6000)
    return false
  } finally {
    layerBusy.value = false
  }
}

/**
 * 通过 scene.open 加载三维场景服务，返回的 S3M 图层会登记到 s3mLayers 和列表。
 * autoSetView 为 true 时飞向场景自带视角（手动加载时用）；初始化时传 false，
 * 避免场景把相机带到地下，导致底图看起来"消失"。
 * 非 3D 模式下新图层默认隐藏；超时 90 秒。
 */
export async function addSceneService(url: string, autoSetView = true): Promise<boolean> {
  if (!viewer.value || layerBusy.value) return false

  let finalUrl: string
  try {
    finalUrl = ensureUrl(url, '三维场景服务')
  } catch (error) {
    pushToast(`三维场景加载失败：${describeError(error)}`, 'error', 5000)
    return false
  }

  // 同一场景重复 open 会因图层重名报「添加S3M图层配置文件失败」，这里直接复用已加载结果
  const key = finalUrl.replace(/\/+$/, '')
  if (loadedSceneUrls.has(key)) {
    if (sceneMode.value !== '3D') setSceneMode('3D')
    const first = s3mLayers.value[0]
    if (first) {
      try {
        first.visible = true
      } catch {
        /* noop */
      }
      try {
        viewer.value.flyTo(first, { duration: 1.5 })
      } catch {
        /* noop */
      }
    }
    pushToast('该三维场景已加载，已切换并定位', 'info')
    return true
  }

  layerBusy.value = true

  try {
    // S3M 图层只能在三维场景中添加，二维/平面模式下先切回三维
    if (sceneMode.value !== '3D') {
      setSceneMode('3D')
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
    }

    const result = await withTimeout(
      viewer.value.scene.open(finalUrl, undefined, { autoSetView }),
      90_000,
      '三维场景加载超时',
    )

    const list = Array.isArray(result) ? result : result ? [result] : []
    const valid = list.filter(Boolean)
    if (valid.length === 0) throw new Error('服务未返回可用图层')

    loadedSceneUrls.add(key)
    s3mLayers.value = [...s3mLayers.value, ...valid]

    valid.forEach((layer: any, index: number) => {
      try {
        if (sceneMode.value !== '3D') layer.visible = false
      } catch {
        /* noop */
      }
      addItem({
        id: nextLayerId(`s3m-${index}`),
        name: layer?.name || layer?.layerName || `S3M 图层 ${index + 1}`,
        kind: 's3m',
        object: layer,
        visible: layer?.visible !== false,
        removable: false,
      })
    })

    pushToast(`三维场景加载成功，共 ${valid.length} 个图层`, 'success')
    return true
  } catch (error) {
    pushToast(`三维场景加载失败：${describeError(error)}`, 'error', 7000)
    return false
  } finally {
    layerBusy.value = false
  }
}

/** 数据服务要素保留的属性字段（与数据集字段取交集，避免 GeoJSON 过大）。 */
const DATA_FIELD_WHITELIST = ['SmID', 'NAME', 'S_SYS_NAME', 'N_COMMUNIT', 'N_TOWNOWNE', 'DEFECT_DES']

/** fetch + 状态码校验 + JSON 解析；空响应体返回 null（空数据集会返回空 body）。 */
async function fetchJson(url: string, init?: RequestInit): Promise<any> {
  const response = await fetch(url, init)
  if (!response.ok) throw new Error(`请求失败：${response.status} ${response.statusText}`)
  const text = await response.text()
  if (!text) return null
  return JSON.parse(text)
}

/** 读取数据服务的数据源与数据集列表；可指定优先数据源，未指定时取第一个。 */
async function listDataServiceDatasets(
  baseUrl: string,
  preferredDatasource = '',
): Promise<{ datasource: string; datasets: string[] }> {
  let datasource = preferredDatasource
  if (!datasource) {
    const info = await fetchJson(`${baseUrl}/datasources.json`)
    datasource = info?.datasourceNames?.[0]
  }
  if (!datasource) throw new Error('数据服务中没有数据源')

  const datasetInfo = await fetchJson(
    `${baseUrl}/datasources/name/${encodeURIComponent(datasource)}/datasets.json`,
  )
  return { datasource, datasets: datasetInfo?.datasetNames ?? [] }
}

/** 取数据集字段与白名单的交集，保留服务端字段大小写。 */
async function resolveDataFields(
  baseUrl: string,
  datasource: string,
  dataset: string,
): Promise<string[]> {
  const info = await fetchJson(
    `${baseUrl}/datasources/name/${encodeURIComponent(datasource)}/datasets/name/${encodeURIComponent(dataset)}/fields.json`,
  )
  const names: string[] = info?.fieldNames ?? []
  const lower = new Map<string, string>(
    names.map((name) => [name.toLowerCase(), name] as [string, string]),
  )
  return DATA_FIELD_WHITELIST.map((name) => lower.get(name.toLowerCase())).filter(
    (name): name is string => Boolean(name),
  )
}

/**
 * 通过数据服务要素查询接口导出 GeoJSON。
 * iServer 的 features.geojson 固定只返回 20 条，这里先用 featureResults 建查询结果，
 * 再取该结果的 .geojson 输出，可拿到全部要素。
 */
async function queryDatasetGeoJSON(
  baseUrl: string,
  datasource: string,
  dataset: string,
  fields: string[],
): Promise<any> {
  const queryParameter: any = {
    name: dataset,
    queryParams: [{ name: 'SmID', value: '>=0' }],
  }
  if (fields.length > 0) queryParameter.fields = fields

  const created = await fetchJson(`${baseUrl}/featureResults.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      datasetNames: [`${datasource}:${dataset}`],
      getFeatureMode: 'SQL',
      queryParameter,
      maxFeatures: 50_000,
    }),
  })

  const location: string | undefined = created?.newResourceLocation
  if (!location) throw new Error(`${dataset} 查询失败`)

  return fetchJson(location.replace(/\.json$/i, '.geojson'))
}

/** 数据服务要素样式：点缩小、线加粗改色，避免被底图淹没。 */
function styleDataEntities(C: any, dataSource: any): void {
  dataSource?.entities?.values?.forEach((entity: any) => {
    if (entity.billboard) {
      entity.billboard.scale = 0.45
      entity.billboard.disableDepthTestDistance = Number.POSITIVE_INFINITY
    }
    if (entity.polyline) {
      entity.polyline.width = 2
      entity.polyline.material = C.Color.fromCssColorString('#ffb703')
    }
  })
}

/**
 * 加载 iServer 数据服务：自动发现数据源与数据集，查询要素后以 GeoJSON 上图。
 * 每个数据集对应一个可显隐 / 定位 / 移除的图层。
 */
export async function addDataService(url: string): Promise<boolean> {
  if (!viewer.value || layerBusy.value) return false

  let baseUrl: string
  try {
    baseUrl = ensureUrl(url, '数据服务').replace(/\/+$/, '')
  } catch (error) {
    pushToast(`数据服务加载失败：${describeError(error)}`, 'error', 5000)
    return false
  }

  const C = getClientX()
  layerBusy.value = true

  try {
    const listed = await listDataServiceDatasets(baseUrl, appConfig.dataSourceName)
    const datasource = listed.datasource
    const datasets = appConfig.dataDatasets.length > 0 ? appConfig.dataDatasets : listed.datasets
    if (datasets.length === 0) throw new Error('数据服务中没有数据集')

    let added = 0
    for (const dataset of datasets) {
      const fields = await resolveDataFields(baseUrl, datasource, dataset)
      const geojson = await queryDatasetGeoJSON(baseUrl, datasource, dataset, fields)
      if (!geojson?.features?.length) continue

      // iServer 返回的 GeoJSON 带额外顶层字段，ClientX 直接解析会得到 0 个实体，需重建标准集合
      const collection = { type: 'FeatureCollection', features: geojson.features }
      const dataSource = await C.GeoJsonDataSource.load(collection, { clampToGround: false })
      styleDataEntities(C, dataSource)
      await viewer.value.dataSources.add(dataSource)

      addItem({
        id: nextLayerId('data'),
        name: `${datasource}:${dataset}`,
        kind: 'geojson',
        object: dataSource,
        visible: true,
        removable: true,
      })
      added++
    }

    if (added === 0) throw new Error('数据集中没有可显示的要素')
    pushToast(`数据服务加载成功，共 ${added} 个数据集`, 'success')
    return true
  } catch (error) {
    pushToast(`数据服务加载失败：${describeError(error)}`, 'error', 6000)
    return false
  } finally {
    layerBusy.value = false
  }
}

/**
 * 切换图层显隐。
 * S3M 用 visible，其余用 show；二维模式下打开三维图层会给出提示。
 */
export function toggleLayer(id: string): void {
  if (!viewer.value) return
  const item = layers.value.find((layer) => layer.id === id)
  if (!item) return

  const next = !item.visible
  try {
    if (item.kind === 's3m') {
      if (sceneMode.value !== '3D' && next) {
        pushToast('二维模式下三维图层不可见，切回 3D 后恢复', 'warning')
      }
      item.object.visible = next
    } else {
      item.object.show = next
    }
  } catch (error) {
    pushToast(`图层显隐失败：${describeError(error)}`, 'error')
    return
  }
  patchItem(id, { visible: next })
}

/**
 * 按矩形范围估算相机高度：把经纬跨度换算成米，再按相机垂直视场角
 * 反推「刚好装下该范围」的视距，并留 20% 余量。
 * 小范围（几百米）不会再飞到几千米高空，大范围也不会贴地。
 */
function heightForRectangle(C: any, rectangle: any, instance: any): number {
  const center = C.Rectangle.center(rectangle)
  const radius = C.Ellipsoid?.WGS84?.maximumRadius || 6_378_137
  const widthRad =
    typeof C.Rectangle.computeWidth === 'function'
      ? C.Rectangle.computeWidth(rectangle)
      : rectangle.east - rectangle.west
  const heightRad =
    typeof C.Rectangle.computeHeight === 'function'
      ? C.Rectangle.computeHeight(rectangle)
      : rectangle.north - rectangle.south

  const span = Math.max(
    widthRad * radius * Math.cos(center?.latitude ?? 0),
    heightRad * radius,
    1,
  )

  const fov = instance?.camera?.frustum?.fov
  const halfFov = typeof fov === 'number' && fov > 0 ? fov / 2 : Math.PI / 6
  const height = (span / 2 / Math.tan(halfFov)) * 1.2

  return Math.min(Math.max(height, 300), 20_000_000)
}

/** 按矩形范围把相机飞到其中心上方合适的视距。 */
function flyToRectangle(rectangle: any): void {
  if (!rectangle || !viewer.value) return
  const C = getClientX()
  const center = C.Rectangle.center(rectangle)
  if (!center) return
  viewer.value.camera.flyTo({
    destination: C.Cartesian3.fromRadians(
      center.longitude,
      center.latitude,
      heightForRectangle(C, rectangle, viewer.value),
    ),
    duration: 1.5,
  })
}

/**
 * 定位到指定图层：三维/数据源用 flyTo，影像与 MVT 按自身矩形范围自适应视距；
 * 定位失败给出提示。
 */
export function flyToLayer(id: string): void {
  if (!viewer.value) return
  const item = layers.value.find((layer) => layer.id === id)
  if (!item) return

  try {
    if (item.kind === 's3m' || item.kind === 'geojson' || item.kind === 'custom') {
      viewer.value.flyTo(item.object, { duration: 1.5 })
      return
    }
    if (item.kind === 'imagery' || item.kind === 'basemap') {
      flyToRectangle(item.object?.imageryProvider?.rectangle)
      return
    }
    if (item.kind === 'mvt') {
      flyToRectangle(item.object?.rectangle)
    }
  } catch {
    pushToast('无法定位到该图层', 'warning')
  }
}

/**
 * 移除可移除图层：影像走 imageryLayers，其余走 dataSources。
 */
export function removeLayer(id: string): void {
  if (!viewer.value) return
  const item = layers.value.find((layer) => layer.id === id)
  if (!item || !item.removable) return

  try {
    if (item.kind === 'imagery' || item.kind === 'basemap') {
      viewer.value.imageryLayers.remove(item.object, true)
      untrackImagery(item.object)
      if (item.kind === 'basemap') baseMapKind.value = 'none'
    } else {
      viewer.value.dataSources.remove(item.object, true)
    }
    removeItem(id)
    pushToast('图层已移除', 'success')
  } catch (error) {
    pushToast(`图层移除失败：${describeError(error)}`, 'error')
  }
}

/**
 * 初始化图层栈：iServer 底图 → iServer 地图服务 → 数据服务 → 三维场景服务。
 * 初始视角由 appConfig.initialView 决定，三维场景加载完成后恢复该视角。
 * 需在 Viewer ready 之后调用。
 */
export async function initLayers(): Promise<void> {
  if (!viewer.value) return
  loadedSceneUrls.clear()
  ownImageryLayers.length = 0

  if (appConfig.basemapService) {
    await switchBaseMap('iserver', appConfig.basemapService)
  } else {
    await switchBaseMap('none')
  }

  if (appConfig.mapService) {
    const name =
      appConfig.mapService.split('?')[0].split('/').filter(Boolean).pop() || 'iServer 地图服务'
    await addImageryService(appConfig.mapService, name)
  }

  if (appConfig.dataService) {
    await addDataService(appConfig.dataService)
  }

  /** 恢复初始视角，并把自有影像层重新置顶（场景会自带一层全球影像）。 */
  const focus = (): void => {
    ownImageryLayers.forEach((layer) => {
      try {
        if (viewer.value?.imageryLayers.contains(layer)) {
          viewer.value.imageryLayers.raiseToTop(layer)
        }
      } catch {
        /* noop */
      }
    })
    goHome()
  }

  if (appConfig.sceneService) {
    // scene.open 结束后仍可能再应用一次场景自带视角，延迟恢复目标视角
    void addSceneService(appConfig.sceneService, false).then((ok) => {
      if (ok) window.setTimeout(focus, 800)
    })
  } else {
    window.setTimeout(focus, 300)
  }
}

/** 场景模式变化时同步 S3M 显隐：仅三维模式可见，并同步图层列表按钮状态。 */
watch(sceneMode, (mode) => {
  const visible = mode === '3D'
  s3mLayers.value.forEach((layer) => {
    try {
      layer.visible = visible
    } catch {
      /* noop */
    }
  })
  layers.value = layers.value.map((item) =>
    item.kind === 's3m' && item.visible !== visible ? { ...item, visible } : item,
  )
})
