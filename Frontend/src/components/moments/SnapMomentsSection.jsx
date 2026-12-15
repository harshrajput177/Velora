import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiHeart,
  FiMapPin,
  FiCheckCircle,
  FiMessageCircle,
  FiShare2,
  FiChevronLeft,
  FiChevronRight,
  FiSend,
  FiGrid,
  FiCoffee,
  FiAward,
  FiShoppingBag,
  FiUsers,
  FiFilm
} from "react-icons/fi";
import confetti from "canvas-confetti";
import {
  fetchCompanionMoments,
  openConversationApi,
  togglePhotoLikeApi
} from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import PostDetailModal from "../social/PostDetailModal";
import "./SnapMomentsSection.css";
import Media from "../media/Media";
import { personalizeInteraction } from "../../utils/photoInteraction";

const CATEGORIES = [
  { id: "all", label: "All", icon: <FiGrid size={13} /> },
  { id: "coffee", label: "Coffee", icon: <FiCoffee size={13} /> },
  { id: "dinner", label: "Dining", icon: <FiAward size={13} /> },
  { id: "shopping", label: "Shopping", icon: <FiShoppingBag size={13} /> },
  { id: "event", label: "Events", icon: <FiUsers size={13} /> },
  { id: "movie", label: "Movies", icon: <FiFilm size={13} /> }
];

const buildMomentFromCompanion = (c) => {
  const mainPhoto = c.photos?.[1] || c.photos?.[0] || "";
  const firstActivity = c.companionActivities?.[0] || "Coffee & Conversation";
  const category = firstActivity.toLowerCase().includes("shop")
    ? "shopping"
    : firstActivity.toLowerCase().includes("movie")
    ? "movie"
    : firstActivity.toLowerCase().includes("dinner") || firstActivity.toLowerCase().includes("food")
    ? "dinner"
    : firstActivity.toLowerCase().includes("event") || firstActivity.toLowerCase().includes("music")
    ? "event"
    : "coffee";

  return {
    id: `moment-${c._id || c.id}`,
    companionId: String(c._id || c.id),
    name: c.firstName,
    gender: c.gender,
    avatar: c.photos?.[0] || "",
    photo: mainPhoto,
    photoUrl: mainPhoto,
    caption: c.bio,
    location: `${c.area}, ${c.city}`,
    activity: firstActivity,
    activityId: category,
    time: c.availableNow ? "Active now" : "Recently online",
    isOnline: Boolean(c.availableNow),
    rate: c.hourlyRate,
    likesCount: 0,
    likedByMe: false,
    likedUsers: [],
    commentsCount: 0,
    comments: [],
    category,
    companion: c
  };
};

