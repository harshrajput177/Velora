import React, { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { FiCalendar, FiMapPin, FiClock, FiCheck, FiX, FiRefreshCw, FiShield, FiMessageCircle } from "react-icons/fi";
import { fetchMyDatesApi, respondDateRequestApi } from "../../services/apiService";
import { useSocket } from "../../context/SocketContext";
import "./Dates.css";
import { PLACEHOLDER_AVATAR } from "../../utils/avatar";

const Dates = () => {
  const { socket } = useSocket() || {};
  const [dates, setDates] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDates = async () => {
    setLoading(true);
    try {
      const list = await fetchMyDatesApi();
      setDates(list);
    } catch {
      setDates([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDates();
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on("date:created", fetchDates);
    socket.on("date:updated", fetchDates);
    return () => {
      socket.off("date:created", fetchDates);
      socket.off("date:updated", fetchDates);
    };
  }, [socket]);

  const handleStatusChange = async (id, status) => {
    try {
      await respondDateRequestApi(id, status);
      await fetchDates();
      alert(`Date invitation status updated to ${status}`);
    } catch (err) {
      alert(err.message || "Could not update date status.");
    }
  };

  return (
    <div className="dates-page-container">
      <div className="dates-header-wrap">
        <div>
          <h2 className="dates-title">Bookings & Confirmed Dates</h2>
          <p className="dates-sub">Your upcoming meetups in NCR</p>
        </div>
      </div>

      {dates.length === 0 ? (
        <div className="card p-5 text-center border-0 shadow-sm rounded-4 bg-white">
          <h5 className="fw-bold mb-2">No bookings yet.</h5>
          <p className="text-muted small mb-3">Explore companions and click "Book Now" to create a booking.</p>
          <div>
            <Link to="/discover" className="btn-plan-new" style={{ margin: "0 auto" }}>
              Discover Companions
            </Link>
          </div>
        </div>
      ) : (
        <div className="row g-3 g-md-4">
          {dates.map((d) => {
            const partner = d.companion || d.partner || d.sender || {};
            const rowId = d._id || d.id;
            const venueLabel = d.location || d.venue;
            return (
              <div key={rowId} className="col-12 col-md-6">
                <div className="date-plan-card">
                  <div>
                    <div className="d-flex align-items-center justify-content-between mb-3">
                      <span className={`badge rounded-pill ${d.status === "ACCEPTED" ? "bg-success" : d.status === "PENDING" || d.status === "REQUESTED" ? "bg-warning text-dark" : "bg-secondary"}`}>
                        {d.status}
                      </span>
                      <small className="text-muted">{new Date(d.date).toLocaleDateString()} @ {d.time}</small>
                    </div>
                    <div className="d-flex align-items-center gap-3 mb-2">
                      <img
                        src={partner.photos?.[0] || PLACEHOLDER_AVATAR}
                        alt="Partner"
                        className="rounded-circle"
                        style={{ width: 48, height: 48, objectFit: "cover" }}
                      />
                      <div>
                        <h6 className="fw-bold mb-0">{partner.firstName || "Companion"}</h6>
                        <small className="text-muted">{d.activity || "Date Outing"} • {venueLabel}</small>
                      </div>
                    </div>
                    {(d.message || d.notes) && (
                      <p className="small text-muted mb-2 bg-light p-2 rounded">"{d.message || d.notes}"</p>
                    )}
                  </div>

                  {/* Actions */}
                  {!d.isSender && (d.status === "PENDING" || d.status === "REQUESTED") && (
                    <div className="d-flex gap-2 mt-3 pt-2 border-top">
                      <button onClick={() => handleStatusChange(rowId, "ACCEPTED")} className="btn btn-sm btn-success rounded-pill flex-grow-1">
                        <FiCheck className="me-1" /> Accept Date
                      </button>
                      <button onClick={() => handleStatusChange(rowId, "DECLINED")} className="btn btn-sm btn-outline-danger rounded-pill flex-grow-1">
                        <FiX className="me-1" /> Decline
                      </button>
                    </div>
                  )}
                  {d.status === "ACCEPTED" && (
                    <div className="d-flex gap-2 mt-3 pt-2 border-top">
                      <Link to="/safety" className="btn btn-sm btn-danger rounded-pill flex-grow-1 text-white d-inline-flex align-items-center justify-content-center gap-1">
                        <FiShield size={14} /> SafeTrack Date Mode
                      </Link>
                      <Link to="/messages" className="btn btn-sm btn-outline-dark rounded-pill flex-grow-1 d-inline-flex align-items-center justify-content-center gap-1">
                        <FiMessageCircle size={14} /> Open Chat
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Dates;
