import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FiHeart, FiMessageCircle } from "react-icons/fi";
import { fetchMatchesApi, openConversationApi } from "../../services/apiService";
import { useSocket } from "../../context/SocketContext";
import { PLACEHOLDER_AVATAR } from "../../utils/avatar";

const Matches = () => {
  const { socket } = useSocket() || {};
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const loadMatches = async () => {
    setLoading(true);
    try {
      const list = await fetchMatchesApi();
      setMatches(list);
    } catch {
      setMatches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMatches();
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on("match:created", loadMatches);
    return () => socket.off("match:created", loadMatches);
  }, [socket]);

  const handleOpenChat = async (companion) => {
    try {
      const convo = await openConversationApi(companion._id || companion.id);
      navigate(`/messages?convo=${convo._id}`);
    } catch (err) {
      alert(err.message || "Could not open chat.");
    }
  };

  return (
    <div className="app-container py-4">
      <h2 className="fw-bold mb-3 d-flex align-items-center gap-2">
        <FiHeart className="text-danger" /> Mutual Matches
      </h2>
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-danger" role="status" />
        </div>
      ) : matches.length === 0 ? (
        <div className="app-card p-4 text-center">
          <p className="text-muted mb-3">No matches yet. Like verified companions to connect!</p>
          <Link to="/discover" className="btn btn-primary-custom btn-sm">
            Discover Companions
          </Link>
        </div>
      ) : (
        <div className="row g-4">
          {matches.map((m) => {
            const comp = m.companion || m.user || {};
            return (
              <div key={m._id || m.matchId} className="col-12 col-sm-6 col-md-4 col-lg-3">
                <div className="app-card p-3 text-center">
                  <img
                    src={comp.photos?.[0] || PLACEHOLDER_AVATAR}
                    alt={comp.firstName}
                    className="rounded-circle mb-2 mx-auto"
                    style={{ width: 100, height: 100, objectFit: "cover" }}
                  />
                  <h5 className="fw-bold mb-0">{comp.firstName}, {comp.age}</h5>
                  <p className="text-muted small mb-3">{comp.area || comp.city}</p>
                  <button onClick={() => handleOpenChat(comp)} className="btn btn-sm btn-primary-custom w-100">
                    <FiMessageCircle className="me-1" /> Open Chat
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Matches;
