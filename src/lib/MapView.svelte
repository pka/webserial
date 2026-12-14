<script>
  import { Map, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
  import 'maplibre-gl/dist/maplibre-gl.css';
  import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

  // MapLibre looks for its worker next to its own module file, which doesn't exist once Vite
  // has bundled it. Serve the worker as a separate file and tell MapLibre where it is.
  setWorkerUrl(workerUrl);

  const STYLE_URL = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';
  /** Zoom used when flying to the first position. */
  const POSITION_ZOOM = 15;
  /** Earth's equatorial circumference in metres; MapLibre's world is 512 px wide at zoom 0. */
  const EARTH_CIRCUMFERENCE = 40075016.686;

  /**
   * Accuracy circle radius in pixels at zoom 0, for a radius in metres at a latitude.
   * The layer doubles it per zoom level, so the circle keeps its size on the ground.
   * @param {number} metres @param {number} lat
   */
  function radiusAtZoom0(metres, lat) {
    return (metres * 512) / (EARTH_CIRCUMFERENCE * Math.cos((lat * Math.PI) / 180));
  }

  /** @typedef {{ lat: number, lon: number } | null} Position */
  /** @type {{ gnssPosition?: Position, rtcmPosition?: Position, gnssError?: number | null }} */
  let { gnssPosition = null, rtcmPosition = null, gnssError = null } = $props();

  /** @type {'gnss' | 'rtcm'} */
  let source = $state('gnss');
  let position = $derived(source === 'gnss' ? gnssPosition : rtcmPosition);
  /** Horizontal 1-sigma error in metres (GNSS only), rounded to 1 cm to skip insignificant updates. */
  let error = $derived(
    source === 'gnss' && typeof gnssError === 'number' && Number.isFinite(gnssError) && gnssError > 0
      ? Math.round(gnssError * 100) / 100
      : 0
  );

  /** @type {HTMLDivElement} */
  let container;
  /** @type {Map | null} */
  let map = $state.raw(null);
  let loaded = $state(false);

  /** @type {import('geojson').FeatureCollection} */
  const EMPTY = { type: 'FeatureCollection', features: [] };

  $effect(() => {
    const m = new Map({
      container,
      style: STYLE_URL,
      center: [0, 0],
      zoom: 1,
    });
    m.addControl(new NavigationControl(), 'top-right');
    m.addControl(new ScaleControl(), 'bottom-left');

    // A new flyTo interrupts the running one and fires 'moveend' right away, so the target zoom
    // is only dropped once it's reached, or when the user starts moving the map.
    m.on('moveend', () => {
      if (targetZoom !== null && Math.abs(m.getZoom() - targetZoom) < 0.01) targetZoom = null;
    });
    m.on('movestart', (e) => {
      if (e.originalEvent) targetZoom = null;
    });

    m.on('load', () => {
      m.addSource('position', { type: 'geojson', data: EMPTY });
      // Estimated horizontal error (1 sigma), true to scale on the ground.
      m.addLayer({
        id: 'position-accuracy',
        type: 'circle',
        source: 'position',
        paint: {
          'circle-radius': [
            'interpolate', ['exponential', 2], ['zoom'],
            0, ['coalesce', ['get', 'r0'], 0],
            24, ['*', ['coalesce', ['get', 'r0'], 0], 2 ** 24],
          ],
          'circle-color': '#B42222',
          'circle-opacity': 0.15,
          'circle-stroke-width': 1,
          'circle-stroke-color': '#B42222',
          'circle-stroke-opacity': 0.6,
          'circle-pitch-alignment': 'map',
        },
      });
      m.addLayer({
        id: 'position',
        type: 'circle',
        source: 'position',
        paint: {
          'circle-radius': 6,
          'circle-color': '#B42222',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#ffffff',
        },
      });
      loaded = true;
    });
    map = m;

    // The map only follows window resizes by itself; it also needs to adapt when it
    // becomes visible (tab switch) or its column changes size.
    const observer = new ResizeObserver(() => m.resize());
    observer.observe(container);

    return () => {
      observer.disconnect();
      m.remove();
      map = null;
      loaded = false;
    };
  });

  /** Last position shown, to skip the frequent updates that don't move it. */
  let shown = '';
  /** Source of the last position shown; switching source flies to the new one like a first fix. */
  let shownSource = '';
  let shownError = 0;
  /**
   * Zoom of a first-fix fly that hasn't finished yet. Updates arriving meanwhile (GNSS sends one
   * per second) keep aiming for it, instead of freezing the zoom halfway through the animation.
   * @type {number | null}
   */
  let targetZoom = null;

  $effect(() => {
    if (!map || !loaded) return;
    const layerSource = /** @type {import('maplibre-gl').GeoJSONSource} */ (map.getSource('position'));
    const lat = position?.lat;
    const lon = position?.lon;
    const valid = typeof lat === 'number' && typeof lon === 'number' && Number.isFinite(lat) && Number.isFinite(lon);

    if (!valid) {
      if (shown) layerSource.setData(EMPTY);
      shown = '';
      return;
    }

    const key = `${lat.toFixed(8)},${lon.toFixed(8)}`;
    const moved = key !== shown || source !== shownSource;
    if (!moved && error === shownError) return;
    const first = !shown || source !== shownSource;
    shown = key;
    shownSource = source;
    shownError = error;

    layerSource.setData({
      type: 'Feature',
      properties: { r0: error ? radiusAtZoom0(error, lat) : 0 },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    });
    // A changed error estimate only resizes the circle; the map moves only for a new position.
    if (!moved) return;
    if (first) targetZoom = Math.max(map.getZoom(), POSITION_ZOOM);
    map.flyTo({ center: [lon, lat], zoom: targetZoom ?? map.getZoom(), speed: 1.2 });
  });
</script>

<div class="map">
  <div class="canvas" bind:this={container}></div>
  <label class="source">
    Source
    <select bind:value={source}>
      <option value="gnss">GNSS</option>
      <option value="rtcm">RTCM</option>
    </select>
    {#if !position}<span class="none">no data</span>{/if}
  </label>
</div>

<style>
  .map {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .canvas {
    position: absolute;
    inset: 0;
  }

  .source {
    position: absolute;
    top: 10px;
    left: 10px;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 8px;
    border-radius: 4px;
    background: var(--panel);
    border: 1px solid var(--border);
    color: var(--muted);
    font-size: 12px;
  }

  .source select { padding: 2px 6px; font-size: 12px; }

  .none { font-style: italic; }
</style>
