/**
 * 磁盘同步的触发点：窗口重新获得焦点、页面重新可见、从速览恢复，外加低频轮询。
 *
 * 前三个时机覆盖「用户刚切回来」，轮询覆盖「没人操作、文件在后台被改」——
 * git checkout / git pull、别的编辑器或 agent 写盘都不会派发任何事件。
 * 轮询只在页面可见且确实有 file 标签时才发请求：面板常驻在 DSH 窗口里，
 * 为一个看不见的窗口反复 stat 只是白花请求。
 */

import { workspace } from './monaco/workspace'

/** 3s：足够跟上 git 操作，又不至于让远程工作区被 stat 淹没 */
const POLL_MS = 3000

export function watchDiskChanges(): () => void {
  const disposers: Array<() => void> = []

  const poke = () => {
    void workspace.syncOpenFiles()
  }

  // 从别的窗口切回来，是最常见的「文件刚被改过」时刻
  window.addEventListener('focus', poke)
  disposers.push(() => window.removeEventListener('focus', poke))

  const onVisibility = () => {
    if (document.visibilityState === 'visible') poke()
  }
  document.addEventListener('visibilitychange', onVisibility)
  disposers.push(() => document.removeEventListener('visibilitychange', onVisibility))

  // Window 从速览恢复时派发；不一定和 focus 同时到
  window.addEventListener('dsv:resumed', poke)
  disposers.push(() => window.removeEventListener('dsv:resumed', poke))

  const timer = window.setInterval(() => {
    if (document.visibilityState !== 'visible') return
    if (!workspace.hasFileTabs()) return
    poke()
  }, POLL_MS)
  disposers.push(() => window.clearInterval(timer))

  return () => {
    for (const dispose of disposers) {
      try {
        dispose()
      } catch {
        /* ignore */
      }
    }
  }
}