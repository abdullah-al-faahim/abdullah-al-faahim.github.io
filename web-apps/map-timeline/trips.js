/* Map timeline: reads travel files in the browser and turns them into trips.
   A trip is { pts: [[lon, lat], ...], km, day: "2026-10-17", t: ms, mode }. Nothing here is sent anywhere. */
(() => {
  "use strict";
  const MT = (window.MT = window.MT || {});
  const R = 6371.0088, rad = Math.PI / 180;

  const dist = (a, b) => {
    const s = Math.sin(((b[1] - a[1]) * rad) / 2), c = Math.sin(((b[0] - a[0]) * rad) / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * c * c)));
  };
  const length = (pts) => pts.reduce((sum, p, i) => sum + (i ? dist(pts[i - 1], p) : 0), 0);

  /* "23.81°, 90.41°", "geo:23.81,90.41", { latLng }, { latitudeE7, longitudeE7 } or { latE7, lngE7 } -> [lon, lat] */
  function point(v) {
    if (!v) return null;
    let lat, lon;
    if (typeof v === "string") [lat, lon] = (v.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    else if (v.latLng || v.point) return point(v.latLng || v.point);
    else { lat = (v.latitudeE7 ?? v.latE7) / 1e7; lon = (v.longitudeE7 ?? v.lngE7) / 1e7; }
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && (lat || lon) ? [lon, lat] : null;
  }

  /* The calendar day where the phone was: the text of the time already holds the local day unless it is in UTC */
  function day(text, ms) {
    if (typeof text === "string" && /[+-]\d\d:?\d\d$/.test(text)) return text.slice(0, 10);
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const MODES = [["plane", /fly|plane|air/i], ["train", /train|subway|tram|rail|metro/i], ["bus", /bus/i], ["boat", /ferry|boat|sail/i],
    ["bike", /cycling|bicycle/i], ["motorbike", /motorc|motorb|scooter/i], ["walk", /walk|foot|run|hik/i]];
  const mode = (t) => (MODES.find(([, re]) => re.test(t || "")) || ["car"])[0];

  /* Drops points that would need an impossible speed, and doubles */
  function clean(raw) {
    const out = [];
    for (const p of raw) {
      const last = out[out.length - 1];
      if (last) {
        const d = dist(last, p);
        if (d < 0.004) continue;
        if (p[2] && last[2] && d > 3 && d / Math.max((p[2] - last[2]) / 36e5, 1 / 3600) > 1200) continue;
      }
      out.push(p);
    }
    return out;
  }

  function trip(raw, type, start, t, km) {
    const pts = clean(raw);
    if (pts.length < 2) return null;
    const own = length(pts);
    return { pts: pts.map((p) => [p[0], p[1]]), km: km > 0 && km < own * 3 + 1 ? km : own, day: day(start, t), t, mode: typeof type === "string" && MODES.some(([m]) => m === type) ? type : mode(type) };
  }

  /* A run of timed points without trips marked in it: a new trip starts after a stop of 12 minutes or a gap of an hour */
  function split(points, type) {
    const out = [];
    let run = [], still = 0;
    const close = () => { const x = run.length > 1 && trip(run, type, run[0][3], run[0][2]); if (x && x.km > 0.1) out.push(x); run = []; still = 0; };
    for (const p of points) {
      const last = run[run.length - 1];
      if (last) {
        const gap = p[2] - last[2];
        if (gap > 36e5) close();
        else if (dist(last, p) < 0.06) { still += gap; last[2] = p[2]; if (still > 72e4) { close(); run = [p]; } continue; }
        else still = 0;
      }
      run.push([...p]);
    }
    close();
    return out;
  }

  const within = (path, a, b) => {   // the points of a sorted path between two times
    let lo = 0, hi = path.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (path[m][2] < a) lo = m + 1; else hi = m; }
    const out = [];
    for (; lo < path.length && path[lo][2] <= b; lo++) out.push(path[lo]);
    return out;
  };

  /* Google Timeline from the phone: Android ({ semanticSegments }) and iPhone (a plain list) */
  function phone(segments, profile) {
    const path = [], acts = [], spots = [];
    for (const s of segments) {
      const a = Date.parse(s.startTime), b = Date.parse(s.endTime);
      for (const q of s.timelinePath || []) {
        const p = point(q.point), t = q.time ? Date.parse(q.time) : a + 6e4 * Number(q.durationMinutesOffsetFromStartTime || 0);
        if (p && t) path.push([p[0], p[1], t, q.time || s.startTime]);
      }
      if (s.activity) {
        const c = s.activity.topCandidate || {};
        acts.push({ a, b, start: s.startTime, from: point(s.activity.start), to: point(s.activity.end), km: Number(s.activity.distanceMeters) / 1000, type: c.type });
      }
      if (s.visit) {
        const c = s.visit.topCandidate || {}, p = point(c.placeLocation);
        if (p) spots.push({ p, type: c.semanticType || "", ms: b - a });
      }
    }
    for (const f of (profile && profile.frequentPlaces) || []) { const p = point(f.placeLocation); if (p && f.label) spots.push({ p, type: f.label, ms: 1e12 }); }
    path.sort((x, y) => x[2] - y[2]);
    const trips = acts.length
      ? acts.map((x) => trip([x.from && [...x.from, x.a], ...within(path, x.a, x.b), x.to && [...x.to, x.b]].filter(Boolean), x.type, x.start, x.a, x.km))
      : split(path);
    return { trips: trips.filter(Boolean), spots };
  }

  /* The older Google Takeout: monthly "Semantic Location History" files */
  function takeout(objects) {
    const trips = [], spots = [];
    for (const o of objects) {
      const s = o.activitySegment, v = o.placeVisit;
      if (s && s.duration) {
        const start = s.duration.startTimestamp || new Date(Number(s.duration.startTimestampMs)).toISOString(), t = Date.parse(start);
        const mid = (s.simplifiedRawPath && s.simplifiedRawPath.points) || (s.waypointPath && s.waypointPath.waypoints) || [];
        const x = trip([s.startLocation, ...mid, s.endLocation].map(point).filter(Boolean), s.activityType, start, t, s.distance / 1000);
        if (x) trips.push(x);
      } else if (v && v.location && point(v.location)) {
        const d = v.duration || {};
        spots.push({ p: point(v.location), type: v.location.semanticType || "", ms: Date.parse(d.endTimestamp) - Date.parse(d.startTimestamp) || 0 });
      }
    }
    return { trips, spots };
  }

  /* Records.json: every raw point the phone sent */
  function records(list) {
    const pts = [];
    for (const l of list) {
      const p = l.accuracy > 200 ? null : point(l), t = l.timestamp ? Date.parse(l.timestamp) : Number(l.timestampMs);
      if (p && t) pts.push([p[0], p[1], t, l.timestamp]);
    }
    return { trips: split(pts.sort((a, b) => a[2] - b[2])), spots: [] };
  }

  function json(text) {
    const d = JSON.parse(text);
    if (Array.isArray(d)) return phone(d);
    if (d.semanticSegments) return phone(d.semanticSegments, d.userLocationProfile);
    if (d.timelineObjects) return takeout(d.timelineObjects);
    if (d.locations) return records(d.locations);
    return { trips: [], spots: [] };
  }

  /* GPX and KML, from watches, cameras, hiking apps and Google Earth */
  function xml(text, name) {
    const doc = new DOMParser().parseFromString(text, "text/xml"), all = (el, tag) => [...el.getElementsByTagNameNS("*", tag)];
    const trips = [], today = Date.now();
    const add = (raw, type) => { const t = (raw[0] && raw[0][2]) || today, x = trip(raw, type, raw[0] && raw[0][3], t); if (x) trips.push(x); };
    const kid = (el, tag) => { const k = all(el, tag)[0]; return k ? k.textContent.trim() : ""; };
    for (const line of [...all(doc, "trkseg"), ...all(doc, "rte")]) {
      const type = line.parentNode.localName === "trk" ? kid(line.parentNode, "type") : "";
      add([...all(line, "trkpt"), ...all(line, "rtept")].map((e) => [Number(e.getAttribute("lon")), Number(e.getAttribute("lat")), Date.parse(kid(e, "time")) || 0, kid(e, "time")]), type);
    }
    for (const line of all(doc, "LineString")) add(kid(line, "coordinates").split(/\s+/).map((c) => c.split(",").map(Number)).filter((c) => c.length > 1).map((c) => [c[0], c[1], 0]), name);
    for (const line of all(doc, "Track")) {
      const when = all(line, "when").map((w) => w.textContent.trim());
      add(all(line, "coord").map((c, i) => { const [x, y] = c.textContent.trim().split(/\s+/).map(Number); return [x, y, Date.parse(when[i]) || 0, when[i]]; }), name);
    }
    return { trips, spots: [] };
  }

  /* The files inside a .zip, with the browser's own decompressor */
  async function unzip(buf) {
    const v = new DataView(buf), out = [];
    let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return out;
    let p = v.getUint32(e + 16, true);
    for (let n = v.getUint16(e + 10, true); n--;) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), len = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(new Uint8Array(buf, p + 46, len));
      p += 46 + len + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      if (!/\.(json|gpx|kml)$/i.test(name) || /settings|tombstones|edits|labelled|saved places|reviews/i.test(name)) continue;
      const data = new Blob([new Uint8Array(buf, at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), size)]);
      out.push([name, await (how ? new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))) : new Response(data)).text()]);
    }
    return out;
  }

  async function read(files) {
    const parts = [];
    for (const f of files) {
      if (/\.(zip|kmz)$/i.test(f.name)) parts.push(...(await unzip(await f.arrayBuffer())));
      else parts.push([f.name, await f.text()]);
    }
    if (parts.some(([n]) => /semantic/i.test(n))) parts.splice(0, parts.length, ...parts.filter(([n]) => !/records\.json$/i.test(n)));   // the same trips twice
    const all = { trips: [], spots: [] };
    for (const [name, text] of parts) {
      let r = null;
      try { r = /^\s*</.test(text) ? xml(text, name) : json(text); } catch { continue; }
      for (const x of r.trips) all.trips.push(x);
      for (const x of r.spots) all.spots.push(x);
    }
    all.trips.sort((a, b) => a.t - b.t);
    return all;
  }

  /* ---------- Home and work ---------- */

  /* The places to hide: the ones Google marks as home and work, then the ones where trips start and end most often */
  function privateSpots(journey) {
    const marked = journey.spots.filter((s) => /home|work/i.test(s.type));
    const groups = [];
    const put = (p, w) => { const g = groups.find((x) => dist(x.p, p) < 0.35); if (g) g.w += w; else if (groups.length < 3000) groups.push({ p, w }); };
    marked.forEach((s) => put(s.p, 1e6));
    journey.trips.forEach((t) => { put(t.pts[0], 1); put(t.pts[t.pts.length - 1], 1); });
    const sure = groups.filter((g) => g.w >= 1e6).length;
    return groups.filter((g) => g.w > 2).sort((a, b) => b.w - a.w).slice(0, Math.max(2, Math.min(6, sure))).map((g) => g.p);
  }

  /* Cuts the start and end of each trip near a hidden place. The circle is moved off centre, so its middle gives nothing away. */
  function hide(trips, spots, km) {
    const circles = spots.map(([x, y]) => {
      const turn = ((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1) * Math.PI * 2, off = (km * 0.45) / 111.2;
      return [x + (Math.cos(turn) * off) / Math.cos(y * rad), y + Math.sin(turn) * off];
    });
    const near = (p) => circles.some((c) => dist(c, p) < km);
    return trips.map((t) => {
      let a = 0, b = t.pts.length - 1;
      while (a < b && near(t.pts[a])) a++;
      while (b > a && near(t.pts[b])) b--;
      return a === 0 && b === t.pts.length - 1 ? t : b - a < 1 ? null : { ...t, pts: t.pts.slice(a, b + 1) };
    }).filter(Boolean);
  }

  function pick(journey, s) {
    let trips = journey.trips.filter((t) => (!s.from || t.day >= s.from) && (!s.to || t.day <= s.to) && !(s.skip || []).includes(t.mode) && (journey.stops || t.km >= s.minKm));
    if (!journey.stops) trips = join(trips, own(journey, s));
    if (s.hide && !journey.stops) trips = hide(trips, journey.hidden || (journey.hidden = privateSpots(journey)), s.radius);
    return trips;
  }

  /* Places the visitor added to a file or a sample: { name, lon, lat, mode, day, km }. Without a mode a place is only a pin.
     One whose day falls inside the file follows the date filter, like the trips around it. */
  function own(journey, s) {
    const [a, z] = journey.span || [];
    return (journey.places || []).map((p, i) => ({ ...p, i })).filter((p) => !p.mode || !p.day || !a || p.day < a || p.day > z || ((!s.from || p.day >= s.from) && (!s.to || p.day <= s.to)));
  }

  /* A place with a mode becomes a trip: from wherever the journey was by then, to that place. Without a day it goes last. */
  function join(trips, places) {
    const out = [...trips];
    for (const p of [...places.filter((x) => x.day), ...places.filter((x) => !x.day)]) {
      if (!p.mode) continue;
      let k = out.length;
      if (p.day) { k = 0; out.forEach((t, j) => { if (t.day <= p.day) k = j + 1; }); }
      const back = places[places.findIndex((x) => x.i === p.i) - 1], from = out[k - 1] ? out[k - 1].pts[out[k - 1].pts.length - 1] : out[k] ? out[k].pts[0] : back && [back.lon, back.lat], to = [p.lon, p.lat];
      if (!from || dist(from, to) < 0.02) continue;
      out.splice(k, 0, { pts: leg(from, to, p.mode, p.i), km: Number(p.km) || dist(from, to), day: p.day || "", t: 0, mode: p.mode, to: p.name, place: p.i });
    }
    return out;
  }

  /* ---------- Routes made by hand, and the samples ---------- */

  /* A smooth line between two places; i sets the side it bends to */
  function leg(a, b, mode, i) {
    const dx = b[0] - a[0], dy = b[1] - a[1], n = 48, pts = [], far = mode === "plane" || mode === "boat";
    const bend = { plane: 0.2, boat: 0.1, train: 0.05 }[mode] ?? 0.07, side = mode === "plane" ? (dx < 0 ? -1 : 1) : i % 2 ? 1 : -1;
    for (let k = 0; k <= n; k++) {
      const f = k / n, off = Math.sin(f * Math.PI) * bend * side + (far ? 0 : Math.sin(f * Math.PI * 5 + i) * Math.sin(f * Math.PI) * 0.018);
      pts.push([a[0] + dx * f - dy * off, a[1] + dy * f + dx * off]);
    }
    return pts;
  }

  /* stops: [{ name, lon, lat, mode, day, km }]; mode is how you reach the stop from the one before */
  function byHand(stops) {
    const trips = [];
    stops.forEach((b, i) => {
      if (!i) return;
      const a = stops[i - 1];
      trips.push({ pts: leg([a.lon, a.lat], [b.lon, b.lat], b.mode, i), km: Number(b.km) || dist([a.lon, a.lat], [b.lon, b.lat]), day: b.day || a.day || "", t: i, mode: b.mode || "car", from: a.name, to: b.name });
    });
    return { trips, spots: [], stops };
  }

  function sample(d) {   // data/sample-city.json: paths as steps of 1/100000 degree
    const paths = d.paths.map((f) => { const out = []; for (let i = 0, x = 0, y = 0; i < f.length; i += 2) out.push([(x += f[i]) / 1e5, (y += f[i + 1]) / 1e5]); return out; });
    return { spots: [], trips: d.trips.map(([p, dd, h, m]) => ({ pts: paths[p], km: m / 1000, day: dd, t: Date.parse(dd) + h * 36e5, mode: "car" })) };
  }

  MT.trips = { read, pick, own, byHand, sample, dist };
})();
