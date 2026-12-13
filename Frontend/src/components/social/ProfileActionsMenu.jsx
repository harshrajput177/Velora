import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { FiMoreHorizontal, FiThumbsUp, FiEyeOff, FiSlash, FiUser, FiCheck } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { toast } from "../../utils/toast";
import {
  useSocialPrefs,
  loadSocialPrefs,
  setInterest,
  blockProfile,
  unblockProfile
} from "../../utils/socialPrefs";
import "./ProfileActionsMenu.css";

/**
 * ⋯ menu for a profile or post: Interested / Not interested, Block / Unblock.
 * `targetId` is the owner's user id (or the companion profile id when there is no account).
 */
export default function ProfileActionsMenu({
  targetId,
  name = "this profile",
  companionId,
  onChanged,
  tone = "light",
  className = "",
  showViewProfile = Boolean(companionId)
}) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const prefs = useSocialPrefs();
  const [open, setOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [busy, setBusy] = useState(false);

  const id = String(targetId || "");
  const isBlocked = prefs.blocked.has(id);
  const isInterested = prefs.interested.has(id);
  const isNotInterested = prefs.notInterested.has(id);
  const first = String(name).split(" ")[0];

  useEffect(() => {
    if (!open) return undefined;
    if (isAuthenticated) loadSocialPrefs();
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, isAuthenticated]);

  if (!id) return null;

  const close = () => {
    setOpen(false);
    setConfirmBlock(false);
  };

  const run = async (fn, okMessage, action) => {
    if (!isAuthenticated) {
      close();
      navigate("/login");
      return;
    }
    setBusy(true);
    try {
      await fn();
      toast.success(okMessage);
      onChanged?.(action, id);
      close();
    } catch (err) {
      toast.error(err?.message || "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={`pam-trigger pam-${tone} ${className}`}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`More options for ${name}`}
        aria-haspopup="dialog"
      >
        <FiMoreHorizontal size={20} />
      </button>

      {open &&
        createPortal(
          <div className="pam-backdrop" onClick={close} role="presentation">
            <div
              className="pam-sheet"
              role="dialog"
              aria-modal="true"
              aria-label={`Options for ${name}`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="pam-handle" aria-hidden="true" />

              {confirmBlock ? (
                <div className="pam-confirm">
                  <h3>Block {first}?</h3>
                  <p>
                    They won&apos;t be able to find you, see your stories or message you, and you won&apos;t see
                    them either. They aren&apos;t told that you blocked them.
                  </p>
                  <button
                    type="button"
                    className="pam-danger-btn"
                    disabled={busy}
                    onClick={() => run(() => blockProfile(id), `${first} is blocked`, "blocked")}
                  >
                    Block
                  </button>
                  <button type="button" className="pam-plain-btn" onClick={() => setConfirmBlock(false)}>
                    Cancel
                  </button>
                </div>
              ) : (
                <ul className="pam-list">
                  {!isBlocked && (
                    <>
                      <li>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => setInterest(id, isInterested ? "none" : "interested"),
                              isInterested ? "Preference cleared" : `You'll see more from ${first}`,
                              isInterested ? "none" : "interested"
                            )
                          }
                        >
                          <FiThumbsUp size={18} />
                          <span>
                            <strong>Interested</strong>
                            <small>Show more posts from {first}</small>
                          </span>
                          {isInterested && <FiCheck size={18} className="pam-on" />}
                        </button>
                      </li>
                      <li>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () => setInterest(id, isNotInterested ? "none" : "not_interested"),
                              isNotInterested ? "Preference cleared" : `You won't see ${first}'s posts in Explore`,
                              isNotInterested ? "none" : "not_interested"
                            )
                          }
                        >
                          <FiEyeOff size={18} />
                          <span>
                            <strong>Not interested</strong>
                            <small>Hide {first}&apos;s posts from Explore</small>
                          </span>
                          {isNotInterested && <FiCheck size={18} className="pam-on" />}
                        </button>
                      </li>
                    </>
                  )}
                  {showViewProfile && !isBlocked && (
                    <li>
                      <button
                        type="button"
                        onClick={() => {
                          close();
                          navigate(companionId ? `/companion/${companionId}` : `/u/${id}`);
                        }}
                      >
                        <FiUser size={18} />
                        <span>
                          <strong>View profile</strong>
                        </span>
                      </button>
                    </li>
                  )}
                  <li>
                    {isBlocked ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => run(() => unblockProfile(id), `${first} is unblocked`, "unblocked")}
                      >
                        <FiSlash size={18} />
                        <span>
                          <strong>Unblock</strong>
                          <small>{first} will be able to find you again</small>
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="pam-danger"
                        onClick={() => (isAuthenticated ? setConfirmBlock(true) : run(async () => {}, "", ""))}
                      >
                        <FiSlash size={18} />
                        <span>
                          <strong>Block</strong>
                        </span>
                      </button>
                    )}
                  </li>
                  <li>
                    <button type="button" className="pam-cancel" onClick={close}>
                      Cancel
                    </button>
                  </li>
                </ul>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
