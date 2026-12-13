import React, { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { FiArrowLeft, FiMapPin, FiMessageCircle, FiLock } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext";
import { fetchPublicProfileApi, fetchSubscriptionApi } from "../../services/apiService";
import ConnectButton, { ConnectCount } from "../../components/connect/ConnectButton";
import ProfileActionsMenu from "../../components/social/ProfileActionsMenu";
import SubscriptionModal from "../../components/subscription/SubscriptionModal";
import { useConnection } from "../../utils/connections";
import "./MemberProfile.css";

const FALLBACK_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#F4EEF6"/><circle cx="80" cy="64" r="28" fill="#DDD1E2"/><rect x="32" y="104" width="96" height="44" rx="22" fill="#DDD1E2"/></svg>'
  );

/** Public page for a member who doesn't have a companion profile. */
export default function MemberProfile() {
  const { targetId } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [profile, setProfile] = useState(undefined);
  const [showSub, setShowSub] = useState(false);
  const conn = useConnection(profile?.userId || null);

  useEffect(() => {
    setProfile(undefined);
    fetchPublicProfileApi(targetId)
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [targetId]);

  if (profile?.companionId) return <Navigate to={`/companion/${profile.companionId}`} replace />;
  if (profile?.isMe) return <Navigate to="/profile" replace />;

  const first = String(profile?.name || "").split(" ")[0];

  const openChat = async () => {
    if (!isAuthenticated) return navigate("/login");
    const sub = await fetchSubscriptionApi().catch(() => null);
    if (!sub?.active) {
      setShowSub(true);
      return undefined;
    }
    return navigate(`/messages?userId=${profile.userId}`);
  };

  return (
    <div className="mp-root">
      <div className="mp-top">
        <button type="button" className="mp-icon" onClick={() => navigate(-1)} aria-label="Back">
          <FiArrowLeft size={20} />
        </button>
        {profile && (
          <ProfileActionsMenu
            targetId={profile.userId || profile.id}
            name={profile.name}
            onChanged={(action) => action === "blocked" && navigate("/explore")}
          />
        )}
      </div>

      {profile === undefined ? (
        <div className="mp-card mp-skeleton" aria-busy="true">
          <span className="mp-sk-avatar" />
          <span className="mp-sk-line" />
          <span className="mp-sk-line short" />
        </div>
      ) : profile === null ? (
        <div className="mp-card mp-missing">
          <h1>Profile not available</h1>
          <p>This account may have been removed, or one of you has blocked the other.</p>
          <button type="button" className="mp-plain" onClick={() => navigate("/explore")}>
            Back to Explore
          </button>
        </div>
      ) : (
        <div className="mp-card">
          <img className="mp-avatar" src={profile.photo || FALLBACK_AVATAR} alt="" />
          <h1 className="mp-name">{profile.name}</h1>
          {profile.username && <p className="mp-handle">@{profile.username}</p>}
          {profile.city && (
            <p className="mp-city">
              <FiMapPin size={13} /> {profile.city}
            </p>
          )}

          <ConnectCount targetId={profile.userId} className="mp-count" hideWhenUnavailable={false} />

          {profile.bio && <p className="mp-bio">{profile.bio}</p>}

          <div className="mp-actions">
            <ConnectButton targetId={profile.userId} name={profile.name} block />
            {conn.status === "connected" && (
              <button type="button" className="mp-msg" onClick={openChat}>
                <FiMessageCircle size={16} /> Message
              </button>
            )}
          </div>

          {conn.status !== "connected" && !conn.loading && (
            <p className="mp-hint">
              <FiLock size={12} /> Connect with {first} to message each other. Chatting needs Velora Pro.
            </p>
          )}
        </div>
      )}

      <SubscriptionModal show={showSub} onHide={() => setShowSub(false)} onSubscribed={() => setShowSub(false)} />
    </div>
  );
}
