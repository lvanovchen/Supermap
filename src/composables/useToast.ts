/**
 * 全局轻提示（Toast）：维护提示队列，支持自动消失与手动关闭。
 * 其他模块通过 pushToast 报错或反馈操作结果。
 */
import { ref } from 'vue'

export type ToastType = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: number
  type: ToastType
  message: string
}

export const toasts = ref<ToastItem[]>([])

let seq = 0

/** 按 id 移除一条提示（手动关闭或定时器到期时调用）。 */
export function dismissToast(id: number): void {
  toasts.value = toasts.value.filter((item) => item.id !== id)
}

/**
 * 弹出一条全局提示，返回其 id。
 * duration > 0 时自动消失；传 0 表示常驻，需手动 dismissToast。
 */
export function pushToast(message: string, type: ToastType = 'info', duration = 3200): number {
  const id = ++seq
  toasts.value = [...toasts.value, { id, type, message }]
  if (duration > 0) {
    window.setTimeout(() => dismissToast(id), duration)
  }
  return id
}

/** Composable 形式统一导出，方便组件里解构使用。 */
export function useToast() {
  return { toasts, pushToast, dismissToast }
}
