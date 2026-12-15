import React, { useState, useEffect, useRef, useMemo } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";

import {
  FiSend,
  FiImage,
  FiZap,
  FiShield,
  FiClock,
  FiAlertCircle,
  FiArrowLeft,
  FiSearch,
  FiX,
  FiMessageCircle,
  FiBookmark,
  FiLock,
  FiInfo,
  FiCheck,
  FiMoreVertical
} from "react-icons/fi";
import {
  fetchConversationsApi,
  openConversationApi,
  fetchConversationThreadApi,
  sendMessageApi,
  toggleSaveMessageApi,
  fetchChatAccessApi,
  updateDisappearModeApi,
  consumeImmediateApi,
  viewQuickSnapApi
} from "../../services/apiService";
import SubscriptionModal from "../../components/subscription/SubscriptionModal";
import { toast } from "../../utils/toast";
import { uploadImageToCloudinary } from "../../services/uploadService";
import "./Messages.css";
import { PLACEHOLDER_AVATAR, initialsAvatar } from "../../utils/avatar";

const FALLBACK_PHOTO = PLACEHOLDER_AVATAR;

const sameDay = (a, b) => a.toDateString() === b.toDateString();

const LONG_PRESS_MS = 450;
const isExpired = (m) => m.expiresAt && new Date(m.expiresAt).getTime() <= Date.now();

