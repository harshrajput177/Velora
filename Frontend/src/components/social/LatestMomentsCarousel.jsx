import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import {
  fetchCompanionMoments,
  togglePhotoLikeApi
} from "../../services/apiService";
import PostDetailModal from "./PostDetailModal";
import confetti from "canvas-confetti";
import {
  FiHeart,
  FiMessageCircle,
  FiChevronLeft,
  FiChevronRight,
  FiCheckCircle,
  FiArrowUpRight
} from "react-icons/fi";
import { FaHeart } from "react-icons/fa";
import "./LatestMomentsCarousel.css";
import Media from "../media/Media";
<<<<<<< HEAD
import { personalizeInteraction } from "../../utils/photoInteraction";
import ConnectButton from "../connect/ConnectButton";
import { useConnection } from "../../utils/connections";
import { PLACEHOLDER_AVATAR } from "../../utils/avatar";
=======
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

const DEFAULT_AVATAR =
  PLACEHOLDER_AVATAR;

const timeAgo = (dateStr) => {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short"
  });
};

/** Rose Connect pill on a moment; falls back to "View" when connecting isn't possible. */
const MomentConnect = ({ targetId, name }) => {
  const conn = useConnection(targetId || null);
  if (!conn.loading && !conn.error && conn.connectable && conn.status !== "self") {
    return (
      <span className="lmc-connect" onClick={(e) => e.stopPropagation()}>
        <ConnectButton targetId={targetId} name={name} size="sm" />
      </span>
    );
  }
  return (
    <span className="lmc-open-chip">
      View <FiArrowUpRight size={12} />
    </span>
  );
};

