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

export async function toggleFullscreen(): Promise<{ active: boolean; pseudo: boolean }> {
  if (typeof document === 'undefined') return { active: false, pseudo: false };
  const doc = document as FullscreenDoc;
  const root = document.documentElement as FullscreenEl;

  try {
    if (isNativeFullscreenActive()) {
      if (doc.exitFullscreen) {
        await doc.exitFullscreen();
      } else if (doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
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
      await root.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      if (isNativeFullscreenActive()) {
        window.dispatchEvent(new Event(CUSTOM_EVENT));
        return { active: true, pseudo: false };
      }
    } else if (root.webkitRequestFullscreen && doc.webkitFullscreenEnabled !== false) {
      await root.webkitRequestFullscreen();
      if (isNativeFullscreenActive()) {
        window.dispatchEvent(new Event(CUSTOM_EVENT));
        return { active: true, pseudo: false };
      }
    }
  } catch {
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
  const handler = () => listener(isFullscreenActive());
  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);
  window.addEventListener(CUSTOM_EVENT, handler);
  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
    window.removeEventListener(CUSTOM_EVENT, handler);
  };
}
