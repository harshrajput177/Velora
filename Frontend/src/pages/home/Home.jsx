import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ProfileCard from "../../components/profile/ProfileCard";
import DateRequestModal from "../../components/dating/DateRequestModal";
import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import StoriesBar from "../../components/social/StoriesBar";
import LatestMomentsCarousel from "../../components/social/LatestMomentsCarousel";
import { fetchCompanions, createMatchApi, normalizeCompanion } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import confetti from "canvas-confetti";
import Media from "../../components/media/Media";
import { firstPhoto } from "../../utils/media";
import "./home.css";
import {
  FiShield, FiMapPin, FiLock, FiArrowRight, FiCheckCircle,
  FiSliders, FiRefreshCw, FiPhoneCall, FiHeart, FiStar, FiCheck,
  FiClock, FiNavigation
} from "react-icons/fi";

const occasions = [
  {
    id: "dinner",
    name: "Fine dining",
    sub: "Cafes & dinner dates",
    img: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "event",
    name: "Wedding plus-one",
    sub: "Parties & receptions",
    img: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "coffee",
    name: "Coffee & talk",
    sub: "Casual chill meetups",
    img: "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "movie",
    name: "Movie night",
    sub: "Cinema & popcorn",
    img: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "shopping",
    name: "Styling & shopping",
    sub: "Mall & outfit advice",
    img: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "travel",
    name: "Day trips",
    sub: "Weekend city explore",
    img: "https://images.unsplash.com/photo-1527631746610-bca00a040d60?auto=format&fit=crop&w=400&q=80"
  }
];

const areas = ["Gurgaon", "Delhi", "Noida", "Saket", "Hauz Khas", "Aerocity"];

const steps = [
  ["Pick your vibe", "Browse 100% ID-verified BF & GF profiles with transparent hourly rates and real reviews."],
  ["Book a public spot", "Choose the occasion, date, duration, and a comfortable cafe, mall, or event venue."],
  ["Meet stress-free", "Enjoy great company with automated 30-minute safety check-ins and 24/7 support."]
];

const safety = [
  "Every member is 18+ and government ID verified",
  "100% platonic companionship in public venues only",
  "Live 30-min check-ins with an instant SOS contact link",
  "Zero-tolerance policy: inappropriate conduct means instant removal"
];

const meetupHubs = [
  {
    id: "gurgaon",
    label: "Gurgaon",
    areaQuery: "Gurgaon",
    headline: "DLF CyberHub & Galleria",
    vibe: "Rooftop dining, artisan coffee & evening strolls",
    arrival: "20 min avg arrival",
    transit: "Rapid Metro Cyber City",
    venues: ["CyberHub Social", "Di Ghent Cafe", "Ambience Mall"]
  },
  {
    id: "south-delhi",
    label: "South Delhi",
    areaQuery: "Saket",
    headline: "Saket, Khan Market & Mehrauli",
    vibe: "Boutique cafes, sunlit courtyards & cinema",
    arrival: "25 min avg arrival",
    transit: "Malviya Nagar / Khan Market Metro",
    venues: ["Select Citywalk", "Blue Tokai Saket", "Olive Bar Mehrauli"]
  },
  {
    id: "noida",
    label: "Noida",
    areaQuery: "Noida",
    headline: "Sector 18 & DLF Mall of India",
    vibe: "Mall outings, dessert dates & casual catch-ups",
    arrival: "25 min avg arrival",
    transit: "Sector 18 Metro",
    venues: ["DLF Mall of India", "Gardens Galleria", "Theos Cafe"]
  },
  {
    id: "cp",
    label: "Central Delhi",
    areaQuery: "Delhi",
    headline: "Connaught Place & Janpath",
    vibe: "Classic heritage cafes, bookstores & walks",
    arrival: "20 min avg arrival",
    transit: "Rajiv Chowk Metro",
    venues: ["United Coffee House", "Cha Bar CP", "Khan Market"]
  },
  {
    id: "aerocity",
    label: "Aerocity",
    areaQuery: "Aerocity",
    headline: "Worldmark & Fine Dining",
    vibe: "Upscale lounges, business dinners & plus-ones",
    arrival: "30 min avg arrival",
    transit: "Delhi Aerocity Express",
    venues: ["Worldmark Plaza", "Kampai", "JW Marriott Lounge"]
  }
];

