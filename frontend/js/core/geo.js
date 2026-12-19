/* GeoKit — shared Leaflet helpers: offline vector "Dark Canvas" basemap, key-less tile styles, labels, terminator. */
(function () {
  'use strict';
  const WORLD = window.AETHER_WORLD || { type: 'FeatureCollection', features: [] };
  const PLACES = window.AETHER_PLACES || [];
  const byA2 = {}; const byA3 = {};
  WORLD.features.forEach((f) => { if (f.properties.a2) byA2[f.properties.a2] = f; if (f.properties.a3) byA3[f.properties.a3] = f; });

  const BASES = {
    dark: { name: 'Dark Canvas', note: 'Offline vector world + darkened street detail when online', offline: true },
    'dark-streets': { name: 'Dark Streets', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', filter: true, max: 19, attr: '© OpenStreetMap contributors' },
    'carto-dark': { name: 'Midnight (CARTO)', url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', sub: 'abcd', max: 20, attr: '© OpenStreetMap © CARTO' },
    voyager: { name: 'Voyager (CARTO)', url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', sub: 'abcd', max: 20, attr: '© OpenStreetMap © CARTO' },
    osm: { name: 'OpenStreetMap', url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', max: 19, attr: '© OpenStreetMap contributors' },
    satellite: { name: 'Satellite (Esri)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', max: 19, attr: 'Imagery © Esri, Maxar, Earthstar Geographics' },
    hybrid: { name: 'Hybrid (Esri)', url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', overlay: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', max: 19, attr: 'Imagery © Esri' },
    topo: { name: 'Topographic', url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', sub: 'abc', max: 17, attr: '© OpenStreetMap, SRTM | © OpenTopoMap (CC-BY-SA)' },
  };

  function graticule(step = 15) {
    const lines = [];
    for (let lat = -75; lat <= 75; lat += step) lines.push([[lat, -180], [lat, 180]]);
    for (let lon = -180; lon <= 180; lon += step) lines.push([[-85, lon], [85, lon]]);
    return lines;
  }

  /** Vector base: countries + graticule rendered on canvas, fully offline. */
  function vectorBase(map, { fill = '#1a1f2b', stroke = '#363f55', ocean = '#07090e', interactive = false } = {}) {
    const light = document.documentElement.dataset.theme === 'light';
    if (!map.getPane('basePane')) { map.createPane('basePane'); map.getPane('basePane').style.zIndex = 150; map.getPane('basePane').style.pointerEvents = 'none'; }
    const renderer = L.canvas({ padding: 0.15, pane: 'basePane' });
    const grp = L.layerGroup();
    L.polyline(graticule(), { color: light ? '#c9ced8' : '#121722', weight: 0.8, interactive: false, renderer, pane: 'basePane' }).addTo(grp);
    L.geoJSON(WORLD, { renderer, interactive, pane: 'basePane', style: () => ({ color: light ? '#b5bcc9' : stroke, weight: 0.7, fillColor: light ? '#f4f5f7' : fill, fillOpacity: 1 }) }).addTo(grp);
    grp._ocean = light ? '#c8d7e8' : ocean;
    return grp;
  }

  /** Zoom-aware label layer (countries + Natural Earth populated places). */
  function labelLayer(map, { countries = true, cities = true, max = 140 } = {}) {
    const grp = L.layerGroup();
    const draw = () => {
      if (!map.hasLayer(grp)) return;
      grp.clearLayers();
      const z = map.getZoom(); const b = map.getBounds().pad(0.05); let n = 0;
      const placed = [];
      const fits = (lat, lon, text, fs) => { const p = map.latLngToContainerPoint([lat, lon]); const w = text.length * fs * 0.74 + 8, hh = fs + 6; const r = [p.x - w / 2, p.y - hh / 2, p.x + w / 2, p.y + hh / 2]; if (placed.some((q) => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]))) return false; placed.push(r); return true; };
      if (cities && z >= 3) {
        const rankMax = z <= 3 ? 1 : z <= 4 ? 3 : z <= 5 ? 5 : z <= 6 ? 7 : 10;
        for (const [name, , lat, lon, , rank, cap] of PLACES) {
          if (rank > rankMax && !(cap && z >= 4)) continue;
          if (!b.contains([lat, lon]) || !fits(lat, lon + 0.0001, name, 11)) continue;
          grp.addLayer(L.marker([lat, lon], { interactive: false, icon: L.divIcon({ className: 'map-label' + (cap ? ' cap' : ''), html: `<span style="display:inline-block;width:4px;height:4px;border-radius:50%;background:#cbd5e1;margin-right:4px;vertical-align:middle"></span>${esc(name)}`, iconSize: null, iconAnchor: [3, 6] }) }));
          if (++n > max) break;
        }
      }
      if (countries && z >= 2 && z <= 7) {
        WORLD.features.slice().sort((a, b2) => (a.properties.lr || 9) - (b2.properties.lr || 9)).forEach((f) => { const p = f.properties; if (p.lx == null || (p.lr || 9) > z + 0.6) return; if (!b.contains([p.ly, p.lx])) return; if (!fits(p.ly, p.lx, p.n, 10)) return; grp.addLayer(L.marker([p.ly, p.lx], { interactive: false, icon: L.divIcon({ className: 'map-label country', html: esc(p.n), iconSize: null }) })); });
      }
    };
    map.on('moveend zoomend', debounce(draw, 80));
    grp.on('add', () => setTimeout(draw, 0));
    grp.redraw = draw;
    return grp;
  }

  function tileLayer(key) {
    const b = BASES[key]; if (!b || !b.url) return null;
    const layer = L.tileLayer(b.url, { subdomains: b.sub || 'abc', maxZoom: b.max || 19, attribution: b.attr, crossOrigin: false, detectRetina: true, className: b.filter ? 'dark-filter-tiles' : '' });
    if (b.overlay) { const g = L.layerGroup([layer, L.tileLayer(b.overlay, { maxZoom: b.max || 19 })]); return g; }
    return layer;
  }

  /**
   * createMap(el, {base, labels, worldCopyJump, minZoom, center, zoom}) → map with .setBase(key)
   */
  function createMap(el, o = {}) {
    const map = L.map(el, { zoomControl: false, worldCopyJump: true, minZoom: o.minZoom ?? 2, maxZoom: 19, preferCanvas: true, attributionControl: true, zoomSnap: 0.5, ...o.leaflet });
    map.setView(o.center || [20, 10], o.zoom ?? 2.5);
    if (o.zoomControl !== false) L.control.zoom({ position: 'bottomright' }).addTo(map);
    if (o.scale !== false) L.control.scale({ position: 'bottomleft', imperial: Store.get('units.distance') === 'mi', metric: Store.get('units.distance') !== 'mi' }).addTo(map);
    map.attributionControl.setPrefix('');
    let baseLayers = []; let streetLayer = null; let current = null;
    const labels = labelLayer(map, o.labelOpts);
    const syncStreets = () => {
      if (current !== 'dark') return;
      const want = map.getZoom() >= 6 && Net.online();
      if (want && !map.hasLayer(streetLayer)) streetLayer.addTo(map);
      if (!want && streetLayer && map.hasLayer(streetLayer)) map.removeLayer(streetLayer);
    };
    map.setBase = (key) => {
      if (!BASES[key]) key = 'dark';
      baseLayers.forEach((l) => map.removeLayer(l)); baseLayers = [];
      if (streetLayer) { map.removeLayer(streetLayer); }
      current = key;
      const tilePane = map.getPane('tilePane');
      tilePane.classList.toggle('dark-filter', !!BASES[key].filter || key === 'dark');
      if (key === 'dark') {
        const v = vectorBase(map); v.addTo(map); baseLayers.push(v); el.style.background = v._ocean;
        streetLayer = streetLayer || L.tileLayer(BASES['dark-streets'].url, { maxZoom: 19, attribution: BASES['dark-streets'].attr, detectRetina: true, opacity: 0.92 });
        syncStreets();
      } else {
        const t = tileLayer(key); t.addTo(map); baseLayers.push(t); el.style.background = '';
        t.on && t.on('tileerror', throttle(() => { if (!Net.online()) return; Bus.emit('map:tileerror', key); }, 10000));
      }
      if (o.labels !== false && (key === 'dark' || key === 'satellite')) { if (!map.hasLayer(labels)) labels.addTo(map); labels.redraw(); } else if (map.hasLayer(labels)) map.removeLayer(labels);
      baseLayers.forEach((l) => l.bringToBack && l.bringToBack());
      map.fire('basechange', { key });
    };
    map.on('zoomend', syncStreets);
    Bus.on('theme', () => { if (current === 'dark') map.setBase('dark'); });
    map.currentBase = () => current;
    map.setBase(o.base || Store.get('maps.base') || 'dark');
    return map;
  }

  function terminatorLayer() {
    const poly = L.polygon(Geo.terminator(), { stroke: false, fillColor: '#000', fillOpacity: 0.32, interactive: false });
    poly.refresh = () => poly.setLatLngs(Geo.terminator());
    return poly;
  }

  function countryBounds(a2) { const f = byA2[a2]; if (!f) return null; return L.geoJSON(f).getBounds(); }
  function countryAt(lat, lon) {
    const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi)) c = !c; } return c; };
    const pt = [lon, lat];
    for (const f of WORLD.features) {
      const g = f.geometry; const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
      for (const p of polys) if (inRing(pt, p[0]) && !p.slice(1).some((h) => inRing(pt, h))) return f.properties;
    }
    return null;
  }

  window.GeoKit = { BASES, WORLD, PLACES, byA2, byA3, createMap, vectorBase, labelLayer, tileLayer, terminatorLayer, countryBounds, countryAt };
})();
