
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import LocationPicker from "./LocationPicker";

import "./App.css";

// In dev, Vite proxies /api → http://localhost:5000  (see vite.config.js)
// In production (e.g. Vercel), set VITE_API_BASE to your Render backend URL
const API_BASE = (import.meta.env.VITE_API_BASE || "").replace(/\/+$/, "");

/* ── Helpers ─────────────────────────────────────── */

async function apiFetch(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

const initialInspections = [
  { id: 1, inspection_id: "INS-0248", structure_name: "North Bridge", structure_type: "Bridge", location: "Bengaluru", created_at: "2026-10-14", status: "Review required", severity: "Medium", image_filename: "", result_image_filename: "" },
  { id: 2, inspection_id: "INS-0247", structure_name: "Block A — Main Building", structure_type: "Building", location: "Mysuru", created_at: "2026-10-13", status: "Completed", severity: "Low", image_filename: "", result_image_filename: "" },
  { id: 3, inspection_id: "INS-0246", structure_name: "Ring Road Section 04", structure_type: "Road", location: "Hubballi", created_at: "2026-10-12", status: "In progress", severity: "Pending", image_filename: "", result_image_filename: "" },
];

const navigation = [
  { name: "Overview", icon: "◫" },
  { name: "Inspections", icon: "▤" },
  { name: "Structures", icon: "▥" },
  { name: "Map view", icon: "⌖" },
  { name: "Reports", icon: "▧" },
];

const statusOptions = ["All statuses", "Review required", "Completed", "In progress"];
const severityOptions = ["All severity", "High", "Medium", "Low", "Pending"];

const statusClass = (v) => v.toLowerCase().replace(/\s+/g, "-");
const severityClass = (v) => v.toLowerCase().replace(/\s+/g, "-");

function structureIcon(type) {
  if (type === "Bridge") return "⌁";
  if (type === "Road") return "↗";
  if (type === "Building") return "▥";
  return "◇";
}

function formatDate(d) {
  if (!d) return "";
  const date = new Date(d);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function exportCsv(records) {
  const headings = ["Inspection ID", "Structure", "Type", "Location", "Date", "Status", "Severity", "Damage %", "Confidence"];
  const escapeCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = records.map((r) => [r.inspection_id, r.structure_name, r.structure_type, r.location, formatDate(r.created_at), r.status, r.severity, r.damage_percentage ?? "", r.confidence ?? ""]);
  const csv = [headings, ...rows].map((r) => r.map(escapeCell).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "infrascan-inspection-report.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/* ── App ─────────────────────────────────────────── */

function App() {
  // Auth
  const [isLoggedIn, setIsLoggedIn] = useState(sessionStorage.getItem("infrascan_logged_in") === "true");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [registerName, setRegisterName] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // User info
  const storedUser = JSON.parse(sessionStorage.getItem("infrascan_user") || "{}");
  const userName = storedUser.name || "User";
  const userEmail = storedUser.email || "";
  const userInitials = userName.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

  // Backend status
  const [backendOnline, setBackendOnline] = useState(true);

  // Data
  const [activePage, setActivePage] = useState("Overview");
  const [inspections, setInspections] = useState(initialInspections);
  const [showUpload, setShowUpload] = useState(false);
  const [structureName, setStructureName] = useState("");
  const [structureType, setStructureType] = useState("Building");
  const [location, setLocation] = useState("");
  const [selectedCoords, setSelectedCoords] = useState(null);
  const [selectedImage, setSelectedImage] = useState(null);
  const [notice, setNotice] = useState("");
  const [formError, setFormError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [severityFilter, setSeverityFilter] = useState("All severity");
  const [submitting, setSubmitting] = useState(false);
  const [selectedInspection, setSelectedInspection] = useState(null);
  const [loadingData, setLoadingData] = useState(false);
  const fileInput = useRef(null);

  // Fetch inspections from backend
  const fetchInspections = useCallback(async () => {
    try {
      setLoadingData(true);
      const data = await apiFetch("/api/inspections");
      setInspections(data.length > 0 ? data : initialInspections);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
      setInspections(initialInspections);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (isLoggedIn) fetchInspections();
  }, [isLoggedIn, fetchInspections]);

  // Auth handlers
  async function handleLogin(e) {
    e.preventDefault();
    setLoginError("");
    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError("Please enter your email and password.");
      return;
    }
    try {
      const user = await apiFetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      sessionStorage.setItem("infrascan_logged_in", "true");
      sessionStorage.setItem("infrascan_user", JSON.stringify(user));
      setIsLoggedIn(true);
    } catch (err) {
      // Fallback to localStorage demo mode if backend is down
      const savedUsers = JSON.parse(localStorage.getItem("infrascan_users") || "[]");
      const matched = savedUsers.find((u) => u.email.toLowerCase() === loginEmail.trim().toLowerCase() && u.password === loginPassword);
      if (matched) {
        sessionStorage.setItem("infrascan_logged_in", "true");
        sessionStorage.setItem("infrascan_user", JSON.stringify({ name: matched.name, email: matched.email }));
        setIsLoggedIn(true);
      } else if (savedUsers.length === 0) {
        sessionStorage.setItem("infrascan_logged_in", "true");
        sessionStorage.setItem("infrascan_user", JSON.stringify({ name: "Demo User", email: loginEmail.trim() }));
        setIsLoggedIn(true);
      } else {
        setLoginError(err.message || "Login failed.");
      }
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setLoginError("");
    if (!registerName.trim() || !loginEmail.trim() || !loginPassword) {
      setLoginError("Please complete all required fields.");
      return;
    }
    if (loginPassword.length < 6) {
      setLoginError("Please use a password with at least 6 characters.");
      return;
    }
    if (loginPassword !== confirmPassword) {
      setLoginError("The passwords do not match.");
      return;
    }
    try {
      await apiFetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: registerName.trim(), email: loginEmail.trim(), password: loginPassword }),
      });
      setIsRegistering(false);
      setLoginPassword("");
      setConfirmPassword("");
      setRegisterName("");
      setLoginError("Account created successfully. Please sign in.");
    } catch (err) {
      // Fallback: save locally
      const savedUsers = JSON.parse(localStorage.getItem("infrascan_users") || "[]");
      if (savedUsers.some((u) => u.email.toLowerCase() === loginEmail.trim().toLowerCase())) {
        setLoginError("An account with this email already exists.");
        return;
      }
      savedUsers.push({ name: registerName.trim(), email: loginEmail.trim(), password: loginPassword });
      localStorage.setItem("infrascan_users", JSON.stringify(savedUsers));
      setIsRegistering(false);
      setLoginPassword("");
      setConfirmPassword("");
      setRegisterName("");
      setLoginError("Account created (offline mode). Please sign in.");
    }
  }

  function switchAuthMode(register) {
    setIsRegistering(register);
    setLoginError("");
    setLoginEmail("");
    setLoginPassword("");
    setConfirmPassword("");
    setRegisterName("");
  }

  function handleLogout() {
    sessionStorage.removeItem("infrascan_logged_in");
    sessionStorage.removeItem("infrascan_user");
    setIsLoggedIn(false);
    setLoginEmail("");
    setLoginPassword("");
    setActivePage("Overview");
  }

  // Filtering
  const filteredInspections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return inspections.filter((item) => {
      const searchable = [item.inspection_id, item.structure_name, item.structure_type, item.location, item.status, item.severity].join(" ").toLowerCase();
      return (!q || searchable.includes(q)) && (statusFilter === "All statuses" || item.status === statusFilter) && (severityFilter === "All severity" || item.severity === severityFilter);
    });
  }, [inspections, searchTerm, statusFilter, severityFilter]);

  const structureCount = new Set(inspections.map((i) => i.structure_name)).size;
  const reviewCount = inspections.filter((i) => i.status === "Review required").length;
  const completedCount = inspections.filter((i) => i.status === "Completed").length;

  function openUpload() {
    setFormError("");
    setNotice("");
    setShowUpload(true);
  }

  function changePage(page) {
    setActivePage(page);
    setNotice("");
    setSelectedInspection(null);
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setSelectedImage(null);
      setFormError("Please select a valid image file.");
      return;
    }
    setSelectedImage(file);
    setFormError("");
  }

  async function handleCreateInspection(e) {
    e.preventDefault();
    if (!structureName.trim()) { setFormError("Please enter a structure name."); return; }
    if (!selectedImage) { setFormError("Please upload an inspection image."); return; }

    setSubmitting(true);
    setFormError("");

    try {
      const formData = new FormData();
      formData.append("structure_name", structureName.trim());
      formData.append("structure_type", structureType);
      formData.append("location", location.trim() || "Not specified");
      formData.append("image", selectedImage);
      if (selectedCoords) {
        formData.append("latitude", selectedCoords.lat);
        formData.append("longitude", selectedCoords.lon);
      }

      const newInsp = await apiFetch("/api/inspections", { method: "POST", body: formData });

      setInspections((cur) => [newInsp, ...cur]);
      setActivePage("Inspections");
      setSearchTerm("");
      setStatusFilter("All statuses");
      setSeverityFilter("All severity");
      setNotice(`${newInsp.inspection_id} created — AI analysis: ${newInsp.severity} severity, ${newInsp.damage_percentage ?? 0}% damage detected.`);
      setBackendOnline(true);
    } catch {
      // Fallback: create locally without AI
      const nextNum = Math.max(248, ...inspections.map((i) => Number((i.inspection_id || "").replace("INS-", "")) || 0)) + 1;
      const fallback = {
        id: nextNum, inspection_id: `INS-${String(nextNum).padStart(4, "0")}`,
        structure_name: structureName.trim(), structure_type: structureType,
        location: location.trim() || "Not specified",
        created_at: new Date().toISOString(), status: "In progress", severity: "Pending",
        image_filename: selectedImage.name, result_image_filename: "",
      };
      setInspections((cur) => [fallback, ...cur]);
      setActivePage("Inspections");
      setNotice(`${fallback.inspection_id} created. Backend offline — AI analysis unavailable.`);
    } finally {
      setSubmitting(false);
      setShowUpload(false);
      setStructureName("");
      setStructureType("Building");
      setLocation("");
      setSelectedCoords(null);
      setSelectedImage(null);
      setFormError("");
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  /* ── Render helpers ─────────────────────────────── */

  function renderDetailPanel(item) {
    if (!item || !item.image_filename) return null;
    return (
      <div className="inspection-detail">
        <button className="detail-close" onClick={() => setSelectedInspection(null)}>×</button>
        <div className="detail-header">
          <h3>{item.inspection_id} — {item.structure_name}</h3>
          <span className={`severity severity-${severityClass(item.severity)}`}>{item.severity}</span>
        </div>
        <div className="detail-images">
          {item.image_filename && (
            <div className="detail-image-box">
              <span className="detail-image-label">Original Image</span>
              <img src={`${API_BASE}/uploads/${item.image_filename}`} alt="Original" />
            </div>
          )}
          {item.result_image_filename && (
            <div className="detail-image-box">
              <span className="detail-image-label">AI Analysis Result</span>
              <img src={`${API_BASE}/results/${item.result_image_filename}`} alt="AI Result" />
            </div>
          )}
        </div>
        <div className="analysis-stats">
          <div className="stat-item">
            <span className="stat-item-label">Severity</span>
            <span className={`stat-item-value severity severity-${severityClass(item.severity)}`}>{item.severity}</span>
          </div>
          <div className="stat-item">
            <span className="stat-item-label">Damage Area</span>
            <span className="stat-item-value">{item.damage_percentage ?? 0}%</span>
            <div className="damage-bar"><div className="damage-bar-fill" style={{ width: `${Math.min(item.damage_percentage || 0, 100)}%` }} /></div>
          </div>
          <div className="stat-item">
            <span className="stat-item-label">Confidence</span>
            <span className="stat-item-value">{item.confidence ?? 0}%</span>
          </div>
          <div className="stat-item">
            <span className="stat-item-label">Cracks Detected</span>
            <span className="stat-item-value">{item.crack_count ?? 0}</span>
          </div>
        </div>
        <div className="detail-meta">
          <span>{item.structure_type} · {item.location}</span>
          {item.latitude && item.longitude && <span>GPS: {item.latitude}, {item.longitude}</span>}
          <span>Inspected: {formatDate(item.created_at)}</span>
        </div>
      </div>
    );
  }

  function renderTable(records, compact = false) {
    const visible = compact ? records.slice(0, 4) : records;
    return (
      <section className="table-card">
        <div className="table-heading">
          <div>
            <h2>{compact ? "Recent inspections" : "Inspection records"}</h2>
            <p>{compact ? "The latest activity in your workspace" : `${records.length} record${records.length === 1 ? "" : "s"} found`}</p>
          </div>
          {compact ? (
            <button className="text-button" onClick={() => changePage("Inspections")}>View all →</button>
          ) : (
            <button className="secondary-button" onClick={() => exportCsv(records)}>↓ Export CSV</button>
          )}
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>INSPECTION ID</th><th>STRUCTURE</th><th>LOCATION</th><th>DATE</th><th>STATUS</th><th>SEVERITY</th></tr></thead>
            <tbody>
              {visible.length ? visible.map((item) => (
                <tr key={item.inspection_id} className={`clickable-row ${selectedInspection?.inspection_id === item.inspection_id ? "selected-row" : ""}`}
                    onClick={() => setSelectedInspection(selectedInspection?.inspection_id === item.inspection_id ? null : item)}>
                  <td><span className="inspection-id">{item.inspection_id}</span></td>
                  <td><div className="structure-cell"><span className="structure-icon">{structureIcon(item.structure_type)}</span><div><strong>{item.structure_name}</strong><small className="structure-type">{item.structure_type}</small></div></div></td>
                  <td>{item.location}</td>
                  <td>{formatDate(item.created_at)}</td>
                  <td><span className={`status status-${statusClass(item.status)}`}><span />{item.status}</span></td>
                  <td><span className={`severity severity-${severityClass(item.severity)}`}>{item.severity}</span></td>
                </tr>
              )) : (
                <tr><td colSpan="6" className="empty-cell">No matching records. Try changing your search or filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="table-footer">
          <span>Showing {visible.length} of {records.length} matching records</span>
          <span>{backendOnline ? "● Connected to backend" : "● Demo data · Offline mode"}</span>
        </div>
      </section>
    );
  }

  function pageHeading(eyebrow, title, subtitle, action = null) {
    return (
      <div className="welcome-row page-heading-row">
        <div>
          <div className="eyebrow"><span /> {eyebrow}</div>
          <h1>{title}</h1>
          <p className="welcome-subtitle">{subtitle}</p>
        </div>
        {action}
      </div>
    );
  }

  function renderPage() {
    if (activePage === "Overview") {
      return (
        <>
          <div className="welcome-row">
            <div>
              <div className="eyebrow"><span /> INFRASTRUCTURE INTELLIGENCE</div>
              <h1>Good day, {userName.split(" ")[0]} <span className="wave">✦</span></h1>
              <p className="welcome-subtitle">Here's what's happening across your infrastructure inspections.</p>
            </div>
            <button className="primary-button" onClick={openUpload}><span className="button-plus">＋</span> New inspection</button>
          </div>

          <section className="hero-banner">
            <div className="hero-copy">
              <div className="hero-pill"><span /> SMART INFRASTRUCTURE MONITORING</div>
              <h2>See the details.<br />Protect what matters.</h2>
              <p>Upload infrastructure images and get AI-powered crack detection with severity assessment in seconds.</p>
              <button className="hero-button" onClick={openUpload}>Start an inspection <span>→</span></button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="art-circle circle-one" />
              <div className="art-circle circle-two" />
              <div className="building">
                <div className="building-roof" />
                <div className="building-body">
                  <div className="building-window" /><div className="building-window" />
                  <div className="building-window" /><div className="building-window" />
                  <div className="building-crack" />
                </div>
                <div className="building-base" />
              </div>
              <div className="scan-line" />
              <div className="scan-tag"><span /> AI analysis active</div>
            </div>
          </section>

          <div className="metrics-grid">
            <MetricCard icon="▤" color="blue" label="Total inspections" value={inspections.length} detail="Records in workspace" />
            <MetricCard icon="▥" color="purple" label="Structures listed" value={structureCount} detail="Unique structure names" />
            <MetricCard icon="◷" color="orange" label="Needs review" value={reviewCount} detail="Requires manual review" />
            <MetricCard icon="✓" color="green" label="Completed" value={completedCount} detail="AI analysis complete" />
          </div>

          {!backendOnline && <div className="demo-warning">⚠ Backend not connected. Running in demo mode — AI analysis unavailable. Start the backend server on port 5000.</div>}
          {notice && <div className="notice-message">{notice}</div>}

          <div className="section-heading">
            <div><h2>Inspection activity</h2><p>Recent inspections and their current status.</p></div>
            <button className="secondary-button" onClick={() => exportCsv(inspections)}>↓ Export report</button>
          </div>

          {renderTable(inspections, true)}
          {selectedInspection && renderDetailPanel(selectedInspection)}
        </>
      );
    }

    if (activePage === "Inspections") {
      return (
        <>
          {pageHeading("INSPECTION MANAGEMENT", "Inspections", "Search, filter, and manage your inspection records.",
            <button className="primary-button" onClick={openUpload}>＋ New inspection</button>
          )}
          {!backendOnline && <div className="demo-warning">⚠ Backend not connected — running in demo mode.</div>}
          {notice && <div className="notice-message">{notice}</div>}

          <div className="filter-bar">
            <div className="search-box">
              <span>⌕</span>
              <input aria-label="Search inspections" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search by ID, structure, or location..." />
            </div>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {statusOptions.map((o) => <option key={o}>{o}</option>)}
            </select>
            <select aria-label="Filter by severity" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
              {severityOptions.map((o) => <option key={o}>{o}</option>)}
            </select>
            <button className="secondary-button" onClick={() => { setSearchTerm(""); setStatusFilter("All statuses"); setSeverityFilter("All severity"); }}>Clear filters</button>
          </div>

          {renderTable(filteredInspections)}
          {selectedInspection && renderDetailPanel(selectedInspection)}
        </>
      );
    }

    if (activePage === "Structures") {
      const structures = [...new Map(inspections.map((i) => [i.structure_name, i])).values()];
      return (
        <>
          {pageHeading("ASSET DIRECTORY", "Structures", "Browse the structures represented in your inspection records.",
            <button className="primary-button" onClick={openUpload}>＋ Add structure inspection</button>
          )}
          <div className="structure-grid">
            {structures.map((item) => (
              <article className="structure-card" key={item.structure_name}>
                <div className="structure-card-top">
                  <span className="large-structure-icon">{structureIcon(item.structure_type)}</span>
                  <span className={`severity severity-${severityClass(item.severity)}`}>{item.severity}</span>
                </div>
                <h3>{item.structure_name}</h3>
                <p>{item.structure_type} · {item.location}</p>
                <div className="structure-card-bottom"><span>Latest inspection</span><strong>{formatDate(item.created_at)}</strong></div>
                <div className="structure-card-bottom"><span>Status</span><strong>{item.status}</strong></div>
                {item.damage_percentage != null && (
                  <div className="structure-card-bottom"><span>Damage</span><strong>{item.damage_percentage}%</strong></div>
                )}
              </article>
            ))}
          </div>
        </>
      );
    }

    if (activePage === "Map view") {
      return (
        <>
          {pageHeading("LOCATION OVERVIEW", "Map view", "A visual overview of locations in the sample inspection records.")}
          <div className="map-panel">
            <div className="map-grid-lines" />
            <div className="map-road road-one" /><div className="map-road road-two" />
            <div className="map-road road-three" /><div className="map-road road-four" />
            <div className="map-river" />
            {inspections.map((item, i) => (
              <div className={`map-pin pin-${i % 4}`} key={item.inspection_id}>
                <span>●</span>
                <div><strong>{item.location}</strong><small>{item.structure_name}</small></div>
              </div>
            ))}
            <div className="map-disclaimer">Illustrative map — markers are examples, not real GPS coordinates.</div>
          </div>
          <div className="map-list">
            {inspections.map((item) => (
              <div className="map-list-row" key={item.inspection_id}>
                <span className="map-list-dot" />
                <div><strong>{item.structure_name}</strong><small>{item.location} · {item.structure_type}</small></div>
                <span className={`status status-${statusClass(item.status)}`}><span />{item.status}</span>
              </div>
            ))}
          </div>
        </>
      );
    }

    if (activePage === "Reports") {
      return (
        <>
          {pageHeading("REPORTING CENTRE", "Reports", "Review your records and export them for further analysis.",
            <button className="primary-button" onClick={() => exportCsv(inspections)}>↓ Export CSV report</button>
          )}
          <div className="metrics-grid">
            <MetricCard icon="▤" color="blue" label="Records included" value={inspections.length} detail="Current inspection records" />
            <MetricCard icon="◷" color="orange" label="Awaiting review" value={reviewCount} detail="Review required" />
            <MetricCard icon="✓" color="green" label="Completed records" value={completedCount} detail="Completed status" />
            <MetricCard icon="▥" color="purple" label="Structures" value={structureCount} detail="Unique structure names" />
          </div>
          <div className="report-info">
            <span className="report-info-icon">i</span>
            <div>
              <strong>About this report</strong>
              <p>The CSV contains inspection details, AI analysis results, and image filenames. It does not include image files themselves.</p>
            </div>
          </div>
          {renderTable(inspections)}
        </>
      );
    }

    // Workspace
    return (
      <>
        {pageHeading("WORKSPACE SETTINGS", "My workspace", "Workspace details and current data status.")}
        <div className="workspace-detail-grid">
          <DetailCard icon="⌂" label="Workspace name" title="InfraScan Workspace" description="Infrastructure inspection dashboard" />
          <DetailCard icon="▤" label="Inspection records" title={`${inspections.length} records`} description={backendOnline ? "Stored in backend database" : "Demo data (session only)"} />
          <DetailCard icon="◉" label="AI analysis" title={backendOnline ? "Connected — YOLOv8" : "Not connected"} description={backendOnline ? "Crack segmentation model active" : "Start backend for AI features"} />
          <DetailCard icon="▦" label="Database" title={backendOnline ? "SQLite (backend)" : "Demo mode"} description={backendOnline ? "Persistent storage active" : "Records reset on page refresh"} />
        </div>
        <div className="report-info">
          <span className="report-info-icon">i</span>
          <div>
            <strong>{backendOnline ? "Backend connected" : "Frontend demo status"}</strong>
            <p>{backendOnline ? "The backend API and AI model are connected. Inspections are persisted in the database." : "New records are stored in React state only. Start the backend server for AI analysis and persistent storage."}</p>
          </div>
        </div>
      </>
    );
  }

  /* ── Login screen ──────────────────────────────── */

  if (!isLoggedIn) {
    return (
      <div className="login-page">
        <section className="login-visual">
          <div className="login-brand">
            <div className="brand-mark">I<span>.</span></div>
            <div><div className="brand-name">InfraScan</div><div className="brand-caption">INFRASTRUCTURE INTELLIGENCE</div></div>
          </div>
          <div className="login-message">
            <span className="login-tag">SMART INFRASTRUCTURE MONITORING</span>
            <h1>{isRegistering ? <>Start building<br />a safer future.</> : <>Inspect smarter.<br />Build safer.</>}</h1>
            <p>Create your workspace to organize infrastructure inspections and monitor structural assessment records in one place.</p>
            <div className="login-illustration" aria-hidden="true">⌂</div>
          </div>
          <div className="login-visual-footer">INFRASTRUCTURE INTELLIGENCE PLATFORM</div>
        </section>

        <section className="login-form-side">
          <form className="login-card" onSubmit={isRegistering ? handleRegister : handleLogin}>
            <div className="login-mobile-brand">
              <div className="brand-mark">I<span>.</span></div>
              <div className="brand-name">InfraScan</div>
            </div>
            <div className="eyebrow"><span /> {isRegistering ? "CREATE YOUR ACCOUNT" : "WELCOME BACK"}</div>
            <h2>{isRegistering ? "Create your account" : "Sign in to your workspace"}</h2>
            <p className="login-subtitle">{isRegistering ? "Register to get started with your InfraScan workspace." : "Enter your details to access your dashboard."}</p>

            {isRegistering && <>
              <label htmlFor="register-name">Full name</label>
              <input id="register-name" type="text" placeholder="Enter your full name" autoComplete="name" value={registerName} onChange={(e) => setRegisterName(e.target.value)} required />
            </>}

            <label htmlFor="login-email">Email address</label>
            <input id="login-email" type="email" placeholder="you@example.com" autoComplete="email" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} required />

            <label htmlFor="login-password">Password</label>
            <div className="password-field">
              <input id="login-password" type={showPassword ? "text" : "password"} placeholder={isRegistering ? "Create a password (min. 6 characters)" : "Enter your password"} autoComplete={isRegistering ? "new-password" : "current-password"} value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} required />
              <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)}>{showPassword ? "Hide" : "Show"}</button>
            </div>

            {isRegistering && <>
              <label htmlFor="confirm-password">Confirm password</label>
              <div className="password-field">
                <input id="confirm-password" type={showPassword ? "text" : "password"} placeholder="Re-enter your password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
              </div>
            </>}

            {loginError && <p className="login-error">{loginError}</p>}
            <button className="login-submit" type="submit">{isRegistering ? "Create account" : "Sign in to InfraScan"} <span>→</span></button>

            <p className="auth-switch">
              {isRegistering ? "Already have an account?" : "Don't have an account yet?"}{" "}
              <button type="button" onClick={() => switchAuthMode(!isRegistering)}>{isRegistering ? "Sign in" : "Create account"}</button>
            </p>
            <p className="login-demo-note">Accounts are stored in the backend database. Falls back to browser storage if backend is offline.</p>
            <p className="login-copyright">© 2026 InfraScan · Infrastructure Intelligence</p>
          </form>
        </section>
      </div>
    );
  }

  /* ── Main app shell ────────────────────────────── */

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">I<span>⌁</span></div>
          <div>
            <div className="brand-name">InfraScan</div>
            <div className="brand-caption">INFRASTRUCTURE INTELLIGENCE</div>
          </div>
        </div>

        <div className="workspace-label">WORKSPACE</div>
        <button className={`workspace workspace-button ${activePage === "Workspace" ? "workspace-active" : ""}`} onClick={() => changePage("Workspace")}>
          <span className="workspace-icon">⌂</span>
          <span className="workspace-text"><strong>My workspace</strong><small>{backendOnline ? "Connected" : "Demo mode"}</small></span>
          <span className="workspace-dots">···</span>
        </button>

        <div className="nav-label">MENU</div>
        <nav className="navigation" aria-label="Main navigation">
          {navigation.map((item) => (
            <button key={item.name} className={`nav-item ${activePage === item.name ? "active" : ""}`} onClick={() => changePage(item.name)}>
              <span className="nav-icon">{item.icon}</span>
              <span>{item.name}</span>
              {item.name === "Inspections" && <span className="nav-count">{inspections.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-symbol">?</div>
            <strong>Need a hand?</strong>
            <p>Learn how to manage your inspection workspace.</p>
            <button onClick={() => setNotice("Tip: click 'New inspection' to upload an image and get AI-powered crack analysis.")}> View quick tip <span>→</span></button>
          </div>
          <div className="profile">
            <div className="avatar">{userInitials}</div>
            <div><strong>{userName}</strong><small>{userEmail || "Project member"}</small></div>
            <span className="profile-menu">···</span>
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> <strong>{activePage === "Workspace" ? "My workspace" : activePage}</strong></div>
          <div className="topbar-right">
            <div className="system-status"><span /> {backendOnline ? "AI model active" : "Demo workspace"}</div>
            <div className="top-avatar">{userInitials}</div>
            <button className="logout-button" onClick={handleLogout}>Log out</button>
          </div>
        </header>

        <div className="page-content">
          {loadingData && <div className="loading-overlay"><div className="loading-spinner" /><span>Loading inspections...</span></div>}
          {renderPage()}
          <footer className="page-footer">
            <span>© 2026 InfraScan · Infrastructure intelligence workspace</span>
            <span className="footer-note">● {backendOnline ? "Backend connected" : "Frontend demo mode"}</span>
          </footer>
        </div>
      </main>

      {/* ── Upload Modal ────────────────────────── */}
      {showUpload && (
        <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setShowUpload(false); }}>
          <div className="upload-modal" role="dialog" aria-modal="true" aria-labelledby="upload-title">
            {submitting && (
              <div className="loading-overlay">
                <div className="loading-spinner" />
                <span>Analyzing image with AI... This may take a moment.</span>
              </div>
            )}
            <div className="modal-header">
              <div>
                <div className="eyebrow"><span /> NEW RECORD</div>
                <h2 id="upload-title">Start an inspection</h2>
                <p>Add structure details and an image for AI crack analysis.</p>
              </div>
              <button className="close-button" aria-label="Close dialog" onClick={() => setShowUpload(false)}>×</button>
            </div>

            <form onSubmit={handleCreateInspection}>
              <label htmlFor="structureName">Structure name *</label>
              <input id="structureName" value={structureName} onChange={(e) => setStructureName(e.target.value)} placeholder="e.g. North Bridge" />

              <label htmlFor="structureType">Structure type</label>
              <select id="structureType" value={structureType} onChange={(e) => setStructureType(e.target.value)}>
                <option>Building</option><option>Bridge</option><option>Road</option><option>Other</option>
              </select>

              <label htmlFor="location">Location</label>
              <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Bengaluru" />

              <LocationPicker onLocationSelect={(loc) => { setLocation(loc.location); setSelectedCoords({ lat: loc.lat, lon: loc.lon }); }} />

              <label>Inspection image *</label>
              <button type="button" className="drop-zone" onClick={() => fileInput.current?.click()}>
                <span className="upload-symbol">↑</span>
                <strong>{selectedImage ? selectedImage.name : "Choose an image to upload"}</strong>
                <small>JPG, PNG, or WEBP · The image will be analyzed by AI for cracks</small>
              </button>
              <input ref={fileInput} className="hidden-input" type="file" accept="image/*" onChange={handleFileChange} />

              {formError && <p className="form-message">{formError}</p>}
              <p className="modal-disclaimer">{backendOnline ? "The image will be sent to the AI model for crack detection analysis." : "Backend offline — image will be recorded but not analyzed."}</p>

              <div className="modal-actions">
                <button type="button" className="secondary-button" onClick={() => setShowUpload(false)}>Cancel</button>
                <button type="submit" className="primary-button" disabled={submitting}>{submitting ? "Analyzing..." : "Create inspection →"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ icon, color, label, value, detail }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${color}`}>{icon}</div>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </article>
  );
}

function DetailCard({ icon, label, title, description }) {
  return (
    <article className="detail-card">
      <span className="detail-icon">{icon}</span>
      <div>
        <small>{label}</small>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </article>
  );
}

export default App;
