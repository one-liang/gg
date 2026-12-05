import { gsap } from 'gsap'
import { onMounted, onUnmounted, type Ref } from 'vue'

/**
 * 在元件掛載後建立限定在 scope 元素內的 gsap.context()，卸載時 revert()。
 * 依 GSAP 文件，Vue 要傳 DOM 元素（ref.value），不是 ref 物件本身，
 * 所以要等 onMounted 之後才能建立。
 *
 * setup 裡建立的動畫會被收進 context；之後在事件處理中建立的動畫，
 * 請用回傳的 run() 包起來，離開時一樣會被清掉。
 */
export function useGsap(
  scope: Ref<Element | null | undefined>,
  setup?: (context: gsap.Context) => void,
) {
  let context: gsap.Context | null = null

  onMounted(() => {
    context = gsap.context((self) => setup?.(self), scope.value ?? undefined)
  })

  onUnmounted(() => {
    context?.revert()
    context = null
  })

  /** 在 context 內執行 fn，讓之後產生的動畫也會被收進來。 */
  function run<T>(fn: () => T): T | undefined {
    if (!context) return undefined
    return context.add(fn)
  }

  return { run, getContext: () => context }
}
