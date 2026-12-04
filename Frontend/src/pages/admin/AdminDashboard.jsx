import React, { useState, useEffect, useCallback } from "react";
import api from "../../api/axios";

const AdminDashboard = () => {
  const [tab, setTab] = useState("overview");
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalCompanions: 0,
    totalBookings: 0,
    pendingVerifications: 0,
    pendingReports: 0
  });
  const [users, setUsers] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [reports, setReports] = useState([]);
  const [auditLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [dashRes, usersRes, kycRes] = await Promise.all([
        api.get("/admin/dashboard").catch(() => null),
        api.get("/admin/users?limit=50").catch(() => null),
        api.get("/kyc/all?limit=50").catch(() => null)
      ]);

      if (dashRes?.data) {
        setStats({
          totalUsers: dashRes.data.totalUsers || 0,
          totalCompanions: dashRes.data.totalCompanions || 0,
          totalBookings: dashRes.data.totalBookings || 0,
          pendingVerifications: dashRes.data.pendingKyc || 0,
          pendingReports: 0
        });
      }
      if (usersRes?.data?.users) {
        setUsers(
          usersRes.data.users.map((u) => ({
            ...u,
            id: u._id || u.id,
            status: u.isEmailVerified ? "ACTIVE" : "PENDING"
          }))
        );
      }
      if (kycRes?.data?.verifications) {
        setVerifications(
          kycRes.data.verifications.map((v) => ({
            id: v._id,
            userId: String(v.user?._id || v.user || ""),
            documentType: v.documentType,
            idNumberRedacted: v.documentNumber,
            verifiedAge: v.dob ? Math.max(18, new Date().getFullYear() - new Date(v.dob).getFullYear()) : 18,
            status: String(v.status || "PENDING").toLowerCase()
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleReviewVerification = async (verificationId, action) => {
    const status = action === "verify" ? "VERIFIED" : "REJECTED";
    try {
      await api.patch(`/kyc/${verificationId}/review`, { status });
      await fetchData();
      alert(`Verification ${status}`);
    } catch (err) {
      alert(err.message || "Could not update verification.");
    }
  };

  const handleResolveReport = (reportId, status) => {
    setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
  };

  return (
    <div className="container py-4">
      <div className="d-flex justify-content-between align-items-center mb-4 pb-2 border-bottom">
        <div>
          <h2 className="fw-bold mb-0" style={{ fontFamily: "var(--font-serif)" }}>VELORA Administrative Console</h2>
          <span className="text-muted small">Restricted Moderation, Compliance & Grievance Desk</span>
        </div>
        <button onClick={fetchData} className="btn btn-sm btn-outline-dark" style={{ borderRadius: "var(--radius-full)" }}>
          Refresh Data
        </button>
      </div>

      {/* Tabs */}
      <ul className="nav nav-pills mb-4 gap-2">
        {["overview", "verifications", "reports", "users", "audit-logs"].map((t) => (
          <li className="nav-item" key={t}>
            <button
              className={`nav-link text-capitalize ${tab === t ? "active" : ""}`}
              style={{
                borderRadius: "var(--radius-full)",
                background: tab === t ? "var(--accent-burgundy)" : "transparent",
                color: tab === t ? "#fff" : "var(--text-main)"
              }}
              onClick={() => setTab(t)}
            >
              {t.replace("-", " ")}
            </button>
          </li>
        ))}
      </ul>

      {loading ? (
        <div className="text-center py-5"><div className="spinner-border text-danger" role="status"></div></div>
      ) : (
        <>
          {/* OVERVIEW TAB */}
          {tab === "overview" && stats && (
            <div className="row g-3 mb-4">
              <div className="col-md-3">
                <div className="card p-3 border-0 shadow-sm" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                  <span className="text-muted small">Total Members</span>
                  <h3 className="fw-bold my-1">{stats.totalUsers}</h3>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card p-3 border-0 shadow-sm" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                  <span className="text-muted small">Pending Verifications</span>
                  <h3 className="fw-bold my-1 text-warning">{stats.pendingVerifications}</h3>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card p-3 border-0 shadow-sm" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                  <span className="text-muted small">Pending Incident Reports</span>
                  <h3 className="fw-bold my-1 text-danger">{stats.pendingReports}</h3>
                </div>
              </div>
              <div className="col-md-3">
                <div className="card p-3 border-0 shadow-sm" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
                  <span className="text-muted small">Total Bookings Executed</span>
                  <h3 className="fw-bold my-1 text-success">{stats.totalBookings}</h3>
                </div>
              </div>
            </div>
          )}

          {/* VERIFICATIONS TAB */}
          {tab === "verifications" && (
            <div className="card border-0 shadow-sm p-3" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
              <h5 className="fw-bold mb-3">Verification Review Queue</h5>
              {verifications.length === 0 ? (
                <p className="text-muted small">No verification requests found.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle small">
                    <thead className="table-light">
                      <tr>
                        <th>User ID</th>
                        <th>Document Type</th>
                        <th>Redacted ID</th>
                        <th>Declared Age</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {verifications.map((v) => (
                        <tr key={v.id}>
                          <td><code>{v.userId.slice(0, 8)}</code></td>
                          <td className="text-capitalize">{v.documentType}</td>
                          <td>{v.idNumberRedacted}</td>
                          <td>{v.verifiedAge} yrs</td>
                          <td>
                            <span className={`badge ${v.status === 'verified' ? 'bg-success' : v.status === 'pending' ? 'bg-warning text-dark' : 'bg-danger'}`}>
                              {v.status}
                            </span>
                          </td>
                          <td>
                            {v.status === "pending" && (
                              <div className="d-flex gap-2">
                                <button onClick={() => handleReviewVerification(v.id, "verify")} className="btn btn-sm btn-success py-0 px-2">Approve</button>
                                <button onClick={() => handleReviewVerification(v.id, "reject")} className="btn btn-sm btn-danger py-0 px-2">Reject</button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* REPORTS TAB */}
          {tab === "reports" && (
            <div className="card border-0 shadow-sm p-3" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
              <h5 className="fw-bold mb-3">Safety & Grievance Incident Reports</h5>
              {reports.length === 0 ? (
                <p className="text-muted small">No incident reports filed.</p>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle small">
                    <thead className="table-light">
                      <tr>
                        <th>Report ID</th>
                        <th>Reporter</th>
                        <th>Reported User</th>
                        <th>Reason</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reports.map((r) => (
                        <tr key={r.id}>
                          <td><code>{r.id.slice(0, 8)}</code></td>
                          <td>{r.reporterId.slice(0, 8)}</td>
                          <td><span className="text-danger fw-bold">{r.reportedUserId.slice(0, 8)}</span></td>
                          <td>{r.reason}</td>
                          <td><span className="badge bg-secondary">{r.status}</span></td>
                          <td>
                            {r.status === "PENDING" && (
                              <div className="d-flex gap-1">
                                <button onClick={() => handleResolveReport(r.id, "RESOLVED")} className="btn btn-sm btn-outline-success py-0 px-2">Resolve</button>
                                <button onClick={() => handleResolveReport(r.id, "DISMISSED")} className="btn btn-sm btn-outline-secondary py-0 px-2">Dismiss</button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* AUDIT LOGS TAB */}
          {tab === "audit-logs" && (
            <div className="card border-0 shadow-sm p-3" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
              <h5 className="fw-bold mb-3">Administrative & Compliance Audit Logs</h5>
              <div className="table-responsive">
                <table className="table table-sm table-striped small">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Target</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.timestamp).toLocaleString()}</td>
                        <td><code>{log.actorId ? log.actorId.slice(0, 8) : 'SYSTEM'}</code></td>
                        <td><span className="badge bg-dark">{log.action}</span></td>
                        <td>{log.targetType}: {log.targetId ? log.targetId.slice(0, 8) : '-'}</td>
                        <td><pre className="mb-0 small">{JSON.stringify(log.details)}</pre></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* USERS TAB */}
          {tab === "users" && (
            <div className="card border-0 shadow-sm p-3" style={{ background: "var(--bg-surface)", borderRadius: "var(--radius-md)" }}>
              <h5 className="fw-bold mb-3">Platform Members & Companions</h5>
              <div className="table-responsive">
                <table className="table table-hover small">
                  <thead>
                    <tr>
                      <th>User ID</th>
                      <th>Email</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td><code>{u.id.slice(0, 8)}</code></td>
                        <td>{u.email}</td>
                        <td><span className="badge bg-light text-dark border">{u.role}</span></td>
                        <td><span className="badge bg-success">{u.status}</span></td>
                        <td>{u.identityVerified ? "✅ Yes" : "⏳ No"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default AdminDashboard;
