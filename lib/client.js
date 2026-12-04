/**
 * dsh-ui-hide — Client half.
 *
 * One command hides every element of the DSH window except the background
 * layers behind the application root (the wallpaper engine's `.we-layer`,
 * its scrim, and any other fixed layer with a negative z-index), and the same
 * command restores the interface.
 *
 * How the hiding works
 *   `#root` (the React application root) and every other `<body>` child that is
 *   not a background layer receive `data-dsh-ui-hide` while `<html>` carries
 *   `data-dsh-ui-hidden`; one injected stylesheet turns those nodes
 *   `visibility: hidden`. `visibility` is used instead of `display`/`opacity`
 *   on purpose: it keeps layout, scroll offsets, editor contents and React
 *   state untouched, and a descendant may opt back in with
 *   `data-dsh-ui-keep` — which is exactly what the unlock gate does, even
 *   though it lives inside the hidden root.
 *
 * Unlock gate
 *   When a password is configured, the restore command opens a centered gate
 *   rendered into the frame-wide `shell.overlay` slot. The password itself is
 *   verified by the Host half; the browser only learns `hasPassword`.
 *
 * Persistence
 *   All durable state (persist flag, last hidden state, password digest) lives
 *   in the Host half, because DSH Desktop listens on a fresh loopback port on
 *   every launch and browser storage is per-origin.
 */

