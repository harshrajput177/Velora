import React, { useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { FiUserPlus, FiUserCheck, FiClock, FiX, FiUserMinus } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { toast } from "../../utils/toast";
import {
  useConnection,
  sendConnect,
  cancelOrRemoveConnect,
  acceptConnect,
  declineConnect,
  formatConnects
} from "../../utils/connections";
import "./ConnectButton.css";

/** "45 connects": only the number, never who they are. */
export function ConnectCount({ targetId, className = "", hideWhenUnavailable = true }) {
  const conn = useConnection(targetId);
  if (conn.loading || conn.error) return null;
  if (hideWhenUnavailable && !conn.connectable && !conn.count) return null;
  const n = conn.count || 0;
  return (
    <span className={`cnx-count ${className}`}>
      <strong>{formatConnects(n)}</strong> {n === 1 ? "connect" : "connects"}
    </span>
  );
}

/**
 * Connect / Requested / Accept / Connected, like a follow button.
 * `targetId` can be a member's user id or a companion profile id.
 */
export default function ConnectButton({ targetId, name = "them", size = "md", block = false, className = "" }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const conn = useConnection(targetId);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState(false);
  const first = String(name).split(" ")[0] || "them";

  if (!targetId || conn.loading || conn.error || conn.status === "self" || !conn.connectable) return null;

  const run = async (fn, okMessage) => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    setBusy(true);
    try {
      await fn(targetId);
      if (okMessage) toast.success(okMessage);
      setSheet(false);
    } catch (err) {
      toast.error(err?.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const cls = `cnx-btn cnx-${size} ${block ? "cnx-block" : ""} ${className}`;

  if (conn.status === "incoming") {
    return (
      <span className={`cnx-pair ${block ? "cnx-block" : ""}`}>
        <button
          type="button"
          className={`${cls} cnx-primary`}
          disabled={busy}
          onClick={() => run(acceptConnect, `You and ${first} are now connected`)}
        >
          <FiUserCheck size={size === "sm" ? 14 : 16} /> Accept
        </button>
        <button
          type="button"
          className={`cnx-btn cnx-${size} cnx-icon`}
          disabled={busy}
          onClick={() => run(declineConnect, "Request removed")}
          aria-label={`Decline ${first}'s connect request`}
          title="Decline"
        >
          <FiX size={size === "sm" ? 14 : 16} />
        </button>
      </span>
    );
  }

  if (conn.status === "outgoing") {
    return (
      <button
        type="button"
        className={`${cls} cnx-soft`}
        disabled={busy}
        onClick={() => run(cancelOrRemoveConnect, "Request cancelled")}
        title="Tap to cancel the request"
      >
        <FiClock size={size === "sm" ? 14 : 16} /> Requested
      </button>
    );
  }

  if (conn.status === "connected") {
    return (
      <>
        <button type="button" className={`${cls} cnx-outline`} onClick={() => setSheet(true)} aria-haspopup="dialog">
          <FiUserCheck size={size === "sm" ? 14 : 16} /> Connected
        </button>
        {sheet &&
          createPortal(
            <div className="cnx-backdrop" onClick={() => setSheet(false)} role="presentation">
              <div
                className="cnx-sheet"
                role="dialog"
                aria-modal="true"
                aria-label={`Connection with ${first}`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="cnx-handle" aria-hidden="true" />
                <h3>Remove {first} from your connects?</h3>
                <p>
                  {first} won&apos;t be told. You&apos;ll stop seeing each other&apos;s connects-only stories, and
                  you&apos;d need to send a new request to connect again.
                </p>
                <button
                  type="button"
                  className="cnx-danger"
                  disabled={busy}
                  onClick={() => run(cancelOrRemoveConnect, `Removed ${first} from your connects`)}
                >
                  <FiUserMinus size={16} /> Remove connection
                </button>
                <button type="button" className="cnx-plain" onClick={() => setSheet(false)}>
                  Keep connection
                </button>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <button
      type="button"
      className={`${cls} cnx-primary`}
      disabled={busy}
      onClick={() => run(sendConnect, `Request sent to ${first}`)}
    >
      <FiUserPlus size={size === "sm" ? 14 : 16} /> Connect
    </button>
  );
}
