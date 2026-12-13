import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FiPlus, FiImage, FiCircle } from "react-icons/fi";
import CreateStoryModal from "../social/CreateStoryModal";
import "./CreateMenu.css";

/**
 * Header "+" button (phones only): start a new post or a 24-hour story.
 * Photos and videos up to 10 MB.
 */
export default function CreateMenu() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="vc-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`vc-plus ${open ? "is-open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-label="Create"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <FiPlus size={20} />
      </button>

      {open && (
        <div className="vc-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            className="vc-item"
            onClick={() => {
              setOpen(false);
              navigate("/profile", { state: { create: "post" } });
            }}
          >
            <span className="vc-ic"><FiImage size={18} /></span>
            <span className="vc-txt">
              <strong>New post</strong>
              <small>Photo or video on your profile, up to 10 MB</small>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="vc-item"
            onClick={() => {
              setOpen(false);
              setStoryOpen(true);
            }}
          >
            <span className="vc-ic vc-ic-story"><FiCircle size={18} /></span>
            <span className="vc-txt">
              <strong>Add to story</strong>
              <small>Photo, video or text. Gone after 24 hours</small>
            </span>
          </button>
        </div>
      )}

      {storyOpen && (
        <CreateStoryModal
          onClose={() => setStoryOpen(false)}
          onCreated={() => window.dispatchEvent(new Event("velora:story-created"))}
        />
      )}
    </div>
  );
}