window.__ModuleLoader__.load({
  id: 'dsh-ui-hide',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Route family served by the Host half. */
    const BASE = '/dsh-ui-hide'
    const HIDDEN_ATTR = 'data-dsh-ui-hidden'
    const NODE_ATTR = 'data-dsh-ui-hide'
    const KEEP_ATTR = 'data-dsh-ui-keep'
    /** The unlock gate closes itself after this long without input. */
    const GATE_IDLE_MS = 30_000
    /** Set while the unlock gate is open, so the drag strip can step aside. */
    const GATE_ATTR = 'data-dsh-ui-gate'
    const DRAG_ATTR = 'data-dsh-ui-drag'
    const DRAG_TOP_ATTR = 'data-dsh-ui-drag-top'
    const CLICK_ATTR = 'data-dsh-ui-click'
    /** Set while "click the interface to restore" is enabled. */
    const CLICK_MODE_ATTR = 'data-dsh-ui-click-reveal'
    const STYLE_ID = 'dsh-ui-hide-style'
    const COMMAND_ID = 'dsh-ui-hide.toggle'
    const SECTION_ID = 'dsh-ui-hide'

    // ── Text ─────────────────────────────────────────────────────────────────
    const DICT = {
      zh: {
        'nav.label': '界面隐藏',
        'command.label': '隐藏 / 显示 DSH 界面（只留背景）',
        'command.alias1': '隐藏界面',
        'command.alias2': '沉浸模式',
        'command.alias3': '只显示背景',
        'settings.title': '界面隐藏',
        'settings.description':
          '一键隐藏 DSH 的全部界面元素，只保留背景（例如壁纸）。再按一次快捷键即可恢复。',
        'settings.shortcut.label': '快捷键',
        'settings.shortcut.hint': '点右侧按钮后按下新的组合键即可修改，也可以在「设置 → 通用 → 快捷键」里统一管理。',
        'settings.shortcut.change': '修改',
        'settings.shortcut.set': '设置',
        'settings.shortcut.cancel': '取消',
        'settings.shortcut.recording': '请按下新的组合键（Esc 取消，Backspace 清除绑定）',
        'settings.shortcut.unbound': '未绑定',
        'settings.shortcut.issue': '这个组合不可用：{reason}',
        'settings.shortcut.issueReserved': '系统或浏览器保留了这个组合',
        'settings.shortcut.issueModifier': '至少需要一个 Ctrl / Alt / Shift / Cmd',
        'settings.shortcut.issueUnsupported': '这个组合不受支持',
        'settings.shortcut.conflict': '与已在使用的命令冲突：{commands}',
        'settings.shortcut.saved': '快捷键已更新。',
        'settings.shortcut.failed': '保存失败，请再试一次。',
        'settings.shortcut.unavailable': '快捷键服务不可用，无法修改。',
        'settings.shortcut.error':
          '快捷键命令注册失败（可能与已有快捷键冲突）。请在「设置 → 通用 → 快捷键」里手动绑定一条组合。',
        'settings.persist.label': '重启后保持隐藏',
        'settings.persist.hint': '开启后，下次启动时保持退出时的隐藏状态。',
        'settings.idleHide.label': '空闲自动隐藏',
        'settings.idleHide.hint': '超过设定时长没有操作时自动隐藏；恢复方式与快捷键一致（有密码先验证）。',
        'settings.idleMinutes.label': '空闲时长',
        'settings.idleMinutes.hint': '多久没有操作后隐藏，1–60 分钟。',
        'settings.idleMinutes.unit': '分钟',
        'settings.idleCountsAgent.label': 'AI 输出视为活动',
        'settings.idleCountsAgent.hint': '开启后，AI 正在输出（界面持续变化）期间不计入空闲时间。',
        'settings.anyKeyReveal.label': '按任意键恢复',
        'settings.anyKeyReveal.hint': '开启后，隐藏时按任意键即可恢复（和按快捷键效果一致，单独按修饰键不算）。',
        'settings.clickReveal.label': '点击界面恢复',
        'settings.clickReveal.hint': '开启后，隐藏时点击窗口即可恢复（和按快捷键效果一致），仅顶部 40px 为拖动区。',
        'settings.password.title': '取消隐藏密码',
        'settings.password.statusSet': '已设置：取消隐藏前需要输入密码。',
        'settings.password.statusUnset': '未设置：直接按快捷键即可恢复界面。',
        'settings.password.new': '新密码',
        'settings.password.confirm': '确认密码',
        'settings.password.set': '设置密码',
        'settings.password.clear': '清除密码',
        'settings.password.mismatch': '两次输入的密码不一致。',
        'settings.password.empty': '密码不能为空。',
        'settings.password.saved': '密码已设置。',
        'settings.password.cleared': '密码已清除。',
        'settings.password.failed': '保存失败，请稍后再试。',
        'settings.password.recoveryTitle': '忘记密码？',
        'settings.password.recoveryBefore': '先退出 DSH，删除 ',
        'settings.password.recoveryAfter': '，再启动即可恢复界面（密码也会一并清除）。',
        'settings.saveFailed': '操作失败，请确认插件宿主半边仍在运行。',
        'settings.hostRestart': '这次改动只在页面里生效：插件宿主半边是旧版本，请完全退出并重启 DSH 后再设置一次。',
        'settings.stateError':
          '无法连接插件宿主半边，隐藏状态与密码是否生效未知。请确认插件仍启用后刷新窗口。',
        'gate.title': '输入密码以显示界面',
        'gate.hint': '界面当前处于隐藏状态。',
        'gate.placeholder': '取消隐藏密码',
        'gate.wrong': '密码不正确。',
        'gate.error': '验证失败，请稍后再试。',
        'gate.locked': '尝试次数过多，请 {s} 秒后再试。',
        'gate.hostDown': '无法连接插件宿主半边，密码暂时无法验证。',
        'gate.force': '仍然显示界面',
        'gate.submit': '显示界面',
        'gate.checking': '验证中…',
        'gate.cancel': '保持隐藏',
        'common.on': '打开',
        'common.off': '关闭',
      },
      en: {
        'nav.label': 'Interface hide',
        'command.label': 'Hide / show the DSH interface (background only)',
        'command.alias1': 'hide interface',
        'command.alias2': 'immersive mode',
        'command.alias3': 'background only',
        'settings.title': 'Interface hide',
        'settings.description':
          'Hide every DSH interface element with one shortcut, leaving only the background (a wallpaper, for example). Press the shortcut again to restore the interface.',
        'settings.shortcut.label': 'Shortcut',
        'settings.shortcut.hint':
          'Press the button and then the new combination to change it; Settings → General → Shortcuts manages it too.',
        'settings.shortcut.change': 'Change',
        'settings.shortcut.set': 'Set',
        'settings.shortcut.cancel': 'Cancel',
        'settings.shortcut.recording': 'Press the new combination (Esc cancels, Backspace clears the binding)',
        'settings.shortcut.unbound': 'Not bound',
        'settings.shortcut.issue': 'That combination is not usable: {reason}',
        'settings.shortcut.issueReserved': 'the system or the browser reserves it',
        'settings.shortcut.issueModifier': 'it needs at least one of Ctrl / Alt / Shift / Cmd',
        'settings.shortcut.issueUnsupported': 'it is not supported',
        'settings.shortcut.conflict': 'It conflicts with: {commands}',
        'settings.shortcut.saved': 'Shortcut updated.',
        'settings.shortcut.failed': 'Could not save. Try again.',
        'settings.shortcut.unavailable': 'The shortcut service is unavailable, so it cannot be changed.',
        'settings.shortcut.error':
          'The shortcut command could not be registered (a conflict, most likely). Bind a combination for it in Settings → General → Shortcuts.',
        'settings.persist.label': 'Stay hidden after restart',
        'settings.persist.hint': 'When on, the next launch keeps the hidden state DSH quit in.',
        'settings.idleHide.label': 'Idle auto-hide',
        'settings.idleHide.hint':
          'Hides the interface after the configured time without activity; restoring works exactly like the shortcut (password first when one is set).',
        'settings.idleMinutes.label': 'Idle time',
        'settings.idleMinutes.hint': 'Minutes without activity before hiding, 1–60.',
        'settings.idleMinutes.unit': 'minutes',
        'settings.idleCountsAgent.label': 'Count AI output as activity',
        'settings.idleCountsAgent.hint':
          'When on, ongoing AI output (the interface keeps changing) does not count as idle time.',
        'settings.anyKeyReveal.label': 'Any key to restore',
        'settings.anyKeyReveal.hint':
          'When on, pressing any key restores the hidden interface exactly like the shortcut (modifier-only presses do not count).',
        'settings.clickReveal.label': 'Click to restore',
        'settings.clickReveal.hint':
          'When on, clicking the hidden window restores the interface exactly like the shortcut; only the top 40px stays a drag area.',
        'settings.password.title': 'Unlock password',
        'settings.password.statusSet': 'Set: the password is required before restoring the interface.',
        'settings.password.statusUnset': 'Not set: the shortcut restores the interface directly.',
        'settings.password.new': 'New password',
        'settings.password.confirm': 'Confirm password',
        'settings.password.set': 'Set password',
        'settings.password.clear': 'Clear password',
        'settings.password.mismatch': 'The two passwords do not match.',
        'settings.password.empty': 'The password cannot be empty.',
        'settings.password.saved': 'Password saved.',
        'settings.password.cleared': 'Password cleared.',
        'settings.password.failed': 'Could not save. Try again.',
        'settings.password.recoveryTitle': 'Forgot the password?',
        'settings.password.recoveryBefore': 'Quit DSH, delete ',
        'settings.password.recoveryAfter': ', then start again to restore the interface (the password is removed too).',
        'settings.saveFailed': 'The operation failed. Check that the plugin Host half is running.',
        'settings.hostRestart':
          'Applied in the page only: the plugin Host half is older, so quit DSH completely, start it again, and set it once more.',
        'settings.stateError':
          'The plugin Host half is unreachable, so the hidden state and password are unknown. Confirm the plugin is still enabled, then reload the window.',
        'gate.title': 'Enter the password to show the interface',
        'gate.hint': 'The interface is currently hidden.',
        'gate.placeholder': 'Unlock password',
        'gate.wrong': 'Incorrect password.',
        'gate.error': 'Verification failed. Try again.',
        'gate.locked': 'Too many attempts. Wait {s}s and try again.',
        'gate.hostDown': 'The plugin Host half is unreachable, so the password cannot be verified right now.',
        'gate.force': 'Show the interface anyway',
        'gate.submit': 'Show interface',
        'gate.checking': 'Checking…',
        'gate.cancel': 'Stay hidden',
        'common.on': 'on',
        'common.off': 'off',
      },
    }

    let localeId = 'en'

    function isZh() {
      return String(localeId).toLowerCase().startsWith('zh')
    }

    function tt(key, params) {
      const dict = isZh() ? DICT.zh : DICT.en
      let text = dict[key]
      if (text === undefined) text = DICT.en[key]
      if (text === undefined) return key
      if (params) {
        for (const name of Object.keys(params)) text = text.replace('{' + name + '}', String(params[name]))
      }
      return text
    }

    // ── Store ────────────────────────────────────────────────────────────────
    const store = {
      ready: false,
      state: {
        persist: false,
        hidden: false,
        hasPassword: false,
        clickReveal: false,
        anyKeyReveal: false,
        idleHide: false,
        idleMinutes: 5,
        idleCountsAgent: true,
      },
      stateError: false,
      gate: null, // null | { busy: boolean, error: string, lockedUntil: number, hostDown: boolean }
      shortcutKeys: '',
      shortcutError: false,
      editing: false,
      editMessage: '',
      editKind: 'info',
      message: '',
      messageKind: 'info',
      listeners: new Set(),
    }

    function emit(patch) {
      Object.assign(store, patch)
      for (const listener of Array.from(store.listeners)) {
        try {
          listener()
        } catch {
          /* a broken subscriber must not break the others */
        }
      }
    }

    function subscribe(listener) {
      store.listeners.add(listener)
      return () => {
        store.listeners.delete(listener)
      }
    }

    function useStore() {
      const [, bump] = React.useState(0)
      React.useEffect(
        () =>
          subscribe(() => {
            bump((n) => n + 1)
          }),
        [],
      )
      return store
    }

    // ── Host API ─────────────────────────────────────────────────────────────
    async function request(method, sub, body) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null
      const timer = controller
        ? (typeof window !== 'undefined' ? window : globalThis).setTimeout(() => controller.abort(), 4000)
        : 0
      const init = { method, credentials: 'same-origin', cache: 'no-store' }
      if (controller) init.signal = controller.signal
      if (body !== undefined) {
        init.headers = { 'content-type': 'application/json' }
        init.body = JSON.stringify(body)
      }
      try {
        const response = await fetch(BASE + sub, init)
        let data = null
        try {
          data = await response.json()
        } catch {
          data = null
        }
        return { ok: response.ok, status: response.status, data }
      } finally {
        if (timer) (typeof window !== 'undefined' ? window : globalThis).clearTimeout(timer)
      }
    }

    async function loadState() {
      try {
        const result = await request('GET', '/state')
        if (!result.ok || !result.data) return null
        return {
          persist: result.data.persist === true,
          hidden: result.data.hidden === true,
          hasPassword: result.data.hasPassword === true,
          clickReveal:
            typeof result.data.clickReveal === 'boolean' ? result.data.clickReveal : store.state.clickReveal,
          anyKeyReveal:
            typeof result.data.anyKeyReveal === 'boolean' ? result.data.anyKeyReveal : store.state.anyKeyReveal,
          idleHide: typeof result.data.idleHide === 'boolean' ? result.data.idleHide : store.state.idleHide,
          idleMinutes:
            typeof result.data.idleMinutes === 'number' && Number.isFinite(result.data.idleMinutes)
              ? Math.min(60, Math.max(1, Math.round(result.data.idleMinutes)))
              : store.state.idleMinutes,
          idleCountsAgent:
            typeof result.data.idleCountsAgent === 'boolean'
              ? result.data.idleCountsAgent
              : store.state.idleCountsAgent,
        }
      } catch {
        return null
      }
    }

    function patchState(patch) {
      return request('PUT', '/state', patch).catch(() => null)
    }

    function storePassword(password) {
      return request('POST', '/password', { password }).catch(() => null)
    }

    function verifyPassword(password) {
      return request('POST', '/password/verify', { password }).catch(() => ({ ok: false, status: 0, data: null }))
    }

    // ── Hide engine ──────────────────────────────────────────────────────────
    let observer = null
    let retagFrame = 0

    // The three window buttons are Electron's native `titleBarOverlay` on Windows,
    // not DOM: no stylesheet can remove them. DSH's preload derives their colors
    // from a hidden probe span and forwards them to the main process whenever the
    // body, head, or language changes, so making that probe transparent yields
    // invisible — still clickable — buttons over the wallpaper.
    let captionProbe = null
    let captionBackup = null

    function findCaptionProbe() {
      if (captionProbe && document.contains(captionProbe)) return captionProbe
      captionProbe = null
      if (!document.body) return null
      for (const el of Array.from(document.body.children)) {
        if (el.tagName !== 'SPAN') continue
        // The preload's probe carries the sidebar-fill token in its inline style.
        // Match the token itself: the serialized style attribute uses `prop: value`
        // spacing, so matching `position:fixed` verbatim never matches.
        const inline = el.getAttribute('style') || ''
        if (!inline.includes('--dsw-specific-sidebar-fill')) continue
        captionProbe = el
        break
      }
      return captionProbe
    }

    function nudgeCaption() {
      try {
        // The preload listens for body style mutations, then re-reads the probe and
        // forwards the colors to `setTitleBarOverlay`; any new value triggers it.
        document.body.style.setProperty('--dsh-ui-hide-caption', String(Date.now()))
      } catch {
        /* best effort */
      }
    }

    function applyCaptionTransparency(hidden) {
      const probe = findCaptionProbe()
      if (!probe) return
      try {
        if (hidden) {
          if (captionBackup === null) {
            captionBackup = { background: probe.style.backgroundColor, color: probe.style.color }
          }
          probe.style.backgroundColor = 'transparent'
          probe.style.color = 'transparent'
        } else if (captionBackup !== null) {
          probe.style.backgroundColor = captionBackup.background
          probe.style.color = captionBackup.color
          captionBackup = null
        } else {
          return
        }
        nudgeCaption()
      } catch {
        /* the caption bridge belongs to the preload; never let it break hiding */
      }
    }

    function viewportUsable() {
      return typeof innerWidth === 'number' && typeof innerHeight === 'number' && innerWidth > 0 && innerHeight > 0
    }


    /**
     * One background layer: fixed, negative z-index, and covering the viewport.
     * This matches the wallpaper engine's `.we-layer` (-2) and keeps the layers
     * that actually carry the picture. A shallower negative layer (-1) with no
     * media is a scrim/mask (the wallpaper engine's `.we-scrim`), not background,
     * so it is hidden with the rest of the interface.
     */
    function containsMedia(el) {
      try {
        return el.querySelector('video, img, canvas, iframe, object') !== null
      } catch {
        return false
      }
    }

    function isBackgroundLayer(el) {
      try {
        const style = getComputedStyle(el)
        if (style.position !== 'fixed') return false
        const raw = style.zIndex
        if (!raw || raw === 'auto') return false
        const z = Number(raw)
        if (!Number.isFinite(z) || z >= 0) return false
        if (style.display === 'none' || style.visibility === 'hidden') return false
        const rect = el.getBoundingClientRect()
        if (viewportUsable() && (rect.width < innerWidth * 0.8 || rect.height < innerHeight * 0.8)) return false
        return z <= -2 || containsMedia(el)
      } catch {
        return false
      }
    }

    /**
     * The app root is never a background container. Other `<body>` children are
     * probed shallowly, so a thin wrapper around a background layer also counts.
     */
    function isBackgroundContainer(el) {
      if (!el || el.nodeType !== 1) return false
      if (el.id === 'root') return false
      if (isBackgroundLayer(el)) return true
      let budget = 40
      const stack = [[el, 0]]
      while (stack.length > 0 && budget > 0) {
        const entry = stack.pop()
        const node = entry[0]
        const depth = entry[1]
        if (depth >= 2) continue
        const children = node.children || []
        for (let i = 0; i < children.length && budget > 0; i += 1) {
          budget -= 1
          const child = children[i]
          if (isBackgroundLayer(child)) return true
          stack.push([child, depth + 1])
        }
      }
      return false
    }

    function tagUiNodes() {
      const body = document.body
      if (!body) return
      const children = Array.from(body.children)
      for (const el of children) {
        if (
          el.hasAttribute(DRAG_ATTR) ||
          el.hasAttribute(DRAG_TOP_ATTR) ||
          el.hasAttribute(CLICK_ATTR) ||
          isBackgroundContainer(el)
        ) {
          el.removeAttribute(NODE_ATTR)
        }
        else el.setAttribute(NODE_ATTR, '')
      }
    }

    /**
     * A background layer can be appended before its styles are laid out (the
     * wallpaper engine swaps layers on every wallpaper change), so one frame
     * later the tagged set is re-checked and a late-arriving layer is released.
     */
    function retagBackgroundLayers() {
      retagFrame = 0
      if (!isHidden()) return
      const body = document.body
      if (!body) return
      for (const el of Array.from(body.children)) {
        if (el.hasAttribute(NODE_ATTR) && isBackgroundContainer(el)) el.removeAttribute(NODE_ATTR)
      }
    }

    function scheduleRetag() {
      if (retagFrame || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') return
      retagFrame = window.requestAnimationFrame(retagBackgroundLayers)
    }

    function isHidden() {
      return document.documentElement.hasAttribute(HIDDEN_ATTR)
    }

    function applyHidden() {
      if (!document.body) return false
      tagUiNodes()
      document.documentElement.setAttribute(HIDDEN_ATTR, '')
      applyCaptionTransparency(true)
      scheduleRetag()
      if (!observer) {
        observer = new MutationObserver(() => {
          if (!isHidden()) return
          tagUiNodes()
          scheduleRetag()
        })
        observer.observe(document.body, { childList: true })
      }
      return true
    }

    function reveal() {
      if (observer) {
        observer.disconnect()
        observer = null
      }
      if (retagFrame && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(retagFrame)
      }
      retagFrame = 0
      document.documentElement.removeAttribute(HIDDEN_ATTR)
      syncClickRevealMode()
      applyCaptionTransparency(false)
      const tagged = document.querySelectorAll('[' + NODE_ATTR + ']')
      for (let i = 0; i < tagged.length; i += 1) tagged[i].removeAttribute(NODE_ATTR)
    }

    // ── Toggle ───────────────────────────────────────────────────────────────
    let lastActionAt = 0

    function setState(patch) {
      emit({ state: Object.assign({}, store.state, patch) })
      syncClickRevealMode()
    }

    async function refreshState() {
      const next = await loadState()
      if (next) {
        emit({ ready: true, stateError: false, state: next })
        syncClickRevealMode()
        syncIdleWatch()
        return next
      }
      emit({ ready: true, stateError: true })
      return store.state
    }

    function hideNow() {
      if (!applyHidden()) return
      lastActivityAt = Date.now()
      setState({ hidden: true })
      void patchState({ hidden: true })
    }

    function showNow() {
      reveal()
      lastActivityAt = Date.now()
      emit({ gate: null })
      setState({ hidden: false })
      void patchState({ hidden: false })
    }

    async function beginToggle() {
      if (recordingActive) return
      const now = Date.now()
      if (now - lastActionAt < 600) return
      lastActionAt = now

      // Hiding never needs the Host, so it must not wait for a round-trip: an
      // unreachable route would otherwise make the shortcut look dead.
      if (!isHidden()) {
        hideNow()
        void refreshState()
        return
      }

      const state = await refreshState()
      // An unknown state must never silently skip a configured password, so the
      // gate appears with a "Host unreachable" notice and an explicit override.
      if (store.stateError) {
        emit({ gate: { busy: false, error: tt('gate.hostDown'), lockedUntil: 0, hostDown: true } })
        return
      }
      if (state.hasPassword) {
        if (!store.gate) emit({ gate: { busy: false, error: '', lockedUntil: 0, hostDown: false } })
        return
      }
      showNow()
    }

    async function submitGate(password) {
      const gate = store.gate || { lockedUntil: 0, hostDown: false }
      if (gate.lockedUntil && gate.lockedUntil > Date.now()) return
      emit({ gate: Object.assign({}, gate, { busy: true, error: '' }) })
      const result = await verifyPassword(password)
      if (result.ok && result.data && result.data.ok === true) {
        showNow()
        return
      }
      if (result.status === 429) {
        const ms = result.data && typeof result.data.retryAfterMs === 'number' ? result.data.retryAfterMs : 30_000
        emit({ gate: { busy: false, error: '', lockedUntil: Date.now() + ms, hostDown: false } })
        return
      }
      if (result.status === 0) {
        emit({ gate: { busy: false, error: tt('gate.hostDown'), lockedUntil: 0, hostDown: true } })
        return
      }
      emit({
        gate: {
          busy: false,
          error: result.status === 200 ? tt('gate.wrong') : tt('gate.error'),
          lockedUntil: 0,
          hostDown: false,
        },
      })
    }

    // ── Styles ───────────────────────────────────────────────────────────────
    const CSS = [
      'html[' + HIDDEN_ATTR + '] { overflow: hidden !important; }',
      // Hide the app root and every descendant, not just the root itself: DSH
      // components declare `visibility: visible` on their base state (for example
      // the sidebar section label and its header actions, and the right sidebar),
      // which would otherwise win over a `hidden` inherited from the root.
      // `:where()` keeps the selector's specificity low so the keep rule below wins.
      'html[' + HIDDEN_ATTR + '] :where(#root, [' + NODE_ATTR + ']),',
      'html[' + HIDDEN_ATTR + '] :where(#root, [' + NODE_ATTR + ']) * { visibility: hidden !important; }',
      'html[' + HIDDEN_ATTR + '] [' + KEEP_ATTR + '],',
      'html[' + HIDDEN_ATTR + '] [' + KEEP_ATTR + '] * { visibility: visible !important; }',
      // Masks that are not DOM nodes: pseudo-element veils and a native dialog's
      // top-layer backdrop would otherwise survive every visibility rule.
      'html[' + HIDDEN_ATTR + '] body::before, html[' + HIDDEN_ATTR + '] body::after,',
      'html[' + HIDDEN_ATTR + '] #root::before, html[' + HIDDEN_ATTR + '] #root::after',
      '{ content: none !important; display: none !important; }',
      'html[' + HIDDEN_ATTR + '] dialog::backdrop { background: transparent !important; backdrop-filter: none !important; }',
      // Transparent full-window drag layer: while hidden (and while no unlock gate
      // is open) pressing anywhere on the wallpaper moves the window natively.
      '.dsh-ui-hide-drag { position: fixed; inset: 0; display: none; z-index: 2147482000; background: transparent; -webkit-app-region: drag; }',
      'html[' + HIDDEN_ATTR + '] .dsh-ui-hide-drag { display: block; }',
      'html[' + HIDDEN_ATTR + '][' + GATE_ATTR + '] .dsh-ui-hide-drag { display: none !important; }',
      // Click-to-restore mode: the window body becomes a click target, the top strip
      // stays a native drag area (Electron cannot have both on the same pixels).
      '.dsh-ui-hide-click { position: fixed; top: 40px; right: 0; bottom: 0; left: 0; display: none; z-index: 2147482000; background: transparent; -webkit-app-region: no-drag; }',
      '.dsh-ui-hide-drag-top { position: fixed; top: 0; right: 0; left: 0; height: 40px; display: none; z-index: 2147482000; background: transparent; -webkit-app-region: drag; }',
      'html[' + HIDDEN_ATTR + '][' + CLICK_MODE_ATTR + '] .dsh-ui-hide-drag { display: none !important; }',
      'html[' + HIDDEN_ATTR + '][' + CLICK_MODE_ATTR + ']:not([' + GATE_ATTR + ']) .dsh-ui-hide-click { display: block; }',
      'html[' + HIDDEN_ATTR + '][' + CLICK_MODE_ATTR + ']:not([' + GATE_ATTR + ']) .dsh-ui-hide-drag-top { display: block; }',
      'html[' + HIDDEN_ATTR + '] [' + KEEP_ATTR + '] { -webkit-app-region: no-drag; }',
    ].join('\n')

    function installOverlays() {
      if (typeof document === 'undefined' || !document.body) return () => {}
      if (document.querySelector('[' + DRAG_ATTR + ']')) return () => {}

      const drag = document.createElement('div')
      drag.className = 'dsh-ui-hide-drag'
      drag.setAttribute(DRAG_ATTR, '')
      drag.setAttribute('aria-hidden', 'true')

      const dragTop = document.createElement('div')
      dragTop.className = 'dsh-ui-hide-drag-top'
      dragTop.setAttribute(DRAG_TOP_ATTR, '')
      dragTop.setAttribute('aria-hidden', 'true')

      const click = document.createElement('div')
      click.className = 'dsh-ui-hide-click'
      click.setAttribute(CLICK_ATTR, '')
      click.setAttribute('aria-hidden', 'true')
      const onClick = () => {
        if (!isHidden()) return
        if (document.documentElement.hasAttribute(GATE_ATTR)) return
        void beginToggle()
      }
      click.addEventListener('click', onClick)

      document.body.appendChild(drag)
      document.body.appendChild(dragTop)
      document.body.appendChild(click)
      return () => {
        click.removeEventListener('click', onClick)
        for (const element of [drag, dragTop, click]) {
          if (element.parentNode) element.parentNode.removeChild(element)
        }
      }
    }

    /**
     * A customized binding on a platform without a built-in default (Web, Linux)
     * has no keyboard safety net, so the hidden state temporarily enables
     * click-to-restore instead. The setting itself is never rewritten.
     */
    function forcedClickReveal() {
      return isHidden() && !bindingAvailable && !hasBuiltInDefault()
    }

    // ── Idle auto-hide ──────────────────────────────────────────────────────
    const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'touchstart', 'touchmove']
    let idleTimer = 0
    let idleObserver = null
    let idleListenersAttached = false
    let lastActivityAt = Date.now()
    let lastDomActivity = 0

    function noteActivity() {
      lastActivityAt = Date.now()
    }

    function idleMinutes() {
      const value = Number(store.state.idleMinutes)
      return Number.isFinite(value) ? Math.min(60, Math.max(1, Math.round(value))) : 5
    }

    function checkIdle() {
      if (!store.state.idleHide) return
      if (isHidden()) return
      if (store.gate) return
      if (Date.now() - lastActivityAt < idleMinutes() * 60_000) return
      hideNow()
    }

    function stopIdleWatch() {
      if (idleTimer) {
        window.clearInterval(idleTimer)
        idleTimer = 0
      }
      if (idleObserver) {
        idleObserver.disconnect()
        idleObserver = null
      }
      if (idleListenersAttached) {
        for (const name of ACTIVITY_EVENTS) document.removeEventListener(name, noteActivity, true)
        window.removeEventListener('focus', noteActivity, true)
        document.removeEventListener('visibilitychange', noteActivity, true)
        idleListenersAttached = false
      }
    }

    function startIdleWatch() {
      stopIdleWatch()
      if (!store.state.idleHide) return
      if (typeof document === 'undefined' || typeof window === 'undefined') return
      for (const name of ACTIVITY_EVENTS) document.addEventListener(name, noteActivity, { capture: true, passive: true })
      window.addEventListener('focus', noteActivity, true)
      document.addEventListener('visibilitychange', noteActivity, true)
      idleListenersAttached = true
      if (store.state.idleCountsAgent && typeof MutationObserver === 'function') {
        const target = document.getElementById('root') || document.body
        if (target) {
          idleObserver = new MutationObserver(() => {
            const now = Date.now()
            if (now - lastDomActivity < 1000) return
            lastDomActivity = now
            lastActivityAt = now
          })
          idleObserver.observe(target, { subtree: true, childList: true, characterData: true })
        }
      }
      idleTimer = window.setInterval(checkIdle, 10_000)
      noteActivity()
    }

    function syncIdleWatch() {
      startIdleWatch()
    }

    function syncClickRevealMode() {
      try {
        const root = document.documentElement
        if (store.state.clickReveal === true || forcedClickReveal()) root.setAttribute(CLICK_MODE_ATTR, '')
        else root.removeAttribute(CLICK_MODE_ATTR)
      } catch {
        /* attribute only */
      }
    }

    function installStyle() {
      if (typeof document === 'undefined' || !document.head) return () => {}
      let element = document.getElementById(STYLE_ID)
      if (!element) {
        element = document.createElement('style')
        element.id = STYLE_ID
        element.textContent = CSS
        document.head.appendChild(element)
      }
      return () => {
        const current = document.getElementById(STYLE_ID)
        if (current && current.parentNode) current.parentNode.removeChild(current)
      }
    }

    // ── Shortcut ─────────────────────────────────────────────────────────────
    // Only desktop macOS/Windows carry a default: the shortcut service reserves
    // `primary + KeyH` for Web and Linux, rejects a reserved default, and rejects
    // the whole registration, so declaring a Linux entry would silently disable
    // the command everywhere. Linux and Web users bind the command themselves.
    const CANDIDATE_BINDINGS = [
      { code: 'KeyH', modifiers: ['primary', 'alt'] },
      { code: 'KeyH', modifiers: ['primary', 'alt', 'shift'] },
      { code: 'KeyJ', modifiers: ['primary', 'alt'] },
    ]

    let shortcutsRef = null

    function readShortcutKeys() {
      try {
        const catalog = shortcutsRef && shortcutsRef.catalog
        if (!catalog || typeof catalog.getSnapshot !== 'function') return ''
        const rows = catalog.getSnapshot()
        for (const row of rows) {
          if (row && row.id === COMMAND_ID && Array.isArray(row.keys) && row.keys.length > 0) {
            return row.keys.join(' ')
          }
        }
      } catch {
        /* catalog is advisory */
      }
      return ''
    }

    function installShortcut(ctx) {
      if (typeof document === 'undefined') return () => {}
      let disposed = false
      let off = null
      let offCatalog = null
      let timer = 0

      const attempt = () => {
        if (disposed) return
        let shortcuts = null
        try {
          shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : null
        } catch {
          shortcuts = null
        }
        if (!shortcuts && ctx.shortcuts) shortcuts = ctx.shortcuts
        if (!shortcuts || typeof shortcuts.register !== 'function') {
          timer = window.setTimeout(attempt, 300)
          return
        }
        shortcutsRef = shortcuts
        let registered = null
        for (const binding of CANDIDATE_BINDINGS) {
          try {
            const candidate = { code: binding.code, modifiers: binding.modifiers.slice() }
            off = shortcuts.register({
              id: COMMAND_ID,
              label: () => tt('command.label'),
              aliases: ['hide interface', 'immersive', 'background only', '隐藏界面', '沉浸模式', '只显示背景'],
              defaults: {
                'desktop:macos': candidate,
                'desktop:windows': candidate,
              },
              regions: ['page', 'editable', 'terminal'],
              modals: [],
              resolve: () => ({
                status: 'handled',
                run: () => {
                  void beginToggle()
                },
              }),
            })
            registered = candidate
            break
          } catch {
            off = null
          }
        }
        if (!registered) {
          emit({ shortcutError: true })
          return
        }
        readEffectiveBinding()
        syncClickRevealMode()
        emit({ shortcutError: false, shortcutKeys: readShortcutKeys() })
        try {
          if (shortcuts.catalog && typeof shortcuts.catalog.subscribe === 'function') {
            offCatalog = shortcuts.catalog.subscribe(() => {
              readEffectiveBinding()
              syncClickRevealMode()
              const keys = readShortcutKeys()
              if (keys !== store.shortcutKeys) emit({ shortcutKeys: keys })
            })
          }
        } catch {
          offCatalog = null
        }
      }

      attempt()
      return () => {
        disposed = true
        if (timer) window.clearTimeout(timer)
        if (offCatalog) {
          try {
            offCatalog()
          } catch {
            /* already gone */
          }
        }
        if (off) {
          try {
            off()
          } catch {
            /* already gone */
          }
        }
      }
    }

    // ── Inline shortcut editor ───────────────────────────────────────────────
    // The shortcut service exposes `describeBinding` / `edit` / `recording`, so the
    // settings row can record and save a new combination without sending the user
    // to Settings → General → Shortcuts.
    let recordingActive = false
    let recordingStarting = false
    let recordingWanted = false
    let recordingDetach = null

    function commandLabel(id) {
      try {
        const shortcuts = shortcutsRef
        const pools = []
        if (shortcuts && shortcuts.catalog) pools.push(shortcuts.catalog.getSnapshot())
        if (shortcuts && shortcuts.fixedCatalog) pools.push(shortcuts.fixedCatalog.getSnapshot())
        for (const rows of pools) {
          for (const row of rows || []) if (row && row.id === id) return row.label || id
        }
      } catch {
        /* labels are advisory */
      }
      return id
    }

    function endRecording() {
      if (recordingDetach) {
        recordingDetach()
        recordingDetach = null
      }
      recordingActive = false
      recordingWanted = false
      emit({ editing: false, editMessage: '' })
      if (shortcutsRef && typeof shortcutsRef.recording === 'function') {
        try {
          void shortcutsRef.recording(false).catch(() => {})
        } catch {
          /* not a desktop window */
        }
      }
    }

    async function saveShortcutBinding(binding) {
      const shortcuts = shortcutsRef
      if (!shortcuts || typeof shortcuts.edit !== 'function' || typeof shortcuts.describeBinding !== 'function') {
        emit({ editMessage: tt('settings.shortcut.unavailable'), editKind: 'error' })
        return
      }
      let described = null
      try {
        described = shortcuts.describeBinding(binding)
      } catch {
        described = null
      }
      if (!described || described.issue !== null) {
        const reason = (described && described.issue) || 'unsupported'
        const known = {
          reserved: 'settings.shortcut.issueReserved',
          'modifier-required': 'settings.shortcut.issueModifier',
          'unsupported-key': 'settings.shortcut.issueUnsupported',
          'unsupported-browser': 'settings.shortcut.issueUnsupported',
        }
        emit({
          editMessage: known[reason]
            ? tt('settings.shortcut.issue', { reason: tt(known[reason]) })
            : tt('settings.shortcut.issue', { reason }),
          editKind: 'error',
        })
        return
      }
      const conflicts = (described.conflicts || []).filter((id) => id !== COMMAND_ID)
      if (conflicts.length > 0) {
        emit({
          editMessage: tt('settings.shortcut.conflict', { commands: conflicts.map(commandLabel).join(isZh() ? '、' : ', ') }),
          editKind: 'error',
        })
        return
      }
      const config = shortcuts.config && typeof shortcuts.config.getSnapshot === 'function' ? shortcuts.config.getSnapshot() : null
      if (!config || config.status !== 'ready') {
        emit({ editMessage: tt('settings.shortcut.unavailable'), editKind: 'error' })
        return
      }
      let result = await shortcuts.edit({ type: 'set', id: COMMAND_ID, binding: described.binding }, config.revision)
      if (result && result.status === 'stale') {
        const latest = shortcuts.config.getSnapshot()
        result = await shortcuts.edit({ type: 'set', id: COMMAND_ID, binding: described.binding }, latest.revision)
      }
      if (result && result.status === 'saved') {
        emit({ shortcutKeys: readShortcutKeys(), editMessage: tt('settings.shortcut.saved'), editKind: 'ok' })
      } else {
        emit({ editMessage: tt('settings.shortcut.failed'), editKind: 'error' })
      }
    }

    async function startRecording() {
      if (recordingActive || recordingStarting) return
      const shortcuts = shortcutsRef
      if (!shortcuts || typeof shortcuts.describeBinding !== 'function') {
        emit({ editMessage: tt('settings.shortcut.unavailable'), editKind: 'error' })
        return
      }
      recordingStarting = true
      recordingWanted = true
      try {
        // The desktop bridge must stop intercepting chords before the recorder
        // listens, otherwise the native path swallows the pressed combination.
        if (typeof shortcuts.recording === 'function') await shortcuts.recording(true)
      } catch {
        /* web, or a window that cannot acknowledge recording */
      }
      recordingStarting = false
      if (!recordingWanted) return
      recordingActive = true
      emit({ editing: true, editMessage: tt('settings.shortcut.recording'), editKind: 'info' })
      const onKeyDown = (event) => {
        if (!recordingActive) return
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          endRecording()
          return
        }
        if (
          (event.key === 'Backspace' || event.key === 'Delete') &&
          !event.ctrlKey &&
          !event.altKey &&
          !event.metaKey &&
          !event.shiftKey
        ) {
          event.preventDefault()
          event.stopPropagation()
          endRecording()
          void saveShortcutBinding(null)
          return
        }
        if (/^(Control|Alt|Shift|Meta)(Left|Right)?$/u.test(event.key)) {
          event.preventDefault()
          return
        }
        const modifiers = ['control', 'alt', 'shift', 'meta'].filter(
          (name) => ({ control: event.ctrlKey, alt: event.altKey, shift: event.shiftKey, meta: event.metaKey })[name],
        )
        // The shortcut service would accept a bare key on desktop; binding a plain
        // letter would then fire while typing, so require a real modifier unless
        // the key is a function key.
        const hasModifier = modifiers.some((name) => name === 'control' || name === 'alt' || name === 'meta')
        const isFunctionKey = /^F([1-9]|1[0-9]|2[0-4])$/u.test(event.code)
        if (!hasModifier && !isFunctionKey) {
          emit({
            editMessage: tt('settings.shortcut.issue', { reason: tt('settings.shortcut.issueModifier') }),
            editKind: 'error',
          })
          return
        }
        event.preventDefault()
        event.stopPropagation()
        endRecording()
        void saveShortcutBinding({ code: event.code, modifiers })
      }
      const onBlur = () => endRecording()
      document.addEventListener('keydown', onKeyDown, true)
      window.addEventListener('blur', onBlur)
      recordingDetach = () => {
        document.removeEventListener('keydown', onKeyDown, true)
        window.removeEventListener('blur', onBlur)
      }
    }

    /**
     * Escape hatch: while hidden, the built-in default combination also works as
     * a plain DOM listener, so a missing shortcut service, an unbound command, or
     * a forgotten custom binding cannot lock the user inside a wallpaper.
     */
    let effectiveBinding = null
    /** True only when the configured combination can actually fire. */
    let bindingAvailable = false

    /**
     * The runtime/platform pair, read from the shortcut service when it is mounted
     * and from the page markers when it is not (a missing service is exactly the
     * case the fallback exists for).
     */
    function runtimePlatform() {
      try {
        if (shortcutsRef && shortcutsRef.runtime) {
          return { runtime: shortcutsRef.runtime, platform: shortcutsRef.platform }
        }
      } catch {
        /* fall through to the page markers */
      }
      try {
        const desktop =
          (typeof window !== 'undefined' && window.dshDesktop !== undefined) ||
          (typeof location !== 'undefined' && location.protocol === 'dsh-app:')
        const marker = (document.documentElement.getAttribute('data-platform') || '').toLowerCase()
        const platform = marker === 'darwin' ? 'macos' : marker === 'win32' ? 'windows' : marker === 'linux' ? 'linux' : ''
        return { runtime: desktop ? 'desktop' : 'web', platform }
      } catch {
        return { runtime: 'web', platform: '' }
      }
    }

    /** Only desktop Windows and macOS carry a built-in default for this command. */
    function hasBuiltInDefault() {
      const { runtime, platform } = runtimePlatform()
      return runtime === 'desktop' && (platform === 'windows' || platform === 'macos')
    }

    function readEffectiveBinding() {
      effectiveBinding = null
      bindingAvailable = false
      try {
        const catalog = shortcutsRef && shortcutsRef.catalog
        if (!catalog || typeof catalog.getSnapshot !== 'function') return
        for (const row of catalog.getSnapshot()) {
          if (row && row.id === COMMAND_ID) {
            effectiveBinding = row.binding || null
            bindingAvailable =
              effectiveBinding !== null && row.issue === null && (row.conflicts || []).length === 0
            return
          }
        }
      } catch {
        effectiveBinding = null
        bindingAvailable = false
      }
    }

    function matchesEffectiveBinding(event) {
      const binding = effectiveBinding
      if (!binding || binding.secondCode) return false
      const modifiers = binding.modifiers || []
      return (
        event.code === binding.code &&
        event.ctrlKey === modifiers.includes('control') &&
        event.altKey === modifiers.includes('alt') &&
        event.shiftKey === modifiers.includes('shift') &&
        event.metaKey === modifiers.includes('meta')
      )
    }

    /**
     * "Any key restores": a plain document listener, independent of the shortcut
     * service. Modifier-only presses are ignored, and nothing happens while the
     * unlock gate owns the keyboard (typing the password must not re-trigger it).
     */
    function installAnyKeyReveal() {
      if (typeof document === 'undefined') return () => {}
      const onKeyDown = (event) => {
        if (!isHidden()) return
        if (store.state.anyKeyReveal !== true) return
        if (document.documentElement.hasAttribute(GATE_ATTR)) return
        if (event.repeat || event.isComposing) return
        if (/^(Shift|Control|Alt|Meta)(Left|Right)?$/u.test(event.key)) return
        event.preventDefault()
        void beginToggle()
      }
      document.addEventListener('keydown', onKeyDown, true)
      return () => document.removeEventListener('keydown', onKeyDown, true)
    }

    function installFallbackKeys() {
      if (typeof document === 'undefined') return () => {}
      const onKeyDown = (event) => {
        if (!isHidden()) return
        const configured = matchesEffectiveBinding(event)
        const builtIn =
          !bindingAvailable &&
          hasBuiltInDefault() &&
          (event.ctrlKey || event.metaKey) &&
          event.altKey &&
          !event.shiftKey &&
          event.code === 'KeyH'
        if (!configured && !builtIn) return
        event.preventDefault()
        void beginToggle()
      }
      document.addEventListener('keydown', onKeyDown, true)
      return () => document.removeEventListener('keydown', onKeyDown, true)
    }

    // ── Unlock gate ──────────────────────────────────────────────────────────
    const gateBackdropStyle = {
      position: 'fixed',
      inset: 0,
      zIndex: 2147483000,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'rgba(4, 8, 14, 0.38)',
      pointerEvents: 'auto',
      WebkitAppRegion: 'no-drag',
      padding: '24px',
      boxSizing: 'border-box',
    }

    const gateCardStyle = {
      width: 'min(360px, 100%)',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      padding: '22px',
      borderRadius: '16px',
      border: '1px solid rgba(255, 255, 255, 0.16)',
      // The gate sits over an arbitrary wallpaper while the whole theme is hidden,
      // so it carries its own colors instead of theme tokens: a glass theme may
      // redefine the brand/label tokens and would leave white text on a light fill.
      background: 'rgba(18, 22, 30, 0.94)',
      color: '#f2f5fa',
      boxShadow: '0 24px 60px rgba(0, 0, 0, 0.5)',
      fontFamily: 'inherit',
      pointerEvents: 'auto',
    }

    const gateInputStyle = {
      width: '100%',
      boxSizing: 'border-box',
      padding: '9px 11px',
      borderRadius: '9px',
      border: '1px solid rgba(255, 255, 255, 0.26)',
      background: 'rgba(255, 255, 255, 0.1)',
      color: '#f2f5fa',
      caretColor: '#f2f5fa',
      fontSize: '14px',
      outline: 'none',
    }

    /** Fixed colors for the gate buttons; independent of the active theme. */
    function gateButtonStyle(primary) {
      return {
        padding: '8px 14px',
        borderRadius: '9px',
        border: primary ? '1px solid #4d6bfe' : '1px solid rgba(255, 255, 255, 0.3)',
        background: primary ? '#4d6bfe' : 'rgba(255, 255, 255, 0.08)',
        color: '#ffffff',
        fontSize: '13px',
        fontWeight: 600,
        cursor: 'pointer',
        pointerEvents: 'auto',
        fontFamily: 'inherit',
      }
    }

    function textButtonStyle(primary) {
      return {
        padding: '8px 14px',
        borderRadius: '9px',
        border: primary ? '1px solid transparent' : '1px solid var(--dsw-alias-border-l2, rgba(255,255,255,0.22))',
        background: primary ? 'var(--dsw-alias-brand-primary, #4d6bfe)' : 'transparent',
        color: primary ? '#ffffff' : 'var(--dsw-alias-label-primary, #e8eaed)',
        fontSize: '13px',
        fontWeight: 600,
        cursor: 'pointer',
        fontFamily: 'inherit',
      }
    }

    function GateCard() {
      const snapshot = useStore()
      const gate = snapshot.gate
      const [value, setValue] = React.useState('')
      const [, setNowTick] = React.useState(0)
      const inputRef = React.useRef(null)
      const restoreFocusRef = React.useRef(null)
      const open = gate !== null
      const lockedUntil = gate && typeof gate.lockedUntil === 'number' ? gate.lockedUntil : 0
      const remainingMs = lockedUntil > Date.now() ? lockedUntil - Date.now() : 0
      const locked = remainingMs > 0
      const hostDown = !!(gate && gate.hostDown)
      const errorId = 'dsh-ui-hide-gate-error'

      React.useEffect(() => {
        const root = document.documentElement
        if (open) root.setAttribute(GATE_ATTR, '')
        else root.removeAttribute(GATE_ATTR)
        return () => root.removeAttribute(GATE_ATTR)
      }, [open])

      React.useEffect(() => {
        if (!open) return undefined
        // Never carry a previous attempt's text into a freshly shown gate.
        setValue('')
        restoreFocusRef.current = document.activeElement
        const timer = window.setTimeout(() => {
          try {
            if (inputRef.current) inputRef.current.focus()
          } catch {
            /* focus is best effort */
          }
        }, 30)
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          emit({ gate: null })
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown, true)
          const previous = restoreFocusRef.current
          restoreFocusRef.current = null
          try {
            if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus()
          } catch {
            /* the previous target may be gone */
          }
        }
      }, [open])

      React.useEffect(() => {
        if (!open) return undefined
        if (remainingMs <= 0) return undefined
        const interval = window.setInterval(() => setNowTick((n) => n + 1), 500)
        return () => window.clearInterval(interval)
      }, [open, locked])

      // Auto-close the gate after 30 seconds without input, returning to the hidden
      // state. Any keyboard or pointer activity restarts the countdown; the timer
      // pauses while a verification request is in flight.
      React.useEffect(() => {
        if (!open) return undefined
        if (gate.busy) return undefined
        let timer = 0
        let lastReset = 0
        const close = () => {
          if (store.gate === null) return
          emit({ gate: null })
        }
        const arm = (force) => {
          const now = Date.now()
          if (!force && now - lastReset < 500) return
          lastReset = now
          window.clearTimeout(timer)
          timer = window.setTimeout(close, GATE_IDLE_MS)
        }
        const onActivity = () => arm(false)
        arm(true)
        document.addEventListener('keydown', onActivity, true)
        document.addEventListener('input', onActivity, true)
        document.addEventListener('pointerdown', onActivity, true)
        document.addEventListener('pointermove', onActivity, true)
        return () => {
          window.clearTimeout(timer)
          document.removeEventListener('keydown', onActivity, true)
          document.removeEventListener('input', onActivity, true)
          document.removeEventListener('pointerdown', onActivity, true)
          document.removeEventListener('pointermove', onActivity, true)
        }
      }, [open, gate ? gate.busy : false])

      if (!open) return null

      const submitting = async (event) => {
        event.preventDefault()
        if (gate.busy || locked || hostDown) return
        await submitGate(value)
        setValue('')
      }

      return h(
        'div',
        {
          [KEEP_ATTR]: '',
          style: gateBackdropStyle,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': tt('gate.title'),
        },
        h(
          'form',
          { onSubmit: submitting, style: gateCardStyle },
          h('div', { style: { fontSize: '15px', fontWeight: 600 } }, tt('gate.title')),
          h('div', { style: { fontSize: '12.5px', color: '#a8b3c2' } }, tt('gate.hint')),
          h('input', {
            ref: inputRef,
            type: 'password',
            value,
            placeholder: tt('gate.placeholder'),
            'aria-label': tt('gate.placeholder'),
            'aria-invalid': gate.error ? true : undefined,
            'aria-describedby': gate.error ? errorId : undefined,
            autoComplete: 'current-password',
            disabled: hostDown,
            onChange: (event) => setValue(event.target.value),
            style: gateInputStyle,
          }),
          gate.error
            ? h(
                'div',
                {
                  id: errorId,
                  role: 'alert',
                  style: { fontSize: '12.5px', color: '#ff8484' },
                },
                gate.error,
              )
            : null,
          hostDown
            ? h(
                'button',
                { type: 'button', style: gateButtonStyle(false), onClick: () => showNow() },
                tt('gate.force'),
              )
            : null,
          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '2px' } },
            h(
              'button',
              {
                type: 'button',
                style: gateButtonStyle(false),
                onClick: () => emit({ gate: null }),
                disabled: gate.busy,
              },
              tt('gate.cancel'),
            ),
            h(
              'button',
              { type: 'submit', style: gateButtonStyle(true), disabled: gate.busy || locked || hostDown },
              locked
                ? tt('gate.locked', { s: Math.ceil(remainingMs / 1000) })
                : gate.busy
                  ? tt('gate.checking')
                  : tt('gate.submit'),
            ),
          ),
        ),
      )
    }

    // ── Settings section ─────────────────────────────────────────────────────
    const sectionStyle = {
      display: 'flex',
      flexDirection: 'column',
      gap: '18px',
      padding: '2px 0 8px',
      color: 'var(--dsw-alias-label-primary, #e8eaed)',
    }

    const descriptionStyle = {
      margin: 0,
      fontSize: '13px',
      lineHeight: 1.6,
      color: 'var(--dsw-alias-label-secondary, #9aa4b2)',
    }

    const rowStyle = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '16px',
      padding: '12px 14px',
      borderRadius: '10px',
      border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.12))',
      background: 'var(--dsw-alias-bg-layer-1, rgba(255,255,255,0.03))',
    }

    const labelStyle = { fontSize: '13px', fontWeight: 600 }
    const hintStyle = {
      margin: '4px 0 0',
      fontSize: '12px',
      lineHeight: 1.5,
      color: 'var(--dsw-alias-label-secondary, #9aa4b2)',
    }

    function switchStyle(on) {
      return {
        position: 'relative',
        width: '38px',
        height: '22px',
        flex: '0 0 auto',
        borderRadius: '999px',
        border: '1px solid ' + (on ? 'transparent' : 'var(--dsw-alias-border-l2, rgba(255,255,255,0.22))'),
        background: on ? 'var(--dsw-alias-brand-primary, #4d6bfe)' : 'var(--dsw-alias-bg-layer-2, rgba(255,255,255,0.08))',
        cursor: 'pointer',
        padding: 0,
      }
    }

    function knobStyle(on) {
      return {
        position: 'absolute',
        top: '2px',
        left: on ? '18px' : '2px',
        width: '16px',
        height: '16px',
        borderRadius: '999px',
        background: '#ffffff',
        transition: 'left 120ms ease',
      }
    }

    function SettingsSection() {
      const snapshot = useStore()
      const state = snapshot.state
      const [password, setPassword] = React.useState('')
      const [confirmation, setConfirmation] = React.useState('')
      const [minutesDraft, setMinutesDraft] = React.useState(String(state.idleMinutes))
      const [feedback, setFeedback] = React.useState({ text: '', kind: 'info' })

      const note = (text, kind) => setFeedback({ text, kind: kind || 'info' })

      React.useEffect(() => {
        setMinutesDraft(String(state.idleMinutes))
      }, [state.idleMinutes])

      // Leaving settings while recording must not leave a global key listener armed.
      React.useEffect(() => () => endRecording(), [])

      const togglePersist = async () => {
        const next = !state.persist
        emit({ state: Object.assign({}, state, { persist: next }) })
        const result = await patchState({ persist: next })
        if (!result || !result.ok) {
          emit({ state: Object.assign({}, state, { persist: !next }) })
          note(tt('settings.saveFailed'), 'error')
        }
      }

      const toggleIdleHide = async () => {
        const next = !state.idleHide
        setState({ idleHide: next })
        syncIdleWatch()
        const result = await patchState({ idleHide: next })
        if (!result || !result.ok) {
          setState({ idleHide: !next })
          syncIdleWatch()
          note(tt('settings.saveFailed'), 'error')
          return
        }
        if (typeof result.data.idleHide !== 'boolean') note(tt('settings.hostRestart'), 'error')
      }

      const toggleIdleCountsAgent = async () => {
        const next = !state.idleCountsAgent
        setState({ idleCountsAgent: next })
        syncIdleWatch()
        const result = await patchState({ idleCountsAgent: next })
        if (!result || !result.ok) {
          setState({ idleCountsAgent: !next })
          syncIdleWatch()
          note(tt('settings.saveFailed'), 'error')
          return
        }
        if (typeof result.data.idleCountsAgent !== 'boolean') note(tt('settings.hostRestart'), 'error')
      }

      const commitIdleMinutes = async () => {
        const value = Math.min(60, Math.max(1, Math.round(Number(minutesDraft) || 5)))
        setMinutesDraft(String(value))
        if (value === state.idleMinutes) return
        const previous = state.idleMinutes
        setState({ idleMinutes: value })
        syncIdleWatch()
        const result = await patchState({ idleMinutes: value })
        if (!result || !result.ok) {
          setState({ idleMinutes: previous })
          syncIdleWatch()
          note(tt('settings.saveFailed'), 'error')
          return
        }
        if (typeof result.data.idleMinutes !== 'number') note(tt('settings.hostRestart'), 'error')
      }

      const toggleAnyKeyReveal = async () => {
        const next = !state.anyKeyReveal
        setState({ anyKeyReveal: next })
        const result = await patchState({ anyKeyReveal: next })
        if (!result || !result.ok) {
          setState({ anyKeyReveal: !next })
          note(tt('settings.saveFailed'), 'error')
          return
        }
        if (typeof result.data.anyKeyReveal !== 'boolean') note(tt('settings.hostRestart'), 'error')
      }

      const toggleClickReveal = async () => {
        const next = !state.clickReveal
        setState({ clickReveal: next })
        const result = await patchState({ clickReveal: next })
        if (!result || !result.ok) {
          setState({ clickReveal: !next })
          note(tt('settings.saveFailed'), 'error')
          return
        }
        const echoed = result.data && typeof result.data.clickReveal === 'boolean'
        if (!echoed) {
          // Older Host half: the switch still works in this page, but cannot be
          // persisted until DSH restarts with the new Host code.
          note(tt('settings.hostRestart'), 'error')
          return
        }
        if (result.data.clickReveal !== next) {
          setState({ clickReveal: result.data.clickReveal })
          note(tt('settings.saveFailed'), 'error')
        }
      }

      const savePassword = async () => {
        if (password === '') return note(tt('settings.password.empty'), 'error')
        if (password !== confirmation) return note(tt('settings.password.mismatch'), 'error')
        const result = await storePassword(password)
        if (result && result.ok) {
          setPassword('')
          setConfirmation('')
          setState({ hasPassword: true })
          note(tt('settings.password.saved'), 'ok')
        } else {
          note(tt('settings.password.failed'), 'error')
        }
      }

      const clearPassword = async () => {
        const result = await storePassword(null)
        if (result && result.ok) {
          setPassword('')
          setConfirmation('')
          setState({ hasPassword: false })
          note(tt('settings.password.cleared'), 'ok')
        } else {
          note(tt('settings.password.failed'), 'error')
        }
      }

      const inputStyle = Object.assign({}, gateInputStyle, { fontSize: '13px' })
      const feedbackStyle = {
        fontSize: '12px',
        color:
          feedback.kind === 'error'
            ? 'var(--dsw-alias-state-error-primary, #ff6b6b)'
            : feedback.kind === 'ok'
              ? 'var(--dsw-alias-state-success-primary, #45c07a)'
              : 'var(--dsw-alias-label-secondary, #9aa4b2)',
      }

      return h(
        'div',
        { style: sectionStyle },
        h('p', { style: descriptionStyle }, tt('settings.description')),
        snapshot.stateError
          ? h(
              'p',
              {
                role: 'status',
                style: Object.assign({}, hintStyle, { color: 'var(--dsw-alias-state-warn-primary, #d8a33a)' }),
              },
              tt('settings.stateError'),
            )
          : null,
        h(
          'div',
          { style: Object.assign({}, rowStyle, { flexWrap: 'wrap' }) },
          h(
            'div',
            { style: { flex: '1 1 200px', minWidth: 0 } },
            h('div', { style: labelStyle }, tt('settings.shortcut.label')),
            h(
              'p',
              {
                style: Object.assign({}, hintStyle, {
                  color:
                    snapshot.editKind === 'error'
                      ? 'var(--dsw-alias-state-error-primary, #ff6b6b)'
                      : snapshot.editKind === 'ok'
                        ? 'var(--dsw-alias-state-success-primary, #45c07a)'
                        : undefined,
                }),
                role: snapshot.editMessage ? 'status' : undefined,
              },
              snapshot.editMessage || tt('settings.shortcut.hint'),
            ),
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '8px', flex: '0 0 auto' } },
            h(
              'code',
              {
                style: {
                  fontSize: '12px',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--dsw-alias-border-l1, rgba(255,255,255,0.12))',
                  color: 'var(--dsw-alias-label-secondary, #9aa4b2)',
                  whiteSpace: 'nowrap',
                },
              },
              snapshot.shortcutKeys || tt('settings.shortcut.unbound'),
            ),
            h(
              'button',
              {
                type: 'button',
                style: Object.assign({}, textButtonStyle(false), { whiteSpace: 'nowrap' }),
                disabled: snapshot.shortcutError,
                onClick: () => {
                  if (snapshot.editing) endRecording()
                  else void startRecording()
                },
              },
              snapshot.editing
                ? tt('settings.shortcut.cancel')
                : snapshot.shortcutKeys
                  ? tt('settings.shortcut.change')
                  : tt('settings.shortcut.set'),
            ),
          ),
        ),
        snapshot.shortcutError ? h('p', { style: hintStyle, role: 'status' }, tt('settings.shortcut.error')) : null,
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.persist.label')),
            h('p', { style: hintStyle }, tt('settings.persist.hint')),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': state.persist,
            'aria-label': tt('settings.persist.label'),
            onClick: () => {
              void togglePersist()
            },
            style: switchStyle(state.persist),
          }, h('span', { style: knobStyle(state.persist) })),
        ),
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.clickReveal.label')),
            h('p', { style: hintStyle }, tt('settings.clickReveal.hint')),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': state.clickReveal,
            'aria-label': tt('settings.clickReveal.label'),
            onClick: () => {
              void toggleClickReveal()
            },
            style: switchStyle(state.clickReveal),
          }, h('span', { style: knobStyle(state.clickReveal) })),
        ),
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.anyKeyReveal.label')),
            h('p', { style: hintStyle }, tt('settings.anyKeyReveal.hint')),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': state.anyKeyReveal,
            'aria-label': tt('settings.anyKeyReveal.label'),
            onClick: () => {
              void toggleAnyKeyReveal()
            },
            style: switchStyle(state.anyKeyReveal),
          }, h('span', { style: knobStyle(state.anyKeyReveal) })),
        ),
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.idleHide.label')),
            h('p', { style: hintStyle }, tt('settings.idleHide.hint')),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': state.idleHide,
            'aria-label': tt('settings.idleHide.label'),
            onClick: () => {
              void toggleIdleHide()
            },
            style: switchStyle(state.idleHide),
          }, h('span', { style: knobStyle(state.idleHide) })),
        ),
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.idleMinutes.label')),
            h('p', { style: hintStyle }, tt('settings.idleMinutes.hint')),
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: '6px', flex: '0 0 auto' } },
            h('input', {
              type: 'number',
              min: 1,
              max: 60,
              value: minutesDraft,
              disabled: !state.idleHide,
              'aria-label': tt('settings.idleMinutes.label'),
              onChange: (event) => setMinutesDraft(event.target.value),
              onBlur: () => {
                void commitIdleMinutes()
              },
              onKeyDown: (event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                void commitIdleMinutes()
              },
              style: Object.assign({}, inputStyle, { width: '64px', flex: '0 0 auto' }),
            }),
            h(
              'span',
              { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary, #9aa4b2)' } },
              tt('settings.idleMinutes.unit'),
            ),
          ),
        ),
        h(
          'div',
          { style: rowStyle },
          h(
            'div',
            null,
            h('div', { style: labelStyle }, tt('settings.idleCountsAgent.label')),
            h('p', { style: hintStyle }, tt('settings.idleCountsAgent.hint')),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': state.idleCountsAgent,
            'aria-label': tt('settings.idleCountsAgent.label'),
            disabled: !state.idleHide,
            onClick: () => {
              void toggleIdleCountsAgent()
            },
            style: switchStyle(state.idleCountsAgent),
          }, h('span', { style: knobStyle(state.idleCountsAgent) })),
        ),
        h(
          'div',
          { style: Object.assign({}, rowStyle, { flexDirection: 'column', alignItems: 'stretch', gap: '10px' }) },
          h('div', { style: labelStyle }, tt('settings.password.title')),
          h(
            'p',
            { style: hintStyle },
            state.hasPassword ? tt('settings.password.statusSet') : tt('settings.password.statusUnset'),
          ),
          h(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
            h('input', {
              type: 'password',
              value: password,
              placeholder: tt('settings.password.new'),
              'aria-label': tt('settings.password.new'),
              autoComplete: 'new-password',
              onChange: (event) => setPassword(event.target.value),
              style: Object.assign({}, inputStyle, { flex: '1 1 150px' }),
            }),
            h('input', {
              type: 'password',
              value: confirmation,
              placeholder: tt('settings.password.confirm'),
              'aria-label': tt('settings.password.confirm'),
              autoComplete: 'new-password',
              onChange: (event) => setConfirmation(event.target.value),
              style: Object.assign({}, inputStyle, { flex: '1 1 150px' }),
            }),
          ),
          h(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: '8px' } },
            h('button', { type: 'button', style: textButtonStyle(true), onClick: () => void savePassword() }, tt('settings.password.set')),
            h(
              'button',
              {
                type: 'button',
                style: textButtonStyle(false),
                onClick: () => void clearPassword(),
                disabled: !state.hasPassword,
              },
              tt('settings.password.clear'),
            ),
          ),
          h(
            'div',
            {
              style: {
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                marginTop: '2px',
                padding: '10px 12px',
                borderRadius: '9px',
                border: '1px solid rgba(216, 163, 58, 0.55)',
                background: 'rgba(216, 163, 58, 0.14)',
                fontSize: '12.5px',
                lineHeight: 1.65,
                color: 'var(--dsw-alias-label-primary, #e8eaed)',
              },
            },
            h(
              'span',
              {
                'aria-hidden': true,
                style: {
                  flex: '0 0 auto',
                  width: '18px',
                  height: '18px',
                  marginTop: '1px',
                  borderRadius: '999px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'var(--dsw-alias-state-warn-primary, #d8a33a)',
                  color: '#1a1405',
                  fontSize: '12px',
                  fontWeight: 700,
                },
              },
              '!',
            ),
            h(
              'div',
              { style: { minWidth: 0 } },
              h(
                'div',
                { style: { fontSize: '13px', fontWeight: 600, marginBottom: '2px' } },
                tt('settings.password.recoveryTitle'),
              ),
              h('span', null, tt('settings.password.recoveryBefore')),
              h(
                'code',
                {
                  style: {
                    padding: '1px 5px',
                    borderRadius: '5px',
                    background: 'rgba(216, 163, 58, 0.22)',
                    border: '1px solid rgba(216, 163, 58, 0.45)',
                    fontFamily: 'var(--ds-font-family-code, ui-monospace, monospace)',
                    fontSize: '12px',
                    overflowWrap: 'anywhere',
                  },
                },
                '~/.dsh/dsh-ui-hide/state.json',
              ),
              h('span', null, tt('settings.password.recoveryAfter')),
            ),
          ),
        ),
        feedback.text ? h('div', { role: 'status', style: feedbackStyle }, feedback.text) : null,
      )
    }

    function SettingsIcon(props) {
      const size = props && typeof props.size === 'number' ? props.size : 16
      return h(
        'svg',
        { width: size, height: size, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M1.6 8s2.4-4.2 6.4-4.2S14.4 8 14.4 8s-2.4 4.2-6.4 4.2S1.6 8 1.6 8Z',
          stroke: 'currentColor',
          strokeWidth: 1.3,
          strokeLinejoin: 'round',
        }),
        h('circle', { cx: 8, cy: 8, r: 2.1, stroke: 'currentColor', strokeWidth: 1.3 }),
        h('path', { d: 'M2.6 13.4 13.4 2.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }),
      )
    }

    // ── Plugin ───────────────────────────────────────────────────────────────
    function apply(ctx) {
      const readLocale = () => {
        try {
          const locale = typeof ctx.get === 'function' ? ctx.get('locale') : null
          const snapshot = locale && typeof locale.getLocale === 'function' ? locale.getLocale() : null
          if (snapshot && typeof snapshot.active === 'string') localeId = snapshot.active
          return locale
        } catch {
          return null
        }
      }
      readLocale()

      ctx.effect(() => {
        const locale = readLocale()
        if (!locale || typeof locale.subscribe !== 'function') return undefined
        const off = locale.subscribe(() => {
          readLocale()
          emit({})
        })
        return () => {
          try {
            if (typeof off === 'function') off()
          } catch {
            /* already gone */
          }
        }
      })

      ctx.effect(() => installStyle())
      ctx.effect(() => installOverlays())
      ctx.effect(() => installShortcut(ctx))
      ctx.effect(() => installFallbackKeys())
      ctx.effect(() => installAnyKeyReveal())

      ctx.effect(() =>
        ctx.slots.inject('shell.overlay', () =>
          ctx.slots.register(
            { name: 'shell.overlay', id: 'dsh-ui-hide.gate', order: 1000 },
            GateCard,
          ),
        ),
      )

      ctx.effect(() =>
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register(
            { name: 'settings.section.icon', id: SECTION_ID, order: 505, label: () => tt('nav.label') },
            SettingsIcon,
          ),
        ),
      )

      ctx.effect(() =>
        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            { name: 'settings.section', id: SECTION_ID, order: 505, label: () => tt('nav.label') },
            SettingsSection,
          ),
        ),
      )

      void (async () => {
        const next = await loadState()
        if (!next) {
          emit({ ready: true })
          return
        }
        emit({ ready: true, state: next })
        syncClickRevealMode()
        syncIdleWatch()
        if (next.persist && next.hidden) hideNow()
      })()


      ctx.effect(() => () => {
        stopIdleWatch()
        endRecording()
        reveal()
        emit({ gate: null })
      })
    }

    return { inject: ['slots'], apply }
  },
})
