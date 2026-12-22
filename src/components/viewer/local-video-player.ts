import type { VideoPlayer } from "./youtube-player";

// The file remains in this tab. Keep the same clock contract for captions,
// section boundaries and exercises as the YouTube iframe.
export function localVideoPlayer(root: HTMLElement, file: File, onReady: () => void,
  onChange: () => void, onError: () => void): VideoPlayer {
  const video = document.createElement("video");
  const url = URL.createObjectURL(file);
  const listeners = new AbortController();
  const { signal } = listeners;
  video.controls = true;
  video.playsInline = true;
  video.style.cssText = "width:100%;height:100%;object-fit:contain";
  video.addEventListener("loadedmetadata", onReady, { once: true, signal });
  video.addEventListener("error", onError, { once: true, signal });
  for (const event of ["playing", "pause", "waiting", "seeked", "ended"]) {
    video.addEventListener(event, onChange, { signal });
  }
  root.replaceChildren(video);
  video.src = url;
  return {
    getCurrentTime: () => video.currentTime,
    getPlayerState: () => video.ended ? 0 : video.paused ? 2 : video.readyState < 3 ? 3 : 1,
    seekTo: time => {
      if (time >= video.duration) return onError();
      video.currentTime = time;
    },
    playVideo: () => { void video.play().catch(() => { /* Native controls remain available. */ }); },
    pauseVideo: () => video.pause(),
    destroy: () => {
      listeners.abort();
      video.pause();
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
    },
  };
}