const SnapMomentsSection = ({ onOpenBookingModal, companions = null }) => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket() || {};
  const myId = user?.id || user?._id ? String(user.id || user._id) : null;

  const [selectedCategory, setSelectedCategory] = useState("all");
  const [fetchedMoments, setFetchedMoments] = useState([]);
  const [interactionsMap, setInteractionsMap] = useState({});
  const [activeModalSnap, setActiveModalSnap] = useState(null);
  const [burstMap, setBurstMap] = useState({});
  const [scrollState, setScrollState] = useState({ left: false, right: false });
  const lastTapRef = useRef({});
  const trackRef = useRef(null);

  // Always fetch real PhotoInteraction stats from backend so likes & comments are live & persistent
  useEffect(() => {
    let active = true;
    fetchCompanionMoments()
      .then((list) => {
        if (!active) return;
        const filtered = myId
          ? list.filter((m) => String(m.companion?.user || m.companionId || "") !== myId)
          : list;
        setFetchedMoments(filtered);

        const nextMap = {};
        filtered.forEach((m) => {
          const url = m.photoUrl || m.photo;
          if (url) {
            nextMap[url] = {
              companionId: String(m.companionId),
              photoUrl: url,
              likesCount: m.likesCount ?? m.likes ?? 0,
              likedByMe: Boolean(m.likedByMe),
              likedUsers: Array.isArray(m.likedUsers) ? m.likedUsers : [],
              commentsCount: m.commentsCount ?? (m.comments?.length || 0),
              comments: Array.isArray(m.comments) ? m.comments : []
            };
          }
        });
        setInteractionsMap((prev) => ({ ...nextMap, ...prev }));
      })
      .catch(() => {
        if (active) setFetchedMoments([]);
      });
    return () => {
      active = false;
    };
  }, [myId]);

  // Real-time Socket.io sync for likes & comments across users
  useEffect(() => {
    if (!socket) return undefined;
    const handlePhotoUpdated = (data) => {
      if (!data?.photoUrl) return;
      const mine = personalizeInteraction(data, myId);
      setInteractionsMap((prev) => ({
        ...prev,
        [data.photoUrl]: {
          companionId: String(data.companionId || prev[data.photoUrl]?.companionId || ""),
          photoUrl: data.photoUrl,
          likesCount: mine.likesCount,
          likedByMe: mine.likedByMe,
          likes: mine.likes,
          likedUsers: Array.isArray(data.likedUsers)
            ? data.likedUsers
            : prev[data.photoUrl]?.likedUsers || [],
          commentsCount: Array.isArray(mine.comments) ? mine.comments.length : 0,
          comments: Array.isArray(mine.comments) ? mine.comments : []
        }
      }));
    };
    socket.on("photo:updated", handlePhotoUpdated);
    return () => socket.off("photo:updated", handlePhotoUpdated);
  }, [socket, myId]);

  const moments = useMemo(() => {
    if (Array.isArray(companions)) {
      return companions
        .filter((c) => !myId || String(c.userId || c.user || "") !== myId)
        .slice(0, 12)
        .map(buildMomentFromCompanion);
    }
    return fetchedMoments;
  }, [companions, fetchedMoments, myId]);

  const filteredSnaps = useMemo(
    () => moments.filter((s) => selectedCategory === "all" || s.category === selectedCategory),
    [moments, selectedCategory]
  );

  // Only show category chips that actually have posts
  const availableCategories = useMemo(() => {
    const present = new Set(moments.map((m) => m.category));
    return CATEGORIES.filter((c) => c.id === "all" || present.has(c.id));
  }, [moments]);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setScrollState({
      left: el.scrollLeft > 8,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8
    });
  }, []);

  useEffect(() => {
    updateScrollState();
    window.addEventListener("resize", updateScrollState);
    return () => window.removeEventListener("resize", updateScrollState);
  }, [filteredSnaps, updateScrollState]);

  const scrollTrack = (dir) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 300), behavior: "smooth" });
  };

  const handleCategoryChange = (id) => {
    setSelectedCategory(id);
    if (trackRef.current) trackRef.current.scrollTo({ left: 0, behavior: "smooth" });
  };

  const handleInteractionUpdate = (updated) => {
    if (!updated?.photoUrl) return;
    setInteractionsMap((prev) => ({
      ...prev,
      [updated.photoUrl]: updated
    }));
  };

  const triggerBurst = (snapId) => {
    setBurstMap((prev) => ({ ...prev, [snapId]: true }));
    setTimeout(() => {
      setBurstMap((prev) => ({ ...prev, [snapId]: false }));
    }, 750);
  };

  const handleToggleLike = async (e, snap, onlyIfNotLiked = false) => {
    if (e) e.stopPropagation();
    if (!isAuthenticated) return navigate("/login");

    const url = snap.photoUrl || snap.photo;
    const cur = interactionsMap[url];
    if (onlyIfNotLiked && cur?.likedByMe) {
      triggerBurst(snap.id);
      return;
    }

    try {
      const updated = await togglePhotoLikeApi(snap.companionId, url);
      if (updated) {
        handleInteractionUpdate(updated);
        if (updated.likedByMe) {
          triggerBurst(snap.id);
          try {
            confetti({ particleCount: 28, spread: 48, origin: { y: 0.7 } });
          } catch {}
        }
      }
    } catch {
      /* ignore silent failure */
    }
  };

  const handlePhotoTap = (e, snap) => {
    e.stopPropagation();
    const now = Date.now();
    const prev = lastTapRef.current[snap.id] || 0;
    lastTapRef.current[snap.id] = now;
    if (now - prev < 280) {
      handleToggleLike(e, snap, true);
    }
  };

  const handleChat = async (e, snap) => {
    e.stopPropagation();
    if (!isAuthenticated) return navigate("/login");
    try {
      const convo = await openConversationApi(snap.companionId);
      navigate(`/messages?convo=${convo._id}`);
    } catch (err) {
      toast.error(err.message || "Could not open chat.");
    }
  };

  const handleShare = async (e, snap) => {
    e.stopPropagation();
    const url = `${window.location.origin}/companion/${snap.companionId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${snap.name} on Velora`,
          text: snap.caption || `Check out ${snap.name}'s post on Velora`,
          url
        });
      } else {
        await navigator.clipboard.writeText(url);
        toast.success("Post link copied!");
      }
    } catch {
      /* cancelled */
    }
  };

  if (moments.length === 0) return null;

  const modalPhotos = activeModalSnap
    ? activeModalSnap.companion?.photos?.length
      ? activeModalSnap.companion.photos
      : [activeModalSnap.photo]
    : [];
  const modalInitialIdx = activeModalSnap
    ? Math.max(0, modalPhotos.indexOf(activeModalSnap.photo))
    : 0;

  return (
    <section className="snap-section" aria-labelledby="snap-section-title">
      {/* Header */}
      <header className="snap-head">
        <div className="snap-head-text">
          <h2 id="snap-section-title" className="snap-title">
            Recent moments
            <span className="snap-live" title="Likes and comments update live">
              <span className="snap-live-dot" /> Live
            </span>
          </h2>
          <p className="snap-subtitle">
            Double-tap a photo to like it. Open a post to comment or message the member.
          </p>
        </div>

        <div className="snap-head-controls">
          <div className="snap-cat-strip" role="tablist" aria-label="Filter posts by activity">
            {availableCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={selectedCategory === cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                className={`snap-chip ${selectedCategory === cat.id ? "is-active" : ""}`}
              >
                {cat.icon} {cat.label}
              </button>
            ))}
          </div>
          <div className="snap-arrows" aria-hidden="false">
            <button
              type="button"
              className="snap-arrow"
              onClick={() => scrollTrack(-1)}
              disabled={!scrollState.left}
              aria-label="Scroll posts left"
            >
              <FiChevronLeft size={18} />
            </button>
            <button
              type="button"
              className="snap-arrow"
              onClick={() => scrollTrack(1)}
              disabled={!scrollState.right}
              aria-label="Scroll posts right"
            >
              <FiChevronRight size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Cards */}
      {filteredSnaps.length === 0 ? (
        <div className="snap-empty">
          <p className="snap-empty-title">No posts in this category yet</p>
          <p className="snap-empty-text">Try another activity or view all posts.</p>
          <button type="button" className="snap-btn snap-btn-soft" onClick={() => handleCategoryChange("all")}>
            Show all posts
          </button>
        </div>
      ) : (
        <div className="snap-track-wrap">
          <div className="snap-track" ref={trackRef} onScroll={updateScrollState}>
            {filteredSnaps.map((snap) => {
              const url = snap.photoUrl || snap.photo;
              const live = interactionsMap[url] || snap;
              const userLiked = Boolean(live.likedByMe);
              const likeCount = live.likesCount ?? snap.likesCount ?? 0;
              const comments = Array.isArray(live.comments) ? live.comments : [];
              const commentsCount = live.commentsCount ?? comments.length;
              const latestComment = comments.length > 0 ? comments[comments.length - 1] : null;
              const city = (snap.location || "").split(",")[0];

              return (
                <article key={snap.id} className="snap-card">
                  {/* Media */}
                  <div
                    className="snap-media"
                    onClick={(e) => handlePhotoTap(e, snap)}
                    onDoubleClick={(e) => handleToggleLike(e, snap, true)}
                  >
                    <Media
                      mode="play"
                      src={snap.photo}
                      alt={`${snap.name}'s post`}
                      className="snap-photo-img"
                      loading="lazy"
                      draggable="false"
                    />
                    <div className="snap-media-shade" aria-hidden="true" />

                    <button
                      type="button"
                      className="snap-author"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/companion/${snap.companionId}`);
                      }}
                      aria-label={`View ${snap.name}'s profile`}
                    >
                      <span className="snap-avatar">
                        <img src={snap.avatar || snap.photo} alt="" />
                        {snap.isOnline && <span className="snap-online" />}
                      </span>
                      <span className="snap-author-text">
                        <span className="snap-author-name">
                          {snap.name}
                          <FiCheckCircle size={12} className="snap-verified" />
                        </span>
                        <span className="snap-author-meta">
                          <FiMapPin size={10} /> {city} · {snap.time}
                        </span>
                      </span>
                    </button>

                    <span className="snap-rate">₹{snap.rate}/hr</span>
                    <span className="snap-activity">{snap.activity}</span>

                    {burstMap[snap.id] && (
                      <div className="snap-heart-burst" aria-hidden="true">
                        <FiHeart size={76} fill="currentColor" />
                      </div>
                    )}
                  </div>

                  {/* Body */}
                  <div className="snap-body">
                    <div className="snap-actions">
                      <button
                        type="button"
                        onClick={(e) => handleToggleLike(e, snap)}
                        className={`snap-ig-btn ${userLiked ? "is-liked" : ""}`}
                        aria-label={userLiked ? "Unlike post" : "Like post"}
                        aria-pressed={userLiked}
                      >
                        <FiHeart size={20} fill={userLiked ? "currentColor" : "none"} />
                        <span>{likeCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveModalSnap(snap);
                        }}
                        className="snap-ig-btn"
                        aria-label="Open comments"
                      >
                        <FiMessageCircle size={20} />
                        <span>{commentsCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => handleShare(e, snap)}
                        className="snap-ig-btn snap-ig-share"
                        aria-label="Share post"
                      >
                        <FiShare2 size={19} />
                      </button>
                    </div>

                    {snap.caption ? (
                      <p className="snap-caption">
                        <strong>{snap.name}</strong> {snap.caption}
                      </p>
                    ) : null}

                    <button
                      type="button"
                      className="snap-comment-preview"
                      onClick={() => setActiveModalSnap(snap)}
                    >
                      {latestComment ? (
                        <span className="snap-comment-latest">
                          <strong>{latestComment.userName}</strong> {latestComment.text}
                        </span>
                      ) : null}
                      <span className="snap-comment-cta">
                        {commentsCount > 1
                          ? `View all ${commentsCount} comments`
                          : commentsCount === 1
                          ? "Reply to this comment"
                          : "Be the first to comment"}
                      </span>
                    </button>

                    <div className="snap-footer">
                      <button
                        type="button"
                        onClick={(e) => handleChat(e, snap)}
                        className="snap-btn snap-btn-soft"
                      >
                        <FiSend size={14} /> Message
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/companion/${snap.companionId}`)}
                        className="snap-btn snap-btn-primary"
                      >
                        View profile
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          {scrollState.left && <span className="snap-fade snap-fade-left" aria-hidden="true" />}
          {scrollState.right && <span className="snap-fade snap-fade-right" aria-hidden="true" />}
        </div>
      )}

      {/* Full post modal */}
      <PostDetailModal
        show={Boolean(activeModalSnap)}
        onClose={() => setActiveModalSnap(null)}
        companion={
          activeModalSnap
            ? {
                ...(activeModalSnap.companion || {}),
                _id: activeModalSnap.companionId,
                firstName: activeModalSnap.name,
                photos: modalPhotos,
                bio: activeModalSnap.caption
              }
            : null
        }
        photos={modalPhotos}
        initialIdx={modalInitialIdx}
        interactions={interactionsMap}
        onInteractionUpdate={handleInteractionUpdate}
        onShowToast={(msg, type) => toast.show(msg, type)}
      />
    </section>
  );
};

export default SnapMomentsSection;