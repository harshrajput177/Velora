import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiArrowLeft, FiUserPlus, FiX } from "react-icons/fi";
import { toast } from "../../utils/toast";
import {
  useConnectInbox,
  loadConnectInbox,
  acceptConnect,
  declineConnect,
  formatConnects
} from "../../utils/connections";
import "./ConnectRequests.css";

const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#F4EEF6"/><circle cx="40" cy="32" r="14" fill="#DDD1E2"/><rect x="16" y="52" width="48" height="22" rx="11" fill="#DDD1E2"/></svg>'
  );

export const profilePath = (p) => (p.companionId ? `/companion/${p.companionId}` : `/u/${p.userId}`);

const timeAgo = (date) => {
  const sec = Math.max(1, Math.floor((Date.now() - new Date(date).getTime()) / 1000));
  if (sec < 60) return "now";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
};

export default function ConnectRequests() {
  const navigate = useNavigate();
  const inbox = useConnectInbox();
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    loadConnectInbox();
  }, []);

  const act = async (p, fn, msg) => {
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

  const first = (p) => String(p.name || "them").split(" ")[0];

  return (
    <div className="cr-root">
      <header className="cr-head">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back">
          <FiArrowLeft size={20} />
        </button>
        <h1>Connects</h1>
      </header>

      <div className="cr-total">
        <strong>{formatConnects(inbox.count)}</strong>
        <span>
          {inbox.count === 1 ? "connect" : "connects"}
          <small>Only this number shows on your profile. Nobody can see who your connects are.</small>
        </span>
      </div>

      <h2 className="cr-h2">
        Requests {inbox.requests.length > 0 && <span className="cr-badge">{inbox.requests.length}</span>}
      </h2>

      {!inbox.loaded ? (
        <p className="cr-note">Loading…</p>
      ) : inbox.requests.length === 0 ? (
        <div className="cr-empty">
          <FiUserPlus size={24} />
          <p>No requests right now</p>
          <small>When someone asks to connect, you can accept or decline here.</small>
        </div>
      ) : (
        <ul className="cr-list">
          {inbox.requests.map((p) => (
            <li key={p.userId}>
              <Link to={profilePath(p)} className="cr-person">
                <img src={p.photo || FALLBACK_AVATAR} alt="" />
                <span>
                  <strong>{p.name}</strong>
                  <small>
                    {p.username ? `@${p.username} · ` : ""}
                    {timeAgo(p.at)}
                  </small>
                </span>
              </Link>
              <button
                type="button"
                className="cr-accept"
                disabled={busyId === p.userId}
                onClick={() => act(p, acceptConnect, `You and ${first(p)} are now connected`)}
              >
                Accept
              </button>
              <button
                type="button"
                className="cr-decline"
                disabled={busyId === p.userId}
                onClick={() => act(p, declineConnect, "Request removed")}
                aria-label={`Decline ${first(p)}'s request`}
                title="Decline"
              >
                <FiX size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {inbox.accepted.length > 0 && (
        <>
          <h2 className="cr-h2">Accepted your request</h2>
          <ul className="cr-list">
            {inbox.accepted.map((p) => (
              <li key={p.userId}>
                <Link to={profilePath(p)} className="cr-person">
                  <img src={p.photo || FALLBACK_AVATAR} alt="" />
                  <span>
                    <strong>{p.name}</strong>
                    <small>You&apos;re connected · {timeAgo(p.at)}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
