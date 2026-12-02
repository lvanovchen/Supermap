/**
 * 全局常量：图层 id、数据源名称、配色、工具操作提示。
 * 集中管理避免各 composable 里散落魔法字符串。
 */
export const LAYER_IDS = {
  base: 'layer-basemap',
  mvt: 'layer-mvt',
} as const

export const DATA_SOURCE_NAMES = {
  drawn: 'demo-drawn',
  measure: 'demo-measure',
  analysis: 'demo-analysis',
} as const

export const COLORS = {
  point: [1.0, 0.82, 0.4, 1.0],
  line: [0.94, 0.28, 0.44, 1.0],
  polygon: [0.02, 0.84, 0.63, 1.0],
  measure: [0.0, 0.9, 1.0, 1.0],
  buffer: [1.0, 0.62, 0.11, 1.0],
  analysis: [0.55, 0.36, 0.96, 1.0],
  labelText: [1.0, 1.0, 1.0, 1.0],
  labelBg: [0.03, 0.07, 0.13, 0.82],
} as const

export type Rgba = readonly [number, number, number, number]

/**
 * 按 RGBA 数组创建 ClientX Color。
 * 构造失败时退回白色，保证样式代码不会因颜色异常中断。
 */
export function makeColor(C: any, rgba: Rgba): any {
  try {
    return new C.Color(rgba[0], rgba[1], rgba[2], rgba[3])
  } catch {
    return C.Color.WHITE
  }
}

export const TOOL_TIPS: Record<string, string> = {
  'draw-point': '点击地图添加点，再次点击工具按钮退出。',
  'draw-line': '左键添加节点，右键结束；Esc 取消当前图形。',
  'draw-polygon': '左键添加节点，右键结束；Esc 取消当前图形。',
  'measure-distance': '左键添加测量节点，右键结束；Esc 取消当前测量。',
  'measure-area': '左键添加边界节点，右键结束；Esc 取消当前测量。',
  query: '点击地图拾取要素，再次点击工具按钮退出。',
  'buffer-pick': '点击地图选择缓冲中心点。',
  'viewshed-pick': '点击地图放置可视域观察点。',
}
