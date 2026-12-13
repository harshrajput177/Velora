import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { FiBell, FiChevronLeft, FiChevronRight, FiEye, FiHeart, FiMessageCircle, FiUserCheck, FiX } from "react-icons/fi";
import { fetchStoriesApi } from "../../services/apiService";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import { useConnectInbox, loadConnectInbox, acceptConnect, declineConnect } from "../../utils/connections";
import "./NotificationBell.css";

const SEEN_KEY = "velora_notifications_seen_at";
const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#F4EEF6"/><circle cx="40" cy="32" r="14" fill="#DDD1E2"/><rect x="16" y="52" width="48" height="22" rx="11" fill="#DDD1E2"/></svg>'
  );

const readSeenAt = () => {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
};

const writeSeenAt = (ts) => {
  try {
    localStorage.setItem(SEEN_KEY, String(ts));
  } catch {
    /* storage unavailable: unread badge just won't persist */
  }
};

const timeAgo = (date) => {
  const sec = Math.max(1, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (sec < 60) return "now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
};

const storyLabel = (story) => {
  const text = (story.text || "").trim();
  if (text) return `“${text.length > 28 ? `${text.slice(0, 28)}…` : text}”`;
  return "your photo story";
};

/**
 * Turns the signed-in user's own stories into an Instagram-style activity feed:
 * one grouped "viewed" item per story, one item per like and per story message.
 */
const buildActivity = (groups) => {
  const mine = (groups || []).find((g) => g.isMe);
  if (!mine) return [];
  const items = [];

  mine.stories.forEach((story) => {
    const viewers = [...(story.viewers || [])].sort(
      (a, b) => new Date(b.viewedAt) - new Date(a.viewedAt)
    );
    if (viewers.length > 0) {
      const [first, second] = viewers;
      const others = viewers.length - (second ? 2 : 1);
      let who = first.userName;
      if (second && others === 0) who = `${first.userName} and ${second.userName}`;
      else if (second) who = `${first.userName}, ${second.userName} and ${others} other${others > 1 ? "s" : ""}`;
      items.push({
        id: `view-${story._id}`,
        type: "view",
        at: first.viewedAt,
        photos: viewers.slice(0, 2).map((v) => v.userPhoto),
        who,
        text: `viewed ${storyLabel(story)}`,
        thumb: story
      });
    }

    (story.likers || []).forEach((l) => {
      items.push({
        id: `like-${story._id}-${l.user}`,
        type: "like",
        at: l.at,
        photos: [l.userPhoto],
        who: l.userName,
        text: `liked ${storyLabel(story)}`,
        thumb: story
      });
    });

    (story.replies || []).forEach((r) => {
      items.push({
        id: `reply-${r._id}`,
        type: "reply",
        at: r.sentAt,
        photos: [r.userPhoto],
        who: r.userName,
        text: "sent a message on your story",
        quote: r.text,
        thumb: story
      });
    });
  });

  return items.sort((a, b) => new Date(b.at) - new Date(a.at));
};

const TYPE_ICON = {
  view: FiEye,
  like: FiHeart,
  reply: FiMessageCircle,
  accepted: FiUserCheck
};

const profilePath = (p) => (p.companionId ? `/companion/${p.companionId}` : `/u/${p.userId}`);
const INLINE_REQUESTS = 3;

export default function NotificationBell() {
  const navigate = useNavigate();
  const { socket } = useSocket() || {};
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [seenAt, setSeenAt] = useState(readSeenAt);
  const [busyId, setBusyId] = useState(null);
  const inbox = useConnectInbox();

  const load = useCallback(async () => {
    loadConnectInbox();
    try {
      const groups = await fetchStoriesApi();
      setItems(buildActivity(groups));
    } catch {
      /* keep the last list on a network error */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on("story:updated", load);
    socket.on("story:created", load);
    socket.on("story:deleted", load);
    return () => {
      socket.off("story:updated", load);
      socket.off("story:created", load);
      socket.off("story:deleted", load);
    };
  }, [socket, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  // story activity + "X accepted your connect request", newest first
  const allItems = useMemo(() => {
    const accepted = (inbox.accepted || []).map((p) => ({
      id: `acc-${p.userId}`,
      type: "accepted",
      at: p.at,
      photos: [p.photo],
      who: p.name,
      text: "accepted your connect request",
      person: p
    }));
    return [...items, ...accepted].sort((a, b) => new Date(b.at) - new Date(a.at));
  }, [items, inbox.accepted]);

  const requests = inbox.requests || [];
  const unread = useMemo(
    () =>
      allItems.filter((n) => new Date(n.at).getTime() > seenAt).length +
      requests.filter((r) => new Date(r.at).getTime() > seenAt).length,
    [allItems, requests, seenAt]
  );

  const actOnRequest = async (p, fn, msg) => {
    setBusyId(p.userId);
    try {
      await fn(p.userId);
      toast.success(msg);
    } catch (err) {
      toast.error(err?.message || "Something went wrong. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  const go = (path) => {
    closePanel();
    navigate(path);
  };

  const openPanel = () => {
    setOpen(true);
    load();
  };

  const closePanel = () => {
    const now = Date.now();
    writeSeenAt(now);
    setSeenAt(now);
    setOpen(false);
  };

  const fresh = allItems.filter((n) => new Date(n.at).getTime() > seenAt);
  const earlier = allItems.filter((n) => new Date(n.at).getTime() <= seenAt);

  const renderItem = (n) => {
    const Icon = TYPE_ICON[n.type];
    return (
      <li
        key={n.id}
        className={`vn-item vn-${n.type} ${n.person ? "is-link" : ""}`}
        onClick={n.person ? () => go(profilePath(n.person)) : undefined}
      >
        <div className={`vn-avatars ${n.photos.length > 1 ? "is-stacked" : ""}`}>
          {n.photos.map((src, i) => (
            <img key={i} src={src || FALLBACK_AVATAR} alt="" />
          ))}
          <span className="vn-type" aria-hidden="true">
            <Icon size={10} />
          </span>
        </div>
        <div className="vn-body">
          <p>
            <strong>{n.who}</strong> {n.text}
            <time dateTime={new Date(n.at).toISOString()}> {timeAgo(n.at)}</time>
          </p>
          {n.quote && <blockquote>{n.quote}</blockquote>}
        </div>
        {n.thumb && (
          <div
            className="vn-thumb"
            style={
              n.thumb.type === "image" && n.thumb.mediaUrl
                ? { backgroundImage: `url("${n.thumb.mediaUrl}")` }
                : { background: n.thumb.bgGradient }
            }
            aria-hidden="true"
          />
        )}
      </li>
    );
  };

  return (
    <>
      <button
        type="button"
        className="vn-bell"
        onClick={openPanel}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
      >
        <FiBell size={20} />
        {unread > 0 && <span className="vn-badge">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open &&
        createPortal(
          <div className="vn-panel" role="dialog" aria-modal="true" aria-label="Notifications">
            <header className="vn-head">
              <button type="button" className="vn-back" onClick={closePanel} aria-label="Close notifications">
                <FiChevronLeft size={22} />
              </button>
              <h2>Notifications</h2>
            </header>

            <div className="vn-scroll">
              {loading ? (
                <ul className="vn-list" aria-hidden="true">
                  {[1, 2, 3, 4].map((k) => (
                    <li key={k} className="vn-item vn-skel">
                      <span />
                      <span />
                    </li>
                  ))}
                </ul>
              ) : allItems.length === 0 && requests.length === 0 ? (
                <div className="vn-empty">
                  <span className="vn-empty-ic"><FiBell size={26} /></span>
                  <h3>No activity yet</h3>
                  <p>Connect requests and who viewed, liked or messaged your story will show up here.</p>
                  <button
                    type="button"
                    onClick={() => {
                      closePanel();
                      navigate("/");
                    }}
                  >
                    Share a story
                  </button>
                </div>
              ) : (
                <>
                  {requests.length > 0 && (
                    <section className="vn-requests">
                      <button type="button" className="vn-group vn-group-link" onClick={() => go("/connects")}>
                        Connect requests <span className="vn-req-count">{requests.length}</span>
                        <FiChevronRight size={16} />
                      </button>
                      <ul className="vn-list">
                        {requests.slice(0, INLINE_REQUESTS).map((p) => (
                          <li key={p.userId} className="vn-item vn-request">
                            <button type="button" className="vn-req-person" onClick={() => go(profilePath(p))}>
                              <img src={p.photo || FALLBACK_AVATAR} alt="" />
                              <span>
                                <strong>{p.name}</strong> wants to connect
                                <time dateTime={new Date(p.at).toISOString()}> {timeAgo(p.at)}</time>
                              </span>
                            </button>
                            <button
                              type="button"
                              className="vn-req-accept"
                              disabled={busyId === p.userId}
                              onClick={() =>
                                actOnRequest(p, acceptConnect, `You and ${p.name.split(" ")[0]} are now connected`)
                              }
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              className="vn-req-decline"
                              disabled={busyId === p.userId}
                              onClick={() => actOnRequest(p, declineConnect, "Request removed")}
                              aria-label={`Decline ${p.name}'s request`}
                            >
                              <FiX size={15} />
                            </button>
                          </li>
                        ))}
                      </ul>
                      {requests.length > INLINE_REQUESTS && (
                        <button type="button" className="vn-see-all" onClick={() => go("/connects")}>
                          See all {requests.length} requests
                        </button>
                      )}
                    </section>
                  )}
                  {fresh.length > 0 && (
                    <section>
                      <h3 className="vn-group">New</h3>
                      <ul className="vn-list">{fresh.map(renderItem)}</ul>
                    </section>
                  )}
                  {earlier.length > 0 && (
                    <section>
                      <h3 className="vn-group">Earlier</h3>
                      <ul className="vn-list">{earlier.map(renderItem)}</ul>
                    </section>
                  )}
                </>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
