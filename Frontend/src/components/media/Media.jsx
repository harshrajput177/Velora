import React from "react";
import { FiPlay } from "react-icons/fi";
import { isVideoUrl } from "../../utils/media";
import "./Media.css";

/**
 * Renders a post/story item as <img> or <video> depending on its URL.
 * - mode="thumb": muted first frame with a small play badge (grids, thumbnails)
 * - mode="play":  muted, looping autoplay (hero / spotlight)
 * - mode="full":  with controls, starts playing (opened by a tap: lightbox, detail views)
 * - mode="controls": with controls, waits for the viewer to press play (feeds)
 */
export default function Media({ src, alt = "", className = "", mode = "thumb", ...rest }) {
  if (!isVideoUrl(src)) {
    return <img src={src} alt={alt} className={className} {...rest} />;
  }

  if (mode === "full" || mode === "controls") {
    return (
      <video
        src={src}
        className={className}
        controls
        autoPlay={mode === "full"}
        playsInline
        preload="metadata"
        {...rest}
      />
    );
  }

  return (
    <>
      <video
        src={mode === "thumb" ? `${src}#t=0.1` : src}
        className={className}
        muted
        playsInline
        loop={mode === "play"}
        autoPlay={mode === "play"}
        preload="metadata"
        aria-label={alt || "Video"}
        {...rest}
      />
      {mode === "thumb" && (
        <span className="vm-play-badge" aria-hidden="true">
          <FiPlay size={12} />
        </span>
      )}
    </>
  );
}
