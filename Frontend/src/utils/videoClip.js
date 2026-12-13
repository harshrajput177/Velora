/**
 * Cuts [start, end] out of a video file and re-encodes it small enough to upload,
 * the way WhatsApp prepares a status video. Runs in the browser: the clip is
 * played into a canvas (scaled down to `maxSide`) and recorded with MediaRecorder,
 * so it takes about as long as the clip itself.
 *
 * 15 s at the default ~2 Mbps comes out around 4 MB, well under the 10 MB limit.
 */

const MIME_CANDIDATES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm"
];

export const canMakeClip = () =>
  typeof window !== "undefined" &&
  typeof window.MediaRecorder !== "undefined" &&
  typeof HTMLCanvasElement !== "undefined" &&
  "captureStream" in HTMLCanvasElement.prototype;

const pickMime = () =>
  MIME_CANDIDATES.find((t) => {
    try {
      return window.MediaRecorder.isTypeSupported(t);
    } catch {
      return false;
    }
  }) || "";

const once = (el, event) =>
  new Promise((resolve, reject) => {
    const ok = () => {
      el.removeEventListener("error", bad);
      resolve();
    };
    const bad = () => {
      el.removeEventListener(event, ok);
      reject(new Error("This video couldn't be opened. Try an MP4 video."));
    };
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", bad, { once: true });
  });

const even = (n) => Math.max(2, Math.round(n / 2) * 2);

export async function makeStoryClip(
  file,
  start,
  end,
  { onProgress, maxSide = 720, videoBitsPerSecond = 2_000_000 } = {}
) {
  if (!canMakeClip()) {
    throw new Error("This browser can't shorten videos. Choose a video under 10 MB, or try Chrome.");
  }

  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  let audioCtx = null;
  let raf = 0;
  let watchdog = 0;

  const cleanup = () => {
    cancelAnimationFrame(raf);
    clearInterval(watchdog);
    try {
      video.pause();
    } catch {
      /* ignore */
    }
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    if (audioCtx) audioCtx.close().catch(() => {});
  };

  try {
    await once(video, "loadedmetadata");

    const w = video.videoWidth || 720;
    const h = video.videoHeight || 1280;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = even(w * scale);
    canvas.height = even(h * scale);
    const ctx = canvas.getContext("2d");

    const tracks = [...canvas.captureStream(30).getVideoTracks()];

    // Sound goes straight into the recording, not to the speakers.
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      const source = audioCtx.createMediaElementSource(video);
      const dest = audioCtx.createMediaStreamDestination();
      source.connect(dest);
      tracks.push(...dest.stream.getAudioTracks());
      await audioCtx.resume();
    } catch {
      audioCtx = null; // record without sound rather than fail
    }

    video.currentTime = Math.max(0, start);
    await once(video, "seeked");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const mime = pickMime();
    const recorder = new window.MediaRecorder(
      new window.MediaStream(tracks),
      mime ? { mimeType: mime, videoBitsPerSecond, audioBitsPerSecond: 96_000 } : { videoBitsPerSecond }
    );
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const stopped = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    const length = Math.max(0.1, end - start);
    let lastTime = -1;
    let stalledFor = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      clearInterval(watchdog);
      video.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };

    const draw = () => {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const done = Math.min(1, (video.currentTime - start) / length);
      onProgress?.(Math.max(0, done));
      if (video.currentTime >= end || video.ended) finish();
      else raf = requestAnimationFrame(draw);
    };

    recorder.start(250);
    try {
      await video.play();
    } catch {
      // autoplay with sound refused: keep going without sound
      video.muted = true;
      await video.play();
    }
    raf = requestAnimationFrame(draw);
    video.addEventListener("ended", finish, { once: true });

    // if playback freezes (tab hidden, decoder stuck), stop instead of hanging forever
    await new Promise((resolve, reject) => {
      watchdog = setInterval(() => {
        if (finished) {
          clearInterval(watchdog);
          resolve();
          return;
        }
        if (video.currentTime === lastTime) stalledFor += 1;
        else stalledFor = 0;
        lastTime = video.currentTime;
        if (stalledFor >= 8) {
          finish();
          reject(new Error("Preparing the video stopped. Keep this tab open and try again."));
        }
      }, 1000);
      video.addEventListener("pause", () => finished && resolve(), { once: false });
    });

    await stopped;
    onProgress?.(1);

    const type = (mime.split(";")[0] || chunks[0]?.type?.split(";")[0] || "video/webm").trim();
    const ext = type === "video/mp4" ? "mp4" : "webm";
    const clip = new File(chunks, `story-${Date.now()}.${ext}`, { type });
    if (!clip.size) throw new Error("Couldn't prepare this video. Try another one.");
    return clip;
  } finally {
    cleanup();
  }
}

/**
 * Browsers record VP9/Opus (in WebM or MP4), which iPhones don't always play.
 * Cloudinary converts on delivery, so ask for H.264 + AAC in an .mp4 file.
 */
export const preferMp4Delivery = (url) => {
  if (typeof url !== "string" || !/res\.cloudinary\.com\/.+\/video\/upload\//.test(url)) return url;
  if (/\/video\/upload\/vc_h264/.test(url)) return url;
  return url
    .replace("/video/upload/", "/video/upload/vc_h264,ac_aac/")
    .replace(/\.(webm|mp4|mov)(\?|$)/i, ".mp4$2");
};
