interface FullscreenDoc extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

const CUSTOM_EVENT = 'agl-fullscreen-change';

export function isNativeFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  return isNativeFullscreenActive() || document.body.classList.contains('pseudo-fullscreen');
}

function withTimeout<T>(value: Promise<T> | T, ms: number): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => resolve(undefined), ms);
    Promise.resolve(value).then(
      (res) => {
        window.clearTimeout(timer);
        resolve(res);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

let lastNativeEnterAt = 0;
let exitingByUser = false;

export async function toggleFullscreen(): Promise<{ active: boolean; pseudo: boolean }> {
  if (typeof document === 'undefined') return { active: false, pseudo: false };
  const doc = document as FullscreenDoc;
  const root = document.documentElement as FullscreenEl;

  try {
    if (isNativeFullscreenActive()) {
      exitingByUser = true;
      try {
        if (doc.exitFullscreen) {
          await withTimeout(doc.exitFullscreen(), 400);
        } else if (doc.webkitExitFullscreen) {
          await withTimeout(doc.webkitExitFullscreen(), 400);
        }
      } finally {
        window.setTimeout(() => {
          exitingByUser = false;
        }, 450);
      }
      document.body.classList.remove('pseudo-fullscreen');
      window.dispatchEvent(new Event(CUSTOM_EVENT));
      return { active: false, pseudo: false };
    }

    if (document.body.classList.contains('pseudo-fullscreen')) {
      document.body.classList.remove('pseudo-fullscreen');
      window.dispatchEvent(new Event(CUSTOM_EVENT));
      return { active: false, pseudo: true };
    }

    if (root.requestFullscreen && doc.fullscreenEnabled !== false) {
      lastNativeEnterAt = Date.now();
      await withTimeout(
        root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions),
        400
      );
      if (isNativeFullscreenActive()) {
        lastNativeEnterAt = Date.now();
        window.dispatchEvent(new Event(CUSTOM_EVENT));
        return { active: true, pseudo: false };
      }
      lastNativeEnterAt = 0;
    } else if (root.webkitRequestFullscreen && doc.webkitFullscreenEnabled !== false) {
      lastNativeEnterAt = Date.now();
      await withTimeout(root.webkitRequestFullscreen(), 400);
      if (isNativeFullscreenActive()) {
        lastNativeEnterAt = Date.now();
        window.dispatchEvent(new Event(CUSTOM_EVENT));
        return { active: true, pseudo: false };
      }
      lastNativeEnterAt = 0;
    }
  } catch {
    lastNativeEnterAt = 0;
    // 部分移动端浏览器（如 iOS Safari）不支持原生 Fullscreen API，回退至沉浸式全屏视口
  }

  const next = !document.body.classList.contains('pseudo-fullscreen');
  document.body.classList.toggle('pseudo-fullscreen', next);
  try {
    window.scrollTo(0, 1);
  } catch {
    // 忽略滚动限制
  }
  window.dispatchEvent(new Event(CUSTOM_EVENT));
  return { active: next, pseudo: true };
}

export function onFullscreenChange(listener: (active: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  let lastActive = isFullscreenActive();
  const handleNativeChange = () => {
    // 若宿主浏览器/内置 WebView 在进入原生全屏后瞬间（< 500ms）自动撤回，平滑降级为沉浸全屏
    if (
      !isNativeFullscreenActive() &&
      !exitingByUser &&
      lastNativeEnterAt > 0 &&
      Date.now() - lastNativeEnterAt < 500
    ) {
      lastNativeEnterAt = 0;
      document.body.classList.add('pseudo-fullscreen');
    }
    handler();
  };
  const handler = () => {
    const next = isFullscreenActive();
    if (next === lastActive) return;
    lastActive = next;
    listener(next);
  };
  document.addEventListener('fullscreenchange', handleNativeChange);
  document.addEventListener('webkitfullscreenchange', handleNativeChange);
  window.addEventListener(CUSTOM_EVENT, handler);
  return () => {
    document.removeEventListener('fullscreenchange', handleNativeChange);
    document.removeEventListener('webkitfullscreenchange', handleNativeChange);
    window.removeEventListener(CUSTOM_EVENT, handler);
  };
}
