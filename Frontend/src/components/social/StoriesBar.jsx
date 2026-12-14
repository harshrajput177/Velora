import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { FiPlus, FiChevronLeft, FiChevronRight } from "react-icons/fi";
import { fetchStoriesApi } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import CreateStoryModal from "./CreateStoryModal";
import StoryViewerModal from "./StoryViewerModal";
import "./StoriesBar.css";
import { PLACEHOLDER_AVATAR, initialsAvatar } from "../../utils/avatar";

const DEFAULT_AVATAR =
  PLACEHOLDER_AVATAR;

export default function StoriesBar() {
  const { user, profile, isAuthenticated } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const trayRef = useRef(null);

  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const loadStories = useCallback(async () => {
    try {
      const list = await fetchStoriesApi();
      setGroups(list || []);
    } catch {
      // silent fallback
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStories();
  }, [loadStories, isAuthenticated]);

  useEffect(() => {
    const refresh = () => loadStories();
    window.addEventListener("velora:story-created", refresh);
    return () => window.removeEventListener("velora:story-created", refresh);
  }, [loadStories]);

  useEffect(() => {
    if (!socket) return;
    const handleSync = () => loadStories();
    socket.on("story:created", handleSync);
    socket.on("story:updated", handleSync);
    socket.on("story:deleted", handleSync);
    return () => {
      socket.off("story:created", handleSync);
      socket.off("story:updated", handleSync);
      socket.off("story:deleted", handleSync);
    };
  }, [socket, loadStories]);

  const updateScrollButtons = useCallback(() => {
    const el = trayRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 8);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [groups, loading, updateScrollButtons]);

  const scrollTray = (direction) => {
    const el = trayRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * 280, behavior: "smooth" });
  };

  const myGroupIndex = groups.findIndex((g) => g.isMe);
  const myGroup = myGroupIndex >= 0 ? groups[myGroupIndex] : null;
  const otherGroups = groups
    .map((g, idx) => ({ ...g, originalIndex: idx }))
    .filter((g) => !g.isMe);

  const myAvatar =
    myGroup?.avatar || profile?.photos?.[0] || user?.photos?.[0] || initialsAvatar(user?.firstName || profile?.firstName);

  const handleCreateClick = (e) => {
    e?.stopPropagation?.();
    if (!isAuthenticated) {
      toast.info("Please log in to share a story.");
      navigate("/login");
      return;
    }
    setShowCreate(true);
  };

  const handleMyRingClick = () => {
    if (myGroup) {
      setViewerIndex(myGroupIndex);
    } else {
      handleCreateClick();
    }
  };

  return (
    <section className="ig-stories-strip" aria-label="Stories">
      <div className="ig-stories-inner">
        {canScrollLeft && (
          <button
            type="button"
            className="ig-scroll-arrow left"
            onClick={() => scrollTray(-1)}
            aria-label="Scroll stories left"
          >
            <FiChevronLeft size={16} />
          </button>
        )}

        <div
          className="ig-stories-tray"
          ref={trayRef}
          onScroll={updateScrollButtons}
        >
          {/* Your Story */}
          <div className="ig-story-item">
            <div
              className={`ig-avatar-ring ${myGroup ? "unseen" : "no-story"} ${myGroup?.hasSelected ? "is-selected" : myGroup?.hasConnects ? "is-connects" : ""}`}
              onClick={handleMyRingClick}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") handleMyRingClick();
              }}
              aria-label={myGroup ? "View your story" : "Add to your story"}
            >
              <div className="ig-avatar-inner">
                <img src={myAvatar} alt="Your story" />
              </div>
              <button
                type="button"
                className="ig-add-plus-badge"
                onClick={handleCreateClick}
                title="Add to your story"
                aria-label="Add to your story"
              >
                <FiPlus strokeWidth={3} />
              </button>
            </div>
            <span className="ig-username own">Your story</span>
          </div>

          {/* Loading Skeletons */}
          {loading &&
            [1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="ig-story-item ig-skeleton" aria-hidden="true">
                <div className="ig-skel-ring" />
                <div className="ig-skel-label" />
              </div>
            ))}

          {/* Other Users' Stories */}
          {!loading &&
            otherGroups.map((group) => (
              <div key={group.userId} className="ig-story-item">
                <div
                  className={`ig-avatar-ring ${group.hasUnseen ? "unseen" : "seen"} ${group.hasSelected ? "is-selected" : group.hasConnects ? "is-connects" : ""}`}
                  onClick={() => setViewerIndex(group.originalIndex)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      setViewerIndex(group.originalIndex);
                    }
                  }}
                  aria-label={`View ${group.name}'s story`}
                >
                  <div className="ig-avatar-inner">
                    <img src={group.avatar || initialsAvatar(group.name)} alt={group.name} />
                  </div>
                  {group.stories?.length > 1 && (
                    <span className="ig-story-count-badge">
                      {group.stories.length}
                    </span>
                  )}
                </div>
                <span className="ig-username" title={group.name}>
                  {group.name}
                </span>
              </div>
            ))}

          {/* Clean minimal prompt when no other stories exist */}
          {!loading && otherGroups.length === 0 && !myGroup && (
            <button
              type="button"
              className="ig-minimal-prompt"
              onClick={handleCreateClick}
            >
              <span className="ig-minimal-dot" />
              <span>Share a 24h photo or note — be the first today</span>
            </button>
          )}
        </div>

        {canScrollRight && (
          <button
            type="button"
            className="ig-scroll-arrow right"
            onClick={() => scrollTray(1)}
            aria-label="Scroll stories right"
          >
            <FiChevronRight size={16} />
          </button>
        )}
      </div>

      {showCreate && (
        <CreateStoryModal
          onClose={() => setShowCreate(false)}
          onCreated={(createdStory) => {
            if (createdStory?._id) {
              setGroups((prev) => {
                const meIdx = prev.findIndex((g) => g.isMe);
                if (meIdx >= 0) {
                  const next = [...prev];
                  const existing = next[meIdx];
                  const already = existing.stories?.some((s) => s._id === createdStory._id);
                  if (!already) {
                    next[meIdx] = {
                      ...existing,
                      latestAt: createdStory.createdAt || new Date().toISOString(),
                      stories: [...(existing.stories || []), createdStory]
                    };
                  }
                  return next;
                }
                const displayName =
                  `${user?.firstName || profile?.firstName || "You"} ${user?.lastName || profile?.lastName || ""}`.trim();
                return [
                  {
                    userId: String(createdStory.userId || user?._id || "me"),
                    companionId: createdStory.companionId || null,
                    name: displayName,
                    avatar: myAvatar,
                    city: profile?.city || "",
                    verified: Boolean(profile?.verified),
                    isMe: true,
                    hasUnseen: false,
                    latestAt: createdStory.createdAt || new Date().toISOString(),
                    stories: [createdStory]
                  },
                  ...prev
                ];
              });
            }
            loadStories();
          }}
        />
      )}

      {viewerIndex !== null && groups[viewerIndex] && (
        <StoryViewerModal
          groups={groups}
          initialGroupIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
          onRefresh={loadStories}
        />
      )}
    </section>
  );
}
