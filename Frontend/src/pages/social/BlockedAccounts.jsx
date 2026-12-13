import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiArrowLeft, FiSlash } from "react-icons/fi";
import { fetchBlockedApi } from "../../services/apiService";
import { unblockProfile } from "../../utils/socialPrefs";
import { toast } from "../../utils/toast";
import "./BlockedAccounts.css";

const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#F4EEF6"/><circle cx="40" cy="32" r="14" fill="#DDD1E2"/><rect x="16" y="52" width="48" height="22" rx="11" fill="#DDD1E2"/></svg>'
  );

export default function BlockedAccounts() {
  const navigate = useNavigate();
  const [people, setPeople] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    fetchBlockedApi()
      .then(setPeople)
      .catch(() => setPeople([]));
  }, []);

  const onUnblock = async (p) => {
    setBusyId(p.id);
    try {
      await unblockProfile(p.id);
      setPeople((prev) => prev.filter((x) => x.id !== p.id));
      toast.success(`${p.name.split(" ")[0]} is unblocked`);
    } catch (err) {
      toast.error(err?.message || "Couldn't unblock. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="ba-root">
      <header className="ba-head">
        <button type="button" onClick={() => navigate(-1)} aria-label="Back">
          <FiArrowLeft size={20} />
        </button>
        <h1>Blocked accounts</h1>
      </header>

      <p className="ba-note">
        People you block can&apos;t find you, see your stories or message you. They aren&apos;t told.
      </p>

      {people === null ? (
        <p className="ba-note">Loading…</p>
      ) : people.length === 0 ? (
        <div className="ba-empty">
          <FiSlash size={26} />
          <p>You haven&apos;t blocked anyone.</p>
        </div>
      ) : (
        <ul className="ba-list">
          {people.map((p) => (
            <li key={p.id}>
              <img src={p.photo || FALLBACK_AVATAR} alt="" />
              <span>
                <strong>{p.username || p.name}</strong>
                {p.username && <small>{p.name}</small>}
              </span>
              <button type="button" disabled={busyId === p.id} onClick={() => onUnblock(p)}>
                Unblock
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
