import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiSearch, FiX, FiHeart, FiMessageCircle, FiUserX } from "react-icons/fi";
import {
  searchPeopleApi,
  fetchExploreApi,
  fetchCompanionById,
  fetchPhotoInteractionsApi
} from "../../services/apiService";
import Media from "../../components/media/Media";
import PostDetailModal from "../../components/social/PostDetailModal";
import ProfileActionsMenu from "../../components/social/ProfileActionsMenu";
import { toast } from "../../utils/toast";
import "./Explore.css";

const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#F4EEF6"/><circle cx="40" cy="32" r="14" fill="#DDD1E2"/><rect x="16" y="52" width="48" height="22" rx="11" fill="#DDD1E2"/></svg>'
  );

export default function Explore() {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const sentinelRef = useRef(null);

  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [people, setPeople] = useState([]);
  const [searching, setSearching] = useState(false);

  const [posts, setPosts] = useState([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(false);

  const [open, setOpen] = useState(null); // { companion, photos, idx, interactions, ownerId }

  /* ---------- people search (debounced) ---------- */
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setPeople([]);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    const t = setTimeout(() => {
      searchPeopleApi(q)
        .then(setPeople)
        .catch(() => setPeople([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  /* ---------- explore grid, loads more as you scroll ---------- */
  const loadPage = useCallback(
    async (p) => {
      if (loadingPosts) return;
      setLoadingPosts(true);
      try {
        const { posts: next, hasMore: more } = await fetchExploreApi(p);
        setPosts((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return p === 1 ? next : [...prev, ...next.filter((x) => !seen.has(x.id))];
        });
        setHasMore(more);
        setPage(p);
      } catch {
        setHasMore(false);
      } finally {
        setLoadingPosts(false);
      }
    },
    [loadingPosts]
  );

  useEffect(() => {
    loadPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !loadingPosts) loadPage(page + 1);
      },
      { rootMargin: "600px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadingPosts, page, loadPage]);

  /* ---------- open a post (and swipe through that person's other posts) ---------- */
  const openPost = async (post) => {
    try {
      const [companion, list] = await Promise.all([
        fetchCompanionById(post.companionId),
        fetchPhotoInteractionsApi(post.companionId).catch(() => [])
      ]);
      if (!companion) throw new Error("This post isn't available any more.");
      const interactions = {};
      (list || []).forEach((i) => {
        if (i?.photoUrl) interactions[i.photoUrl] = i;
      });
      const photos = companion.photos || [];
      const idx = Math.max(0, photos.indexOf(post.url));
      setOpen({ companion, photos, idx, interactions, ownerId: post.ownerId });
    } catch (err) {
      toast.error(err?.message || "Couldn't open this post.");
    }
  };

  const onProfileAction = (action, ownerId) => {
    if (action === "blocked" || action === "not_interested") {
      setPosts((prev) => prev.filter((p) => p.ownerId !== ownerId));
      setPeople((prev) => prev.filter((p) => p.id !== ownerId));
      setOpen(null);
    }
    if (action === "interested") loadPage(1);
  };

  const searchMode = focused || query.trim().length > 0;

  // every 10 tiles, one tall tile (Instagram Explore rhythm)
  const tiles = useMemo(() => posts.map((p, i) => ({ ...p, tall: i % 10 === 2 })), [posts]);

  return (
    <div className="ex-root">
      <div className="ex-search-bar">
        <label className={`ex-search ${searchMode ? "is-active" : ""}`}>
          <FiSearch size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            inputMode="search"
            placeholder="Search by name or @username"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            aria-label="Search people"
            autoComplete="off"
            enterKeyHint="search"
          />
          {query && (
            <button type="button" className="ex-clear" onClick={() => setQuery("")} aria-label="Clear search">
              <FiX size={15} />
            </button>
          )}
        </label>
        {searchMode && (
          <button
            type="button"
            className="ex-cancel"
            onClick={() => {
              setQuery("");
              setFocused(false);
              inputRef.current?.blur();
            }}
          >
            Cancel
          </button>
        )}
      </div>

      {searchMode ? (
        <section className="ex-people" aria-live="polite">
          {!query.trim() ? (
            <p className="ex-hint">Find people by their name or @username.</p>
          ) : searching && people.length === 0 ? (
            <ul className="ex-people-list" aria-hidden="true">
              {[1, 2, 3].map((k) => (
                <li key={k} className="ex-person ex-skel">
                  <span />
                  <span />
                </li>
              ))}
            </ul>
          ) : people.length === 0 ? (
            <div className="ex-empty">
              <FiUserX size={26} />
              <p>No one matches “{query.trim()}”.</p>
              <span>Check the spelling, or try their first name.</span>
            </div>
          ) : (
            <ul className="ex-people-list">
              {people.map((p) => (
                <li key={p.id} className="ex-person">
                  <button
                    type="button"
                    className="ex-person-main"
                    onClick={() => navigate(p.companionId ? `/companion/${p.companionId}` : `/u/${p.userId || p.id}`)}
                  >
                    <img src={p.photo || FALLBACK_AVATAR} alt="" />
                    <span className="ex-person-txt">
                      <strong>{p.username ? p.username : p.name}</strong>
                      <small>
                        {p.username ? p.name : "Companion"}
                        {p.city ? ` · ${p.city}` : ""}
                      </small>
                    </span>
                  </button>
                  <ProfileActionsMenu
                    targetId={p.id}
                    name={p.name}
                    companionId={p.companionId}
                    showViewProfile
                    onChanged={onProfileAction}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <section className="ex-grid-wrap" aria-label="Explore posts">
          <div className="ex-grid">
            {tiles.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`ex-tile ${p.tall ? "is-tall" : ""}`}
                onClick={() => openPost(p)}
                aria-label={`${p.name}'s ${p.isVideo ? "video" : "photo"}`}
              >
                <Media src={p.url} alt="" loading="lazy" mode={p.tall && p.isVideo ? "play" : "thumb"} />
                <span className="ex-tile-stats" aria-hidden="true">
                  <span><FiHeart size={14} /> {p.likesCount}</span>
                  <span><FiMessageCircle size={14} /> {p.commentsCount}</span>
                </span>
              </button>
            ))}
            {loadingPosts &&
              [1, 2, 3, 4, 5, 6].map((k) => <span key={`s${k}`} className="ex-tile ex-tile-skel" aria-hidden="true" />)}
          </div>
          {!loadingPosts && posts.length === 0 && (
            <div className="ex-empty">
              <p>Nothing to explore yet.</p>
              <span>Posts from companions will show up here.</span>
            </div>
          )}
          <div ref={sentinelRef} className="ex-sentinel" />
        </section>
      )}

      {open && (
        <PostDetailModal
          show
          onClose={() => setOpen(null)}
          companion={open.companion}
          photos={open.photos}
          initialIdx={open.idx}
          interactions={open.interactions}
          onInteractionUpdate={(u) =>
            u?.photoUrl &&
            setOpen((prev) => (prev ? { ...prev, interactions: { ...prev.interactions, [u.photoUrl]: u } } : prev))
          }
          onShowToast={(msg, type) => (type === "error" ? toast.error(msg) : toast.success(msg))}
          headerExtra={
            <ProfileActionsMenu
              targetId={open.ownerId}
              name={open.companion.firstName || "this profile"}
              companionId={open.companion._id || open.companion.id}
              onChanged={onProfileAction}
            />
          }
        />
      )}
    </div>
  );
}
