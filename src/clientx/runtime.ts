/**
 * ClientX 运行时入口：负责 SDK 命名空间导出、可用性探测、
 * 通用错误文案转换与 Promise 超时包装。
 */
import * as ClientXModule from '@supermapgis/clientx'

const ClientX: any = ClientXModule

if (typeof window !== 'undefined') {
  window.ClientX = ClientX
}

/**
 * ClientX 运行库未加载时抛出的专用错误。
 * 便于上层区分「SDK 没装好」和「业务逻辑出错」。
 */
export class ClientXUnavailableError extends Error {
  constructor(message = 'ClientX 运行库未加载') {
    super(message)
    this.name = 'ClientXUnavailableError'
  }
}

/**
 * 判断 ClientX 是否可用：以 Viewer 构造函数是否存在作为标志。
 * 注意这里不抛错，适合在渲染前做能力探测。
 */
export function isClientXReady(): boolean {
  return Boolean(ClientX && typeof ClientX.Viewer === 'function')
}

/**
 * 获取 ClientX 命名空间（等同于 `import * as C from '@supermapgis/clientx'`）。
 * 不可用时抛出 ClientXUnavailableError，调用方需自行 try/catch 或先调 isClientXReady。
 */
export function getClientX(): any {
  if (!isClientXReady()) {
    throw new ClientXUnavailableError(
      'ClientX 模块未正确加载。请确认已安装 @supermapgis/clientx，并在 vite.config.ts 中配置 @supermapgis/vite-plugin-loadsdk。',
    )
  }
  return ClientX
}

/**
 * 探测当前浏览器是否支持 WebGL，用临时 canvas 试创建上下文。
 * 用于在初始化地球前给出友好提示，避免直接白屏。
 */
export function hasWebGL(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')),
    )
  } catch {
    return false
  }
}

/**
 * 把任意异常统一转成可展示的文案。
 * 兼容 Error、字符串、以及 ClientX 常见的 `{ message }` 结构。
 */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message)
  }
  return '未知错误'
}

/**
 * 给 Promise 加超时保护，超时用指定文案 reject。
 * 主要用于 iServer / 三维服务初始化，防止网络异常时界面一直 loading。
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(message)), ms)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        window.clearTimeout(timer)
        reject(error)
      },
    )
  })
}