const formatTime = (iso) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const formatDayLabel = (iso) => {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

const formatListTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (sameDay(d, new Date())) return formatTime(iso);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

const getPartnerFromConvo = (convo, myId) => {
  if (!convo) return { id: "", firstName: "Member", photos: [] };
  const otherParticipant = (convo.participants || []).find(
    (p) => String(p._id || p) !== String(myId)
  );
  if (convo.companion && String(convo.companion.user || "") !== String(myId)) {
    return {
      id: convo.companion.user || convo.companion._id,
      companionId: convo.companion._id,
      firstName: convo.companion.firstName || "Companion",
      area: convo.companion.area || "Delhi NCR",
      photos: convo.companion.photos || []
    };
  }
  if (otherParticipant && typeof otherParticipant === "object") {
    return {
      id: otherParticipant._id,
      firstName: otherParticipant.firstName || otherParticipant.username || "Member",
      area: "Delhi NCR",
      photos: otherParticipant.photos || []
    };
  }
  return {
    id: convo.companion?._id || "",
    firstName: convo.companion?.firstName || "Companion",
    area: convo.companion?.area || "Delhi NCR",
    photos: convo.companion?.photos || []
  };
};

const Messages = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { socket, onlineUsers } = useSocket() || {};

  const [conversations, setConversations] = useState([]);
  const [activeConvo, setActiveConvo] = useState(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isEphemeralMode, setIsEphemeralMode] = useState(false);
  const [viewingMoment, setViewingMoment] = useState(null);
  const [momentCountdown, setMomentCountdown] = useState(10);
  const [query, setQuery] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [disappearMode, setDisappearMode] = useState("24h");
  const [switchingMode, setSwitchingMode] = useState(false);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [access, setAccess] = useState(null); // { canReply, partnerCanReply }
  const [showSubModal, setShowSubModal] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const modeMenuRef = useRef(null);
  const disappearModeRef = useRef("24h");
  disappearModeRef.current = disappearMode;
  const activeConvoIdRef = useRef("");
  activeConvoIdRef.current = String(activeConvo?._id || activeConvo?.id || "");

  const myId = user?.id || user?._id || "";
  const pressTimer = useRef(null);

  // Snapchat-style: save / unsave a message in the chat
  const toggleSave = async (m) => {
    const convoId = activeConvo?._id || activeConvo?.id;
    const msgId = m._id || m.id;
    if (!convoId || !msgId) return;
    try {
      const updated = await toggleSaveMessageApi(convoId, msgId);
      setMessages((prev) =>
        prev.map((x) =>
          String(x._id || x.id) === String(msgId)
            ? { ...x, saved: updated.saved, savedByMe: updated.savedByMe, savedBy: updated.savedBy, expiresAt: updated.expiresAt }
            : x
        )
      );
      toast.success(updated.savedByMe ? "Saved in chat" : "Unsaved. It will disappear 24 hours after it was seen.");
    } catch (err) {
      toast.error(err?.message || "Couldn't update this message.");
    }
  };

  const pressHandlers = (m) => ({
    onTouchStart: () => {
      clearTimeout(pressTimer.current);
      pressTimer.current = setTimeout(() => toggleSave(m), LONG_PRESS_MS);
    },
    onTouchEnd: () => clearTimeout(pressTimer.current),
    onTouchMove: () => clearTimeout(pressTimer.current),
    onContextMenu: (e) => {
      e.preventDefault();
      clearTimeout(pressTimer.current);
      toggleSave(m);
    }
  });

  const fetchConversations = async () => {
    try {
      let list = await fetchConversationsApi();
      const paramId = searchParams.get("convo");
      const partnerId = searchParams.get("partnerId") || searchParams.get("userId");

      if (partnerId) {
        let existing = list.find((c) => {
          const p = getPartnerFromConvo(c, myId);
          return String(p.id) === String(partnerId) || String(p.companionId) === String(partnerId);
        });
        if (!existing) {
          existing = await openConversationApi(partnerId).catch((err) => {
            const msg = err?.response?.data?.message || err?.message || "";
            if (/premium|pro\b/i.test(msg)) setShowSubModal(true);
            else if (msg) toast.error(msg);
            return null;
          });
          if (existing) {
            list = await fetchConversationsApi();
          }
        }
        if (existing) {
          setActiveConvo(existing);
          setMobileChatOpen(true);
        }
      } else if (paramId) {
        const match = list.find((c) => String(c._id || c.id) === String(paramId));
        if (match) {
          setActiveConvo(match);
          setMobileChatOpen(true);
        } else if (list.length > 0) {
          setActiveConvo(list[0]);
        }
      } else if (list.length > 0 && !activeConvo) {
        setActiveConvo(list[0]);
      }
      setConversations(list);
    } catch {
      setConversations([]);
    }
  };

  useEffect(() => {
    if (!user) return;
    fetchConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, user?.id]);

  useEffect(() => {
    const convoId = activeConvo?._id || activeConvo?.id;
    if (!convoId) return;

    fetchConversationThreadApi(convoId)
      .then(({ messages: msgs, disappearMode: mode }) => {
        setMessages((msgs || []).filter((m) => !isExpired(m)));
        setDisappearMode(mode || "24h");
      })
      .catch(() => setMessages([]));

    // reading is free; replying needs Pro
    setAccess(null);
    let cancelled = false;
    fetchChatAccessApi(convoId)
      .then((a) => !cancelled && setAccess(a))
      .catch(() => !cancelled && setAccess(null));

    if (socket) {
      socket.emit("conversation:join", convoId);
    }

    return () => {
      cancelled = true;
      if (socket) {
        socket.emit("conversation:leave", convoId);
      }
      // In immediate mode, purge seen unsaved messages from DB when leaving this chat
      if (disappearModeRef.current === "immediate") {
        consumeImmediateApi(convoId).catch(() => {});
      }
    };
  }, [activeConvo?._id, activeConvo?.id, socket]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleMsg = (msg) => {
      const msgId = msg._id || msg.id;
      const msgConvoId = String(msg.conversation?._id || msg.conversation || msg.conversationId || "");
      const activeId = String(activeConvo?._id || activeConvo?.id || "");

      if (msgConvoId && activeId && msgConvoId === activeId) {
        setMessages((prev) => {
          if (prev.some((m) => String(m._id || m.id) === String(msgId))) return prev;
          return [...prev, msg];
        });
      }

      setConversations((prev) =>
        prev.map((c) =>
          String(c._id || c.id) === msgConvoId
            ? { ...c, lastMessage: { text: msg.text, sender: msg.sender, createdAt: msg.createdAt } }
            : c
        )
      );
    };

    const handleUpdated = (u) => {
      const id = String(u._id || u.id);
      setMessages((prev) =>
        prev
          .map((m) =>
            String(m._id || m.id) === id
              ? {
                  ...m,
                  saved: u.saved,
                  savedBy: u.savedBy,
                  savedByMe: (u.savedBy || []).map(String).includes(String(myId)),
                  expiresAt: u.expiresAt
                }
              : m
          )
          .filter((m) => !isExpired(m))
      );
    };

    const handleDeleted = ({ conversationId, messageIds = [], lastMessage }) => {
      const deletedSet = new Set((messageIds || []).map(String));
      const activeId = String(activeConvo?._id || activeConvo?.id || "");
      if (String(conversationId) === activeId && deletedSet.size > 0) {
        setMessages((prev) => prev.filter((m) => !deletedSet.has(String(m._id || m.id))));
      }
      if (lastMessage) {
        setConversations((prev) =>
          prev.map((c) =>
            String(c._id || c.id) === String(conversationId)
              ? { ...c, lastMessage }
              : c
          )
        );
      }
    };

    const handleSeen = ({ conversationId, seenAt }) => {
      const activeId = String(activeConvo?._id || activeConvo?.id || "");
      if (String(conversationId) !== activeId) return;
      setMessages((prev) =>
        prev.map((m) => (m.isRead ? m : { ...m, isRead: true, seenAt: seenAt || new Date().toISOString() }))
      );
    };

    const handleMode = ({ conversationId, disappearMode: nextMode }) => {
      const activeId = String(activeConvo?._id || activeConvo?.id || "");
      if (String(conversationId) === activeId && nextMode) {
        setDisappearMode(nextMode);
      }
    };

    socket.on("chat:receive", handleMsg);
    socket.on("chat:message", handleMsg);
    socket.on("chat:updated", handleUpdated);
    socket.on("chat:deleted", handleDeleted);
    socket.on("chat:seen", handleSeen);
    socket.on("chat:mode", handleMode);
    return () => {
      socket.off("chat:receive", handleMsg);
      socket.off("chat:message", handleMsg);
      socket.off("chat:updated", handleUpdated);
      socket.off("chat:deleted", handleDeleted);
      socket.off("chat:seen", handleSeen);
      socket.off("chat:mode", handleMode);
    };
  }, [socket, activeConvo?._id, activeConvo?.id, myId]);

  useEffect(() => {
    const sweep = setInterval(() => {
      setMessages((prev) => (prev.some(isExpired) ? prev.filter((m) => !isExpired(m)) : prev));
    }, 60 * 1000);
    return () => clearInterval(sweep);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activeConvo?.id]);

  const closeMoment = () => {
    const currentSnap = viewingMoment;
    setViewingMoment(null);
    setMomentCountdown(10);
    if (currentSnap) {
      const convoId = activeConvoIdRef.current;
      const msgId = currentSnap._id || currentSnap.id;
      const senderId = String(currentSnap.sender?._id || currentSnap.sender || currentSnap.senderId || "");
      if (convoId && msgId && senderId !== String(myId)) {
        setMessages((prev) => prev.filter((m) => String(m._id || m.id) !== String(msgId)));
        viewQuickSnapApi(convoId, msgId, true).catch(() => {});
      }
    }
  };

  useEffect(() => {
    let timer;
    if (viewingMoment && momentCountdown > 0) {
      timer = setInterval(() => setMomentCountdown((prev) => prev - 1), 1000);
    } else if (viewingMoment && momentCountdown === 0) {
      closeMoment();
    }
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewingMoment, momentCountdown]);

  // Close the moment viewer with Escape
  useEffect(() => {
    if (!viewingMoment) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") closeMoment();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewingMoment]);

  useEffect(() => {
    if (!showModeMenu) return undefined;
    const onDown = (e) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target)) {
        setShowModeMenu(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setShowModeMenu(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [showModeMenu]);

  const handleToggleDisappearMode = async (nextMode) => {
    const convoId = activeConvo?._id || activeConvo?.id;
    setShowModeMenu(false);
    if (!convoId || switchingMode || nextMode === disappearMode) return;
    setSwitchingMode(true);
    try {
      await updateDisappearModeApi(convoId, nextMode);
      setDisappearMode(nextMode);
      toast.success(
        nextMode === "permanent"
          ? "Permanent: chats will stay forever"
          : nextMode === "immediate"
          ? "Immediately: seen chats delete right away"
          : "24 Hours: seen chats stay for 24h"
      );
    } catch (err) {
      toast.error(err?.message || "Could not update chat mode.");
    } finally {
      setSwitchingMode(false);
    }
  };

  const handleMobileBack = () => {
    const convoId = activeConvo?._id || activeConvo?.id;
    if (convoId && disappearMode === "immediate") {
      consumeImmediateApi(convoId).catch(() => {});
    }
    setMobileChatOpen(false);
  };

  const dispatchMessage = async (msgData) => {
    const convoId = activeConvo?._id || activeConvo?.id;
    if (!convoId) return;

    if (access && access.canReply === false) {
      setShowSubModal(true);
      return;
    }

    if (socket && socket.connected) {
      socket.emit("chat:send", msgData, (ack) => {
        if (ack?.code === "PREMIUM_REQUIRED") {
          setAccess((a) => ({ ...(a || {}), canReply: false }));
          setShowSubModal(true);
          return;
        }
        if (ack && ack.success === false && ack.message) {
          toast.error(ack.message);
          return;
        }
        if (ack?.success && ack?.message) {
          const saved = ack.message;
          setMessages((prev) =>
            prev.some((m) => String(m._id || m.id) === String(saved._id || saved.id))
              ? prev
              : [...prev, saved]
          );
        }
      });
    } else {
      let saved = null;
      try {
        saved = await sendMessageApi(convoId, msgData);
      } catch (err) {
        const msg = err?.response?.data?.message || err?.message || "";
        if (/premium/i.test(msg)) {
          setAccess((a) => ({ ...(a || {}), canReply: false }));
          setShowSubModal(true);
        } else {
          toast.error(msg || "Message not sent. Try again.");
        }
        return;
      }
      if (saved) {
        setMessages((prev) => [...prev, saved]);
        setConversations((prev) =>
          prev.map((c) =>
            String(c._id || c.id) === String(convoId)
              ? { ...c, lastMessage: { text: saved.text, sender: saved.sender, createdAt: saved.createdAt } }
              : c
          )
        );
      }
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText.trim() || !activeConvo) return;
    const partner = getPartnerFromConvo(activeConvo, myId);
    const textToSend = inputText;
    setInputText("");
    const ephemeral = isEphemeralMode;
    setIsEphemeralMode(false);
    await dispatchMessage({
      conversationId: activeConvo._id || activeConvo.id,
      senderId: myId,
      recipientId: partner.id,
      text: textToSend,
      mediaType: ephemeral ? "moment" : "text",
      isEphemeral: ephemeral,
      ephemeralDuration: ephemeral ? 10 : 0
    });
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !activeConvo) return;
    const partner = getPartnerFromConvo(activeConvo, myId);
    const isMoment = isEphemeralMode;
    setUploadingMedia(true);
    try {
      const uploaded = await uploadImageToCloudinary(file, isMoment ? "moments" : "messages");
      await dispatchMessage({
        conversationId: activeConvo._id || activeConvo.id,
        senderId: myId,
        recipientId: partner.id,
        text: isMoment ? "⚡ Sent a Quick Snap (Moments)" : "📷 Shared a photo",
        mediaUrl: uploaded.url,
        mediaType: isMoment ? "moment" : "image",
        isEphemeral: isMoment,
        ephemeralDuration: isMoment ? 10 : 0
      });
      if (isMoment) setIsEphemeralMode(false);
    } catch (err) {
      alert(err.message || "Failed to upload photo.");
    } finally {
      setUploadingMedia(false);
      e.target.value = "";
    }
  };

  const selectConversation = (convo) => {
    setActiveConvo(convo);
    setMobileChatOpen(true);
  };

  const filteredConvos = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((c) => {
      const p = getPartnerFromConvo(c, myId);
      return (p.firstName || "").toLowerCase().includes(q);
    });
  }, [conversations, query, myId]);

  const activePartner = activeConvo ? getPartnerFromConvo(activeConvo, myId) : null;
  const activeOnline = activePartner ? onlineUsers?.has(String(activePartner.id)) : false;

  return (
    <div className="ms-page">
      <div className="ms-card">
        {/* ---------- Conversation list ---------- */}
        <aside className={`ms-sidebar ${mobileChatOpen ? "is-hidden-mobile" : ""}`}>
          <div className="ms-sidebar-head">
            {/* Mobile navigation shortcuts to easily return to Home or Discover */}
            <div className="ms-sidebar-mobile-bar d-flex d-md-none align-items-center justify-content-between mb-2">
              <Link to="/" className="ms-back-home-link">
                <FiArrowLeft size={15} /> Back to Home
              </Link>
              <Link to="/discover" className="ms-back-discover-link">
                Discover →
              </Link>
            </div>
            <h1 className="ms-sidebar-title">Messages</h1>
            <p className="ms-sidebar-sub">Private chats with companions and your connects</p>
            <div className="ms-search">
              <FiSearch size={16} />
              <input
                type="search"
                placeholder="Search conversations"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search conversations"
              />
            </div>
          </div>

          <ul className="ms-convo-list">
            {filteredConvos.length === 0 && (
              <li className="ms-list-empty">
                {conversations.length === 0
                  ? "No conversations yet. Message a companion or one of your connects to start."
                  : "No conversations match your search."}
              </li>
            )}
            {filteredConvos.map((c) => {
              const cid = c._id || c.id;
              const partner = getPartnerFromConvo(c, myId);
              const isOnline = onlineUsers?.has(String(partner.id));
              return (
                <li key={cid}>
                  <button
                    type="button"
                    onClick={() => selectConversation(c)}
                    className={`ms-convo ${String(activeConvo?._id || activeConvo?.id) === String(cid) ? "is-active" : ""}`}
                  >
                    <span className="ms-avatar-wrap">
                      <img
                        src={partner.photos?.[0] || initialsAvatar(partner.firstName)}
                        alt=""
                        className="ms-avatar"
                      />
                      {isOnline && <span className="ms-online-dot" aria-label="Online" />}
                    </span>
                    <span className="ms-convo-text">
                      <span className="ms-convo-row">
                        <span className="ms-convo-name">{partner.firstName}</span>
                        <span className="ms-convo-time">
                          {isOnline ? "Online" : formatListTime(c.lastMessage?.createdAt)}
                        </span>
                      </span>
                      <span className="ms-convo-preview">
                        {c.lastMessage?.text || "Say hello to start the conversation"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* ---------- Chat pane ---------- */}
        <section className={`ms-chat ${!mobileChatOpen ? "is-hidden-mobile" : ""}`}>
          {activeConvo ? (
            <>
              <header className="ms-chat-head">
                <button
                  type="button"
                  className="ms-back"
                  onClick={handleMobileBack}
                  aria-label="Back to messages"
                >
                  <FiArrowLeft size={20} />
                </button>
                <span className="ms-avatar-wrap">
                  <img
                    src={activePartner?.photos?.[0] || initialsAvatar(activePartner?.firstName)}
                    alt=""
                    className="ms-avatar ms-avatar-sm"
                  />
                  {activeOnline && <span className="ms-online-dot" aria-label="Online" />}
                </span>
                <div className="ms-chat-user">
                  <h2 className="ms-chat-name">{activePartner?.firstName || "Chat"}</h2>
                  <span className="ms-chat-sub">
                    {activeOnline ? "Online now" : activePartner?.area || "Delhi NCR"}
                  </span>
                </div>
                <span className="ms-safe-pill" title="Your chats are protected by SafeTrack">
                  <FiShield size={13} /> SafeTrack
                </span>
                <div className="ms-more-wrap" ref={modeMenuRef}>
                  <button
                    type="button"
                    className={`ms-more-btn ${showModeMenu ? "is-open" : ""}`}
                    onClick={() => setShowModeMenu((v) => !v)}
                    aria-label="Chat settings"
                    aria-expanded={showModeMenu}
                    aria-haspopup="menu"
                    title="Delete Chats settings"
                  >
                    <FiMoreVertical size={19} />
                  </button>

                  {showModeMenu && (
                    <div className="ms-more-menu" role="menu" aria-label="Delete Chats">
                      <div className="ms-more-header">
                        <span>Delete Chats</span>
                        <small>Choose when seen messages disappear</small>
                      </div>
                      {[
                        {
                          id: "permanent",
                          label: "Permanent",
                          desc: "Keep messages in chat forever",
                          icon: <FiBookmark size={15} />
                        },
                        {
                          id: "24h",
                          label: "24 Hours",
                          desc: "Delete 24 hours after viewing",
                          icon: <FiClock size={15} />
                        },
                        {
                          id: "immediate",
                          label: "Immediately",
                          desc: "Delete right after viewing",
                          icon: <FiZap size={15} />
                        }
                      ].map((opt) => {
                        const active = disappearMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitemradio"
                            aria-checked={active}
                            disabled={switchingMode}
                            className={`ms-more-item ${active ? "is-active" : ""}`}
                            onClick={() => handleToggleDisappearMode(opt.id)}
                          >
                            <span className={`ms-more-ic is-${opt.id}`}>{opt.icon}</span>
                            <span className="ms-more-txt">
                              <strong>{opt.label}</strong>
                              <small>{opt.desc}</small>
                            </span>
                            {active && <FiCheck size={16} className="ms-more-check" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </header>

              <div className="ms-thread">
                <div className={`ms-ephemeral-note is-${disappearMode}`} role="note">
                  {disappearMode === "permanent" ? (
                    <FiBookmark size={13} />
                  ) : disappearMode === "immediate" ? (
                    <FiZap size={13} />
                  ) : (
                    <FiClock size={13} />
                  )}
                  <span>
                    {disappearMode === "permanent"
                      ? "Permanent chat: messages stay saved here unless deleted."
                      : disappearMode === "immediate"
                      ? "Immediately mode: seen chats delete from chat & DB as soon as you leave. Hold a message to save it."
                      : "24 Hours mode: chats disappear 24 hours after they're seen. Hold a message to save it."}
                  </span>
                </div>

                {messages.length === 0 && (
                  <div className="ms-thread-empty">
                    <FiMessageCircle size={26} />
                    <p>No messages yet. Say hi to {activePartner?.firstName || "your companion"}!</p>
                  </div>
                )}

                {messages.map((m, idx) => {
                  const senderId = String(m.sender?._id || m.sender || m.senderId || "");
                  const isMe = senderId === String(myId);
                  const isMoment = m.isEphemeral || m.mediaType === "moment";
                  const prev = messages[idx - 1];
                  const prevSender = prev ? String(prev.sender?._id || prev.sender || prev.senderId || "") : "";
                  const showDay = !prev || !sameDay(new Date(prev.createdAt), new Date(m.createdAt));
                  const grouped = prev && !showDay && prevSender === senderId;

                  return (
                    <React.Fragment key={m._id || m.id}>
                      {showDay && (
                        <div className="ms-day">
                          <span>{formatDayLabel(m.createdAt)}</span>
                        </div>
                      )}
                      <div
                        className={`ms-row ${isMe ? "is-sent" : "is-received"} ${
                          grouped ? "is-grouped" : ""
                        }`}
                      >
                        {!isMoment && (
                          <button
                            type="button"
                            className={`ms-save-btn ${m.savedByMe ? "is-on" : ""}`}
                            onClick={() => toggleSave(m)}
                            aria-label={m.savedByMe ? "Unsave message" : "Save message in chat"}
                            title={m.savedByMe ? "Unsave" : "Save in chat"}
                          >
                            <FiBookmark size={14} />
                          </button>
                        )}
                        <div
                          className={`ms-bubble ${isMe ? "is-sent" : "is-received"} ${
                            isMoment ? "is-moment-bubble" : ""
                          } ${!isMoment && m.mediaUrl ? "is-media-bubble" : ""} ${
                            m.saved ? "is-saved" : ""
                          }`}
                          {...(isMoment ? {} : pressHandlers(m))}
                        >
                          {isMoment ? (
                            <button
                              type="button"
                              className="ms-moment"
                              onClick={() => {
                                setViewingMoment(m);
                                setMomentCountdown(10);
                                const convoId = activeConvo?._id || activeConvo?.id;
                                const msgId = m._id || m.id;
                                if (convoId && msgId && !isMe) {
                                  viewQuickSnapApi(convoId, msgId, false).catch(() => {});
                                }
                              }}
                            >
                              <span className="ms-view-once-badge" aria-hidden="true">
                                1
                              </span>
                              <span className="ms-moment-copy">
                                <strong>{m.mediaUrl ? "Photo" : "Quick Snap"}</strong>
                                <small>{isMe ? "View once" : "Tap to open"}</small>
                              </span>
                            </button>
                          ) : m.mediaUrl ? (
                            <>
                              <img src={m.mediaUrl} alt="Shared media" className="ms-media" />
                              {m.text && m.text !== "📷 Shared a photo" && (
                                <p className="ms-text ms-media-caption">{m.text}</p>
                              )}
                            </>
                          ) : (
                            <p className="ms-text">{m.text}</p>
                          )}
                          <span className="ms-time">
                            {m.saved && (
                              <span className="ms-saved-tag">
                                <FiBookmark size={10} /> Saved
                              </span>
                            )}
                            {formatTime(m.createdAt)}
                            {isMe && (
                              <span className={`ms-ticks ${m.isRead ? "is-seen" : ""}`} title={m.isRead ? "Seen" : "Sent"}>
                                <FiCheck size={11} />
                                {m.isRead && <FiCheck size={11} className="ms-tick-2" />}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {isEphemeralMode && (
                <div className="ms-moment-banner">
                  <FiZap size={14} /> Moment is on. Your next message will disappear after 10 seconds.
                  <button type="button" onClick={() => setIsEphemeralMode(false)}>
                    Turn off
                  </button>
                </div>
              )}

              {access?.canReply && access.partnerCanReply === false && (
                <div className="ms-partner-note" role="note">
                  <FiInfo size={13} />
                  <span>
                    {activePartner?.firstName || "They"} can read your messages but can&apos;t reply until they
                    get Pro.
                  </span>
                </div>
              )}

              {access && access.canReply === false ? (
                <div className="ms-locked">
                  <span className="ms-locked-ic">
                    <FiLock size={16} />
                  </span>
                  <span className="ms-locked-txt">
                    <strong>Get Pro to reply</strong>
                    <small>You can read {activePartner?.firstName || "their"}&apos;s messages for free.</small>
                  </span>
                  <button type="button" className="ms-locked-btn" onClick={() => setShowSubModal(true)}>
                    Get Pro
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSendMessage} className="ms-composer">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    style={{ display: "none" }}
                  />
                  <button
                    type="button"
                    onClick={() => setIsEphemeralMode(!isEphemeralMode)}
                    className={`ms-icon-btn ${isEphemeralMode ? "is-on" : ""}`}
                    aria-pressed={isEphemeralMode}
                    aria-label="Toggle disappearing message"
                    title="Disappearing message (Moment)"
                  >
                    <FiZap size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingMedia}
                    className="ms-icon-btn"
                    aria-label="Send photo"
                    title={uploadingMedia ? "Uploading photo..." : "Send photo"}
                  >
                    <FiImage size={18} />
                  </button>
                  <input
                    type="text"
                    placeholder={isEphemeralMode ? "Type a disappearing message…" : "Type a message…"}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    className="ms-input"
                    aria-label="Message"
                  />
                  <button
                    type="submit"
                    className="ms-send"
                    disabled={!inputText.trim()}
                    aria-label="Send message"
                    title="Send"
                  >
                    <FiSend size={18} />
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="ms-empty">
              <span className="ms-empty-icon">
                <FiMessageCircle size={30} />
              </span>
              <h2>Select a conversation</h2>
              <p>Choose a chat from the list to start messaging.</p>
            </div>
          )}
        </section>
      </div>

      <SubscriptionModal
        show={showSubModal}
        onHide={() => setShowSubModal(false)}
        onSubscribed={() => {
          setShowSubModal(false);
          const convoId = activeConvo?._id || activeConvo?.id;
          if (convoId) fetchChatAccessApi(convoId).then(setAccess).catch(() => {});
        }}
      />

      {/* ---------- Moment viewer ---------- */}
      {viewingMoment && (
        <div className="ms-viewer" role="dialog" aria-modal="true" aria-label="Quick Snap">
          <div className="ms-viewer-inner">
            <div className="ms-viewer-top">
              <span className="ms-viewer-count">
                <FiClock size={14} /> Disappears in {momentCountdown}s
              </span>
              <button type="button" onClick={closeMoment} className="ms-viewer-close" aria-label="Close">
                <FiX size={20} />
              </button>
            </div>
            <div className="ms-viewer-progress">
              <span style={{ width: `${(momentCountdown / 10) * 100}%` }} />
            </div>
            {viewingMoment.mediaUrl ? (
              <img
                src={viewingMoment.mediaUrl}
                alt="Quick Snap"
                className="ms-viewer-img"
              />
            ) : (
              <div className="ms-viewer-text-card">
                <FiZap size={24} />
                <p>{viewingMoment.text}</p>
              </div>
            )}
            <p className="ms-viewer-note">
              <FiAlertCircle size={14} /> Screen capture events are reported for user safety.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default Messages;