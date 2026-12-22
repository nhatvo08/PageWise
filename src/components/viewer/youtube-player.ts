export interface VideoPlayer {
  getCurrentTime(): number;
  getPlayerState(): number;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  destroy(): void;
}

interface PlayerApi {
  Player: new (element: HTMLElement, options: {
    videoId: string;
    host: string;
    width: string;
    height: string;
    playerVars: { start: number; playsinline: number; origin: string };
    events: { onReady: () => void; onError: (event: { data: number }) => void; onAutoplayBlocked: () => void; onStateChange: () => void };
  }) => VideoPlayer;
}

let loading: Promise<PlayerApi> | undefined;

// Shared by open readers. Failed script loads can be retried.
export function loadPlayer() {
  const host = window as Window & { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void };
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (loading) return loading;
  loading = new Promise<PlayerApi>((resolve, reject) => {
    const script = document.createElement("script");
    const previous = host.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(fail, 12000);
    function fail() {
      clearTimeout(timer);
      host.onYouTubeIframeAPIReady = previous;
      script.remove();
      loading = undefined;
      reject(new Error("YouTube player unavailable"));
    }
    host.onYouTubeIframeAPIReady = () => {
      if (!host.YT?.Player) return fail();
      clearTimeout(timer);
      host.onYouTubeIframeAPIReady = previous;
      resolve(host.YT);
      previous?.();
    };
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}