export default function LatestMomentsCarousel({ maxPosts = 10 }) {
  const { isAuthenticated, user } = useAuth();
  const myId = user?.id || user?._id ? String(user.id || user._id) : null;
  const { socket } = useSocket() || {};
  const navigate = useNavigate();
  const trackRef = useRef(null);
  const lastTapRef = useRef({});

  const [moments, setMoments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [interactionsMap, setInteractionsMap] = useState({});
  const [activeModal, setActiveModal] = useState(null);
  const [heartBurstIdx, setHeartBurstIdx] = useState(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  useEffect(() => {
    fetchCompanionMoments()
      .then((data) => setMoments((data || []).slice(0, maxPosts)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [maxPosts]);

  useEffect(() => {
    if (!socket) return;
    // the server sends the interaction itself: { companionId, photoUrl, likes, comments, ... }
    const handler = (data) => {
      const payload = data?.interaction || data;
      if (!payload?.photoUrl) return;
      const key = `${payload.companionId}:${payload.photoUrl}`;
      setInteractionsMap((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), ...personalizeInteraction(payload, myId) }
      }));
    };
    socket.on("photo:updated", handler);
    return () => socket.off("photo:updated", handler);
  }, [socket, myId]);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 10);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 10);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [moments, loading, updateScrollButtons]);

  const scrollByCards = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  const photoOf = (m) => m.photoUrl || m.photo || "";

  const getInteraction = useCallback(
    (m) => {
      const url = m.photoUrl || m.photo;
      const key = `${m.companionId}:${url}`;
      return interactionsMap[key] || m;
    },
    [interactionsMap]
  );

  const handleInteractionUpdate = useCallback((companionId, url, updated) => {
    if (!updated) return;
    setInteractionsMap((prev) => ({
      ...prev,
      [`${companionId}:${url}`]: updated
    }));
  }, []);

  const handleToggleLike = async (m, e) => {
    e?.stopPropagation?.();
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    const url = photoOf(m);
    try {
      const updated = await togglePhotoLikeApi(m.companionId, url);
      if (updated) {
        const current = getInteraction(m);
        const nowLiked =
          updated.likedByMe !== undefined
            ? updated.likedByMe
            : !current.likedByMe;
        setInteractionsMap((prev) => ({
          ...prev,
          [`${m.companionId}:${url}`]: {
            ...current,
            likesCount:
              updated.likesCount ??
              updated.likes?.length ??
              current.likesCount,
            likedByMe: nowLiked,
            likes: updated.likes || current.likes
          }
        }));
        if (nowLiked && !current.likedByMe) {
          try {
            confetti({ particleCount: 35, spread: 45, origin: { y: 0.7 } });
          } catch {}
        }
      }
    } catch {}
  };

  const handlePhotoTap = (m, idx) => {
    const now = Date.now();
    const key = `${m.companionId}:${photoOf(m)}`;
    if (now - (lastTapRef.current[key] || 0) < 320) {
      if (!getInteraction(m).likedByMe) handleToggleLike(m);
      setHeartBurstIdx(idx);
      setTimeout(() => setHeartBurstIdx(null), 750);
    } else {
      setTimeout(() => {
        if (Date.now() - (lastTapRef.current[key] || 0) >= 310) {
          setActiveModal(m);
        }
      }, 320);
    }
    lastTapRef.current[key] = now;
  };

  if (loading) {
    return (
      <section className="lmc-section vl-wrap" aria-label="Latest Moments">
        <div className="lmc-head">
          <div>
            <span className="vl-eyebrow">Community Feed</span>
            <h2 className="vl-h2">Latest Moments</h2>
          </div>
        </div>
        <div className="lmc-track">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="lmc-skel-card" />
          ))}
        </div>
      </section>
    );
  }

  if (!moments.length) return null;

  const modalCompanion = activeModal
    ? {
        ...(activeModal.companion || {}),
        _id: activeModal.companionId,
        firstName: activeModal.name,
        photos: [photoOf(activeModal)].filter(Boolean),
        bio: activeModal.caption
      }
    : null;

  const modalPhotos = activeModal
    ? [photoOf(activeModal)].filter(Boolean)
    : [];

  return (
    <section className="lmc-section vl-wrap" aria-label="Latest Moments">
      <div className="lmc-head">
        <div>
          <div className="lmc-eyebrow-row">
            <span className="lmc-live-dot" />
            <span className="vl-eyebrow">Latest Moments</span>
          </div>
          <h2 className="vl-h2">Fresh posts from companions</h2>
          <p className="lmc-sub">
            Tap any moment to like, comment, or visit their full profile gallery.
          </p>
        </div>

        <div className="lmc-head-controls">
          {canScrollLeft && (
            <button
              type="button"
              className="lmc-nav-btn"
              onClick={() => scrollByCards(-1)}
              aria-label="Scroll moments left"
            >
              <FiChevronLeft size={18} />
            </button>
          )}
          {canScrollRight && (
            <button
              type="button"
              className="lmc-nav-btn"
              onClick={() => scrollByCards(1)}
              aria-label="Scroll moments right"
            >
              <FiChevronRight size={18} />
            </button>
          )}
        </div>
      </div>

      <div
        className="lmc-track"
        ref={trackRef}
        onScroll={updateScrollButtons}
      >
        {moments.map((m, idx) => {
          const inter = getInteraction(m);
          const likesCount = inter.likesCount ?? inter.likes?.length ?? 0;
          const commentsCount =
            inter.commentsCount ?? inter.comments?.length ?? 0;
          const liked = Boolean(inter.likedByMe);
          const imgUrl = photoOf(m);

          return (
            <article
              key={`${m.companionId}-${imgUrl}-${idx}`}
              className="lmc-card"
              onClick={() => handlePhotoTap(m, idx)}
            >
              <div className="lmc-media">
                <Media
                  mode="play"
                  src={imgUrl || DEFAULT_AVATAR}
                  alt={m.caption || `${m.name}'s moment`}
                  loading="lazy"
                />

                {/* Top Author Pill */}
                <button
                  type="button"
                  className="lmc-author-pill"
                  onClick={(e) => {
                    e.stopPropagation();
                    navigate(`/companion/${m.companionId}`);
                  }}
                >
                  <img
                    src={m.avatar || m.companion?.photos?.[0] || DEFAULT_AVATAR}
                    alt={m.name}
                  />
                  <span>{m.name}</span>
                  <FiCheckCircle size={12} className="lmc-verified" />
                </button>

                {/* Top Right Like Pill */}
                <button
                  type="button"
                  className={`lmc-like-pill ${liked ? "liked" : ""}`}
                  onClick={(e) => handleToggleLike(m, e)}
                  aria-label="Like moment"
                >
                  {liked ? <FaHeart size={13} /> : <FiHeart size={13} />}
                  {likesCount > 0 && <span>{likesCount}</span>}
                </button>

                {/* Double-tap heart burst */}
                {heartBurstIdx === idx && (
                  <div className="lmc-heart-burst" aria-hidden="true">
                    <FaHeart size={48} />
                  </div>
                )}

                {/* Bottom Overlay Caption */}
                <div className="lmc-overlay">
                  {m.caption && <p className="lmc-caption">{m.caption}</p>}
                  <div className="lmc-meta-row">
                    <span className="lmc-time">
                      {timeAgo(m.createdAt)}
                      {m.city ? ` • ${m.city}` : ""}
                    </span>
                    <div className="lmc-stats">
                      <span className="lmc-stat">
                        <FiMessageCircle size={12} /> {commentsCount}
                      </span>
                      <MomentConnect
                        targetId={String(m.companion?.user?._id || m.companion?.user || m.companionId || "")}
                        name={m.companion?.firstName || m.name}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {activeModal && modalCompanion && (
        <PostDetailModal
          show={Boolean(activeModal)}
          onHide={() => setActiveModal(null)}
          companion={modalCompanion}
          photos={modalPhotos}
          initialIndex={0}
          interactionsMap={interactionsMap}
          onInteractionUpdate={handleInteractionUpdate}
        />
      )}
    </section>
  );
}