const Home = () => {
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket() || {};
  const navigate = useNavigate();
  const myId = user?.id || user?._id;

  const [companions, setCompanions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [gender, setGender] = useState("ALL");
  const [area, setArea] = useState("ALL");
  const [occasion, setOccasion] = useState("");
  const [onlyLive, setOnlyLive] = useState(false);
  const [sort, setSort] = useState("recommended");
  const [activeHubId, setActiveHubId] = useState("gurgaon");
  const [datePartner, setDatePartner] = useState(null);
  const [bookCompanion, setBookCompanion] = useState(null);
  const activeHub = meetupHubs.find((h) => h.id === activeHubId) || meetupHubs[0];

  const load = async () => {
    try {
      setApiError("");
      const { companions: list } = await fetchCompanions({ limit: 50 });
      setCompanions(myId ? list.filter((c) => String(c.userId || "") !== String(myId)) : list);
    } catch (err) {
      setApiError(err.message || "Unable to fetch companions.");
      setCompanions([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [myId]);

  useEffect(() => {
    if (!socket) return undefined;
    const onUpdate = (raw) => {
      const n = normalizeCompanion(raw);
      if (!n || (myId && String(n.userId || "") === String(myId))) return;
      setCompanions((prev) =>
        prev.some((c) => c.id === n.id || c._id === n._id)
          ? prev.map((c) => (c.id === n.id || c._id === n._id ? n : c))
          : [n, ...prev]
      );
    };
    const onDelete = ({ id }) => setCompanions((p) => p.filter((c) => c.id !== id && c._id !== id));
    socket.on("companion:updated", onUpdate);
    socket.on("companion:deleted", onDelete);
    return () => {
      socket.off("companion:updated", onUpdate);
      socket.off("companion:deleted", onDelete);
    };
  }, [socket, myId]);

  const handleLike = async (targetUserId) => {
    if (!isAuthenticated) return navigate("/login");
    const c = companions.find((x) => (x._id || x.id || x.userId) === targetUserId || x.userId === targetUserId);
    if (!c) return;
    try {
      await createMatchApi(c._id || c.id);
      try { confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } }); } catch (e) { /* ignore */ }
      toast.success(`Mutual match with ${c.firstName}! Chat unlocked in Messages.`);
    } catch (err) {
      toast.error(err.message || "Could not save match.");
    }
  };

  const list = useMemo(() => {
    const q = area.toLowerCase();
    const out = companions.filter((c) => {
      if (gender !== "ALL" && c.gender !== gender) return false;
      if (area !== "ALL" && !c.area?.toLowerCase().includes(q) && !c.city?.toLowerCase().includes(q)) return false;
      if (onlyLive && !c.availableNow) return false;
      return true;
    });
    if (sort === "rating") out.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    return out;
  }, [companions, gender, area, onlyLive, sort]);

  const liveCount = companions.filter((c) => c.availableNow).length;

  // Hero cards show real people only: the first three listings with a photo
  const deckCards = useMemo(
    () =>
      companions
        .map((c) => ({ c, img: firstPhoto(c.photos) }))
        .filter((x) => x.img)
        .slice(0, 3)
        .map(({ c, img }) => ({
          key: c.id || c._id,
          id: c.id || c._id,
          name: `${c.firstName || "Member"}${c.age ? `, ${c.age}` : ""}`,
          city: c.area || c.city || "",
          tag: c.occupation || (c.interests || [])[0] || "",
          price: c.hourlyRate ? `₹${Number(c.hourlyRate).toLocaleString("en-IN")}/hr` : "",
          rating: c.rating ? Number(c.rating).toFixed(1) : "",
          verified: Boolean(c.idProofVerified || c.isVerified || c.verified),
          img
        })),
    [companions]
  );
  const toList = () => document.getElementById("vl-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const onSearch = (e) => {
    e.preventDefault();
    if (occasion) return navigate(`/discover?activity=${occasion}`);
    toList();
  };
  const gate = (setter) => (p) => (isAuthenticated ? setter(p) : navigate("/login"));
  const reset = () => { setGender("ALL"); setArea("ALL"); setOnlyLive(false); };

  return (
    <div className="vl">
      {/* INSTAGRAM-STYLE 24H STORIES STRIP AT TOP */}
      <StoriesBar />

      {/* HERO: Unique White Editorial Layout + Interactive Fanned Card Deck */}
      <section className="vl-hero">
        <div className="vl-wrap vl-hero-grid">
          <div className="vl-hero-copy">
            <div className="vl-live vl-anim-1">
              <span className="vl-dot vl-dot-pulse" />
              {loading
                ? "Checking live availability…"
                : liveCount > 0
                ? `${liveCount} verified ${liveCount === 1 ? "companion" : "companions"} live in Delhi NCR`
                : "Verified companions across Delhi NCR"}
            </div>

            <h1 className="vl-anim-2">
              Find a verified BF&nbsp;or&nbsp;GF. <br />
              <span>Meet your perfect partner today.</span>
            </h1>

            <p className="vl-sub vl-anim-3">
              Need a partner for a wedding, coffee date, movie night or family function? Choose an ID-verified
              boyfriend or girlfriend, pick a time and meet in a safe public place. 100% platonic, pay at the
              meetup.
            </p>

            {/* Outing ticket: who + occasion + where */}
            <div className="vl-ticket vl-anim-4">
            <div className="vl-role-tabs" role="tablist" aria-label="Quick select companion">
              {[
                ["ALL", "Everyone"],
                ["FEMALE", "Girlfriend"],
                ["MALE", "Boyfriend"]
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={gender === val}
                  className={gender === val ? "on" : ""}
                  onClick={() => setGender(val)}
                >
                  {label}
                </button>
              ))}
            </div>

            <form className="vl-search" onSubmit={onSearch}>
              <label>
                <span>Occasion</span>
                <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                  <option value="">Any occasion</option>
                  {occasions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              <label>
                <span>Location</span>
                <select value={area} onChange={(e) => setArea(e.target.value)}>
                  <option value="ALL">All Delhi NCR</option>
                  {areas.map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <button type="submit" className="vl-btn">
                Find companions <FiArrowRight />
              </button>
            </form>
            </div>

            <ul className="vl-assure vl-anim-5">
              <li><FiShield /> Govt. ID verified</li>
              <li><FiMapPin /> Public venues only</li>
              <li><FiLock /> 100% Platonic & Private</li>
              {!isAuthenticated && (
                <li className="vl-assure-cta">
                  <Link to="/register">Join free</Link>
                </li>
              )}
            </ul>
          </div>

          {/* Right Side: Unique Fanned Companion Card Deck */}
          <div className="vl-deck-wrap vl-anim-media" aria-hidden="true">
            <div className="vl-deck">
              {deckCards.length > 0 ? (
                deckCards.map((card, idx) => (
                  <div
                    key={card.key}
                    className={`vl-deck-card vl-deck-${idx + 1}`}
                    onClick={() => navigate(`/companion/${card.id}`)}
                  >
                    <Media src={card.img} alt={card.name} loading="eager" />
                    <div className="vl-deck-top">
                      {card.verified && <span className="vl-deck-ver"><FiCheck size={11} /> Verified</span>}
                      {card.rating && <span className="vl-deck-rate"><FiStar size={11} /> {card.rating}</span>}
                    </div>
                    <div className="vl-deck-info">
                      <div className="vl-deck-row">
                        <strong>{card.name}</strong>
                        {card.price && <span className="vl-deck-price">{card.price}</span>}
                      </div>
                      <p>{[card.city, card.tag].filter(Boolean).join(" • ")}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="vl-deck-empty">
                  <ul>
                    <li><FiShield size={18} /> Every profile is ID-verified</li>
                    <li><FiMapPin size={18} /> Meet only in public places</li>
                    <li><FiLock size={18} /> 100% platonic, your terms</li>
                  </ul>
                  {!loading && <p>New companions are joining. Check back soon.</p>}
                </div>
              )}
            </div>

            <div className="vl-float-pill">
              <span className="vl-float-heart"><FiHeart /></span>
              <div>
                <strong>Zero Awkwardness</strong>
                <span>Clear rates • Instant booking</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* VISUAL OCCASION CARDS */}
      <section className="vl-wrap vl-occ-sec">
        <div className="vl-sec-inline">
          <div>
            <h3>Browse by occasion</h3>
            <p className="vl-occ-sub">Pick a vibe to explore matching companions</p>
          </div>
          <Link to="/discover" className="vl-occ-all">View all <FiArrowRight size={14} /></Link>
        </div>
        <div className="vl-occ-grid" aria-label="Browse by occasion">
          {occasions.map((o) => (
            <button
              key={o.id}
              type="button"
              className="vl-occ-card"
              onClick={() => navigate(`/discover?activity=${o.id}`)}
            >
              <img src={o.img} alt={o.name} loading="lazy" />
              <span className="vl-occ-arrow" aria-hidden="true">
                <FiArrowRight size={13} />
              </span>
              <div className="vl-occ-overlay">
                <strong>{o.name}</strong>
                <span>{o.sub}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* LISTING with Frosted White Sticky Filter Bar */}
      <section id="vl-list" className="vl-sec">
        <div className="vl-bar">
          <div className="vl-wrap vl-bar-in">
            <div className="vl-seg" role="tablist" aria-label="Companion type">
              {[["ALL", "All"], ["FEMALE", "Girlfriends"], ["MALE", "Boyfriends"]].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={gender === v}
                  className={gender === v ? "on" : ""}
                  onClick={() => setGender(v)}
                >
                  {l}
                </button>
              ))}
            </div>

            <select className="vl-select" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
              <option value="ALL">All areas</option>
              {areas.map((a) => <option key={a}>{a}</option>)}
            </select>

            <button
              type="button"
              className={`vl-toggle ${onlyLive ? "on" : ""}`}
              aria-pressed={onlyLive}
              onClick={() => setOnlyLive((v) => !v)}
            >
              <span className="vl-dot" /> Available now
            </button>

            <select className="vl-select vl-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="recommended">Recommended</option>
              <option value="rating">Top rated</option>
            </select>
          </div>
        </div>

        <div className="vl-wrap">
          <div className="vl-count">
            <div>
              <h2>Verified companions near you</h2>
              <p className="vl-count-sub">Real profiles, transparent hourly pricing, and instant chat on match</p>
            </div>
            <span className="vl-count-pill">
              {loading ? "Loading…" : `${list.length} ${list.length === 1 ? "profile" : "profiles"}`}
            </span>
          </div>

          {loading ? (
            <div className="vl-grid">
              {[1, 2, 3, 4].map((n) => <div key={n} className="vl-skel" />)}
            </div>
          ) : list.length ? (
            <div className="vl-grid">
              {list.map((c) => (
                <ProfileCard
                  key={c._id || c.id}
                  profile={c}
                  variant="default"
                  onLike={handleLike}
                  onOpenDateModal={gate(setDatePartner)}
                  onOpenBookModal={gate(setBookCompanion)}
                />
              ))}
            </div>
          ) : (
            <div className="vl-empty">
              <div className="vl-empty-ic"><FiSliders size={24} /></div>
              <h3>{apiError ? "Could not load companions" : "No companions match these filters"}</h3>
              <p>{apiError || (companions.length ? "Try another area or turn off “Available now”." : "No verified companions have joined yet.")}</p>
              <button
                type="button"
                className="vl-btn"
                onClick={() => (apiError || !companions.length ? (setLoading(true), load()) : reset())}
              >
                <FiRefreshCw size={15} /> {apiError || !companions.length ? "Try again" : "Clear filters"}
              </button>
            </div>
          )}

          <div className="vl-more">
            <Link to="/discover" className="vl-btn-outline">
              Browse all companions <FiArrowRight />
            </Link>
          </div>
        </div>
      </section>

      {/* LATEST MOMENTS HORIZONTAL CAROUSEL */}
      <LatestMomentsCarousel maxPosts={10} />

      {/* VERIFIED NCR HUBS & GOOD VIBES BENTO */}
      <section className="vl-wrap vl-sec">
        <div className="vl-hubs-shell">
          <div className="vl-hub-panel">
            <span className="vl-eyebrow">Delhi NCR Meetup Hubs</span>
            <h2 className="vl-h2">Safe public spots, effortless vibes</h2>
            <p className="vl-hub-lead">
              Every meetup takes place in vibrant, well-lit public venues. Pick a neighborhood to preview trusted spots and companions nearby.
            </p>

            <div className="vl-hub-pills" role="tablist" aria-label="Popular NCR neighborhoods">
              {meetupHubs.map((hub) => (
                <button
                  key={hub.id}
                  type="button"
                  role="tab"
                  aria-selected={activeHub.id === hub.id}
                  className={`vl-hub-pill ${activeHub.id === hub.id ? "is-active" : ""}`}
                  onClick={() => setActiveHubId(hub.id)}
                >
                  {hub.label}
                </button>
              ))}
            </div>

            <div className="vl-hub-card">
              <div className="vl-hub-card-top">
                <div>
                  <h3>{activeHub.headline}</h3>
                  <p>{activeHub.vibe}</p>
                </div>
                <span className="vl-hub-live">
                  <span className="vl-dot" /> Active Hub
                </span>
              </div>

              <div className="vl-hub-venues">
                {activeHub.venues.map((v) => (
                  <span key={v} className="vl-hub-venue">
                    <FiMapPin size={12} /> {v}
                  </span>
                ))}
              </div>

              <div className="vl-hub-meta">
                <span><FiClock size={13} /> {activeHub.arrival}</span>
                <span><FiNavigation size={13} /> {activeHub.transit}</span>
              </div>

              <button
                type="button"
                className="vl-btn vl-hub-cta"
                onClick={() => navigate(`/discover?area=${encodeURIComponent(activeHub.areaQuery)}`)}
              >
                Find companions in {activeHub.label} <FiArrowRight size={15} />
              </button>
            </div>
          </div>

          <div className="vl-hub-bento">
            <div className="vl-bento-card is-featured">
              <div className="vl-bento-ic"><FiShield size={20} /></div>
              <span className="vl-bento-tag">SafeTrack™ Active</span>
              <h3>100% Public Venues &amp; Live Check-Ins</h3>
              <p>
                Automated 30-minute safety check-ins and an instant SOS share link so every outing stays relaxed, respectful, and worry-free.
              </p>
            </div>

            <div className="vl-bento-card">
              <div className="vl-bento-ic"><FiCheckCircle size={19} /></div>
              <h3>Direct &amp; Transparent</h3>
              <p>
                Clear hourly rates shown upfront with zero hidden platform markups. Pay directly at your meetup.
              </p>
            </div>

            <div className="vl-bento-card">
              <div className="vl-bento-ic"><FiStar size={19} /></div>
              <h3>4.98★ Verified Community</h3>
              <p>
                Every member is 18+ government ID verified and reviewed by real clients across Delhi NCR.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="vl-sec vl-band">
        <div className="vl-wrap">
          <div className="vl-sec-head">
            <span className="vl-eyebrow">Simple 3-step booking</span>
            <h2 className="vl-h2">How meeting a companion works</h2>
          </div>
          <ol className="vl-steps">
            {steps.map(([t, d], i) => (
              <li key={t}>
                <b>0{i + 1}</b>
                <h4>{t}</h4>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SAFETY & PLATONIC PROMISE */}
      <section className="vl-wrap vl-sec">
        <div className="vl-safe">
          <div>
            <span className="vl-safe-ic"><FiShield size={22} /></span>
            <h2>Safe, respectful & strictly platonic</h2>
            <p>
              Velora is built for genuine social companionship—no awkward expectations, no hidden charges.
              Our safety team is reachable 24/7 during every booking.
            </p>
            <a href="#vl-list" className="vl-btn vl-btn-dark">
              <FiPhoneCall size={15} /> Find a companion
            </a>
          </div>
          <ul>
            {safety.map((s) => (
              <li key={s}>
                <FiCheckCircle size={18} />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <DateRequestModal show={!!datePartner} onHide={() => setDatePartner(null)} partner={datePartner} />
      <CompanionBookingModal show={!!bookCompanion} onHide={() => setBookCompanion(null)} companion={bookCompanion} />
    </div>
  );
};

export default Home;