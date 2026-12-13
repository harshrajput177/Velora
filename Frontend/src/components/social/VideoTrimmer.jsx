import React, { useEffect, useRef, useState } from "react";
import "./VideoTrimmer.css";

const FRAME_COUNT = 8;
const MIN_SECONDS = 1;

const clock = (s) => {
  const t = Math.max(0, Math.round(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/** Grabs evenly spaced thumbnails from a local video for the filmstrip. */
const grabFrames = (src, duration) =>
  new Promise((resolve) => {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    v.src = src;
    const canvas = document.createElement("canvas");
    canvas.width = 54;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    const frames = [];
    let i = 0;

    const next = () => {
      if (i >= FRAME_COUNT) {
        resolve(frames);
        return;
      }
      v.currentTime = Math.min(duration - 0.05, ((i + 0.5) / FRAME_COUNT) * duration);
    };

    v.onseeked = () => {
      try {
        const scale = Math.max(canvas.width / v.videoWidth, canvas.height / v.videoHeight);
        const w = v.videoWidth * scale;
        const h = v.videoHeight * scale;
        ctx.drawImage(v, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        frames.push(canvas.toDataURL("image/jpeg", 0.6));
      } catch {
        frames.push("");
      }
      i += 1;
      next();
    };
    v.onloadeddata = next;
    v.onerror = () => resolve(frames);
  });

/**
 * WhatsApp-style trimmer: a filmstrip with a draggable window (max 15 s).
 * Drag the handles to change the length, drag the window to move it.
 */
export default function VideoTrimmer({ src, duration, value, onChange, maxSeconds = 15 }) {
  const stripRef = useRef(null);
  const dragRef = useRef(null);
  const [frames, setFrames] = useState([]);

  useEffect(() => {
    let alive = true;
    if (src && duration > 0) {
      grabFrames(src, duration).then((f) => alive && setFrames(f));
    }
    return () => {
      alive = false;
    };
  }, [src, duration]);

  // Latest props for the pointer handlers, which stay stable for the whole drag
  const live = useRef({ duration, maxSeconds, onChange, value });
  live.current = { duration, maxSeconds, onChange, value };

  const secondsAt = (clientX) => {
    const rect = stripRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * live.current.duration;
  };

  const onPointerMove = useRef((e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const { duration: dur, maxSeconds: max, onChange: emit } = live.current;
    const t = secondsAt(e.clientX);
    let { start, end } = drag.origin;

    if (drag.kind === "start") {
      start = Math.min(Math.max(t, end - max, 0), end - MIN_SECONDS);
    } else if (drag.kind === "end") {
      end = Math.max(Math.min(t, start + max, dur), start + MIN_SECONDS);
    } else {
      const len = end - start;
      start = Math.min(Math.max(drag.origin.start + (t - drag.grabAt), 0), dur - len);
      end = start + len;
    }
    emit({ start, end });
  }).current;

  const stopDrag = useRef(() => {
    dragRef.current = null;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", stopDrag);
    window.removeEventListener("pointercancel", stopDrag);
  }).current;

  const startDrag = (kind) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragRef.current = { kind, origin: { ...live.current.value }, grabAt: secondsAt(e.clientX) };
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);
  };

  // only on unmount
  useEffect(() => stopDrag, [stopDrag]);

  const nudge = (kind) => (e) => {
    const step = e.shiftKey ? 1 : 0.25;
    let { start, end } = value;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const d = e.key === "ArrowLeft" ? -step : step;
    if (kind === "start") start = Math.min(Math.max(start + d, end - maxSeconds, 0), end - MIN_SECONDS);
    else end = Math.max(Math.min(end + d, start + maxSeconds, duration), start + MIN_SECONDS);
    onChange({ start, end });
  };

  const left = (value.start / duration) * 100;
  const width = ((value.end - value.start) / duration) * 100;

  return (
    <div className="vt" onClick={(e) => e.stopPropagation()}>
      <div className="vt-meta">
        <span>{clock(value.start)} – {clock(value.end)}</span>
        <strong>{Math.round(value.end - value.start)}s of {maxSeconds}s</strong>
      </div>

      <div className="vt-strip" ref={stripRef}>
        <div className="vt-frames" aria-hidden="true">
          {Array.from({ length: FRAME_COUNT }).map((_, i) => (
            <span key={i} style={frames[i] ? { backgroundImage: `url(${frames[i]})` } : undefined} />
          ))}
        </div>
        <div className="vt-shade" style={{ left: 0, width: `${left}%` }} />
        <div className="vt-shade" style={{ left: `${left + width}%`, right: 0 }} />

        <div
          className="vt-window"
          style={{ left: `${left}%`, width: `${width}%` }}
          onPointerDown={startDrag("move")}
          role="group"
          aria-label="Selected part of the video"
        >
          <button
            type="button"
            className="vt-handle vt-handle-start"
            onPointerDown={startDrag("start")}
            onKeyDown={nudge("start")}
            aria-label={`Start at ${clock(value.start)}`}
          />
          <button
            type="button"
            className="vt-handle vt-handle-end"
            onPointerDown={startDrag("end")}
            onKeyDown={nudge("end")}
            aria-label={`End at ${clock(value.end)}`}
          />
        </div>
      </div>

      <p className="vt-hint">Drag the edges or slide the box to pick up to {maxSeconds} seconds.</p>
    </div>
  );
}
