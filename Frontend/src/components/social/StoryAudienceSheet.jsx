import React, { useEffect, useState } from "react";
import { FiCheck, FiGlobe, FiSearch, FiStar, FiUsers, FiX } from "react-icons/fi";
import { searchPeopleApi } from "../../services/apiService";
import { useConnectInbox, loadConnectInbox } from "../../utils/connections";
import "./StoryAudienceSheet.css";

const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#F4EEF6"/><circle cx="40" cy="32" r="14" fill="#DDD1E2"/><rect x="16" y="52" width="48" height="22" rx="11" fill="#DDD1E2"/></svg>'
  );

/**
 * Who can see this story: everyone, only your connects, or only selected people (like Close Friends).
 * `selected` is a list of { userId, name, username, photo }.
 */
export default function StoryAudienceSheet({ audience, selected, onDone, onClose }) {
  const [mode, setMode] = useState(audience);
  const [picked, setPicked] = useState(selected);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const inbox = useConnectInbox();

  useEffect(() => {
    loadConnectInbox();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return undefined;
    }
    setSearching(true);
    const t = setTimeout(() => {
      searchPeopleApi(q)
        // only people with an account can open a story
        .then((list) => setResults(list.filter((p) => p.userId)))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const isPicked = (p) => picked.some((x) => x.userId === p.userId);
  const toggle = (p) =>
    setPicked((prev) =>
      isPicked(p)
        ? prev.filter((x) => x.userId !== p.userId)
        : [...prev, { userId: p.userId, name: p.name, username: p.username, photo: p.photo }]
    );

  const canSave = mode !== "selected" || picked.length > 0;
  const connectsNote = !inbox.loaded
    ? "Only people you're connected with"
    : inbox.count === 0
    ? "You have no connects yet, so nobody would see it"
    : `Your ${inbox.count} ${inbox.count === 1 ? "connect" : "connects"}`;

  return (
    <div className="sas-backdrop" onClick={onClose} role="presentation">
      <div
        className="sas-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Who can see your story"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sas-head">
          <h3>Who can see this story?</h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <FiX size={18} />
          </button>
        </header>

        <div className="sas-options" role="radiogroup">
          <button
            type="button"
            role="radio"
            aria-checked={mode === "everyone"}
            className={mode === "everyone" ? "is-on" : ""}
            onClick={() => setMode("everyone")}
          >
            <span className="sas-ic"><FiGlobe size={18} /></span>
            <span className="sas-txt">
              <strong>Everyone</strong>
              <small>Anyone on Velora who can see your stories</small>
            </span>
            <span className="sas-radio" aria-hidden="true" />
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "connects"}
            className={mode === "connects" ? "is-on" : ""}
            onClick={() => setMode("connects")}
          >
            <span className="sas-ic sas-ic-con"><FiUsers size={18} /></span>
            <span className="sas-txt">
              <strong>Connects only</strong>
              <small>{connectsNote}</small>
            </span>
            <span className="sas-radio" aria-hidden="true" />
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === "selected"}
            className={mode === "selected" ? "is-on" : ""}
            onClick={() => setMode("selected")}
          >
            <span className="sas-ic sas-ic-sel"><FiStar size={18} /></span>
            <span className="sas-txt">
              <strong>Selected people</strong>
              <small>{picked.length ? `${picked.length} ${picked.length === 1 ? "person" : "people"}` : "Only the people you pick"}</small>
            </span>
            <span className="sas-radio" aria-hidden="true" />
          </button>
        </div>

        {mode === "selected" && (
          <div className="sas-picker">
            {picked.length > 0 && (
              <ul className="sas-chips">
                {picked.map((p) => (
                  <li key={p.userId}>
                    <img src={p.photo || FALLBACK_AVATAR} alt="" />
                    <span>{p.username || p.name.split(" ")[0]}</span>
                    <button type="button" onClick={() => toggle(p)} aria-label={`Remove ${p.name}`}>
                      <FiX size={12} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <label className="sas-search">
              <FiSearch size={16} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search by name or @username"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search people to add"
                autoComplete="off"
              />
            </label>

            <ul className="sas-results">
              {query.trim() && !searching && results.length === 0 && (
                <li className="sas-none">No one found for “{query.trim()}”.</li>
              )}
              {results.map((p) => (
                <li key={p.userId}>
                  <button type="button" onClick={() => toggle(p)} aria-pressed={isPicked(p)}>
                    <img src={p.photo || FALLBACK_AVATAR} alt="" />
                    <span className="sas-txt">
                      <strong>{p.username || p.name}</strong>
                      {p.username && <small>{p.name}</small>}
                    </span>
                    <span className={`sas-check ${isPicked(p) ? "is-on" : ""}`} aria-hidden="true">
                      {isPicked(p) && <FiCheck size={14} />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <button
          type="button"
          className="sas-done"
          disabled={!canSave}
          onClick={() => onDone(mode, mode === "selected" ? picked : selected)}
        >
          {mode === "selected" && picked.length === 0 ? "Pick at least one person" : "Done"}
        </button>
      </div>
    </div>
  );
}
