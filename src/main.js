import maplibregl from "maplibre-gl"
import "maplibre-gl/dist/maplibre-gl.css"
import "./style.css"

const center = [105.856, 20.347]
const maptilerKey = import.meta.env.VITE_MAPTILER_KEY

const baseStyles = {
  street: { type: "url", value: "https://tiles.openfreemap.org/styles/liberty" },
  satellite: maptilerKey
    ? {
        type: "url",
        value: `https://api.maptiler.com/maps/satellite/style.json?key=${maptilerKey}`,
      }
    : {
        type: "inline",
        value: {
          version: 8,
          sources: {
            satellite: {
              type: "raster",
              tiles: [
                "https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
              ],
              tileSize: 256,
              attribution: "Tiles © Esri",
            },
          },
          layers: [
            {
              id: "satellite",
              type: "raster",
              source: "satellite",
            },
          ],
        },
      },
}

const chapter1Waypoints = [
  {
    title: "Điềm Xá - Nơi sinh Quốc sư Minh Không",
    coordinates: [105.856, 20.347],
  },
  { title: "Cố đô Hoa Lư", coordinates: [105.8736, 20.2531] },
  { title: "Quần thể Tràng An", coordinates: [105.89, 20.252] },
  { title: "Chùa Bái Đính", coordinates: [105.865, 20.268] },
  { title: "Tam Cốc - Bích Động", coordinates: [105.927, 20.215] },
  { title: "Hang Múa", coordinates: [105.9246, 20.2487] },
]

const chapter1Route = {
  type: "Feature",
  properties: { chapter: 1, title: "Chương 1 - Núi đá vôi Ninh Bình" },
  geometry: {
    type: "LineString",
    coordinates: chapter1Waypoints.map((w) => w.coordinates),
  },
}

function squarePolygon([lng, lat], size = 0.0012) {
  const d = size / 2
  return {
    type: "Polygon",
    coordinates: [
      [
        [lng - d, lat - d],
        [lng + d, lat - d],
        [lng + d, lat + d],
        [lng - d, lat + d],
        [lng - d, lat - d],
      ],
    ],
  }
}

function getFirstSymbolLayerId(map) {
  return (map.getStyle().layers || []).find((layer) => layer.type === "symbol")
    ?.id
}

function ensureSource(map, id, source) {
  if (map.getSource(id)) return
  map.addSource(id, source)
}

function ensureLayer(map, layer, beforeId) {
  if (map.getLayer(layer.id)) return
  if (beforeId && map.getLayer(beforeId)) {
    map.addLayer(layer, beforeId)
    return
  }
  map.addLayer(layer)
}

function enableTerrain3d(map, exaggeration = 1.6) {
  const terrainUrl = maptilerKey
    ? `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${maptilerKey}`
    : "https://demotiles.maplibre.org/terrain-tiles/tiles.json"

  ensureSource(map, "terrainSource", {
    type: "raster-dem",
    url: terrainUrl,
    tileSize: maptilerKey ? 512 : 256,
    maxzoom: maptilerKey ? 15 : 14,
  })

  ensureSource(map, "hillshadeSource", {
    type: "raster-dem",
    url: terrainUrl,
    tileSize: maptilerKey ? 512 : 256,
    maxzoom: maptilerKey ? 15 : 14,
  })

  map.setTerrain({ source: "terrainSource", exaggeration })

  const beforeId = getFirstSymbolLayerId(map)

  ensureLayer(
    map,
    {
      id: "hillshade",
      type: "hillshade",
      source: "hillshadeSource",
      paint: {
        "hillshade-exaggeration": 0.4,
        "hillshade-shadow-color": "#1f2937",
        "hillshade-highlight-color": "#f8fafc",
        "hillshade-accent-color": "#cbd5e1",
      },
    },
    beforeId,
  )

  map.easeTo({ pitch: Math.max(map.getPitch(), 60), duration: 700 })
}

function disableTerrain3d(map) {
  map.setTerrain(null)
  if (map.getLayer("hillshade")) map.removeLayer("hillshade")
  map.easeTo({ pitch: 0, bearing: 0, duration: 700 })
}

function getBuildingSourceLayer(map) {
  const layers = map.getStyle().layers || []
  for (const layer of layers) {
    if (!layer || typeof layer !== "object") continue
    if (!layer.source) continue

    const sourceLayer = layer["source-layer"]
    if (sourceLayer === "building") {
      return { source: layer.source, sourceLayer }
    }
  }

  for (const layer of layers) {
    if (!layer || typeof layer !== "object") continue
    if (!layer.source) continue

    const sourceLayer = layer["source-layer"]
    if (!sourceLayer) continue

    const id = String(layer.id || "").toLowerCase()
    if (id.includes("building")) {
      return { source: layer.source, sourceLayer }
    }
  }

  return null
}

function enableBuildings3d(map) {
  const building = getBuildingSourceLayer(map)
  if (!building) return

  const beforeId = getFirstSymbolLayerId(map)

  ensureLayer(
    map,
    {
      id: "3d-buildings",
      type: "fill-extrusion",
      source: building.source,
      "source-layer": building.sourceLayer,
      minzoom: 14,
      paint: {
        "fill-extrusion-color": "#9ca3af",
        "fill-extrusion-base": [
          "coalesce",
          ["to-number", ["get", "render_min_height"]],
          ["to-number", ["get", "min_height"]],
          0,
        ],
        "fill-extrusion-height": [
          "coalesce",
          ["to-number", ["get", "render_height"]],
          ["to-number", ["get", "height"]],
          ["*", ["to-number", ["get", "levels"]], 3],
          0,
        ],
        "fill-extrusion-opacity": 0.6,
      },
    },
    beforeId,
  )
}

function disableBuildings3d(map) {
  if (map.getLayer("3d-buildings")) map.removeLayer("3d-buildings")
}

function applyStandingView(map, lngLat) {
  map.easeTo({
    center: lngLat,
    zoom: Math.max(map.getZoom(), 16.2),
    pitch: 85,
    bearing: map.getBearing(),
    duration: 1200,
  })
}

function addStoryLayers(map) {
  const beforeId = getFirstSymbolLayerId(map)

  ensureSource(map, "minhkhongRoute", {
    type: "geojson",
    data: { type: "FeatureCollection", features: [chapter1Route] },
  })

  ensureLayer(
    map,
    {
      id: "route-line",
      type: "line",
      source: "minhkhongRoute",
      paint: {
        "line-color": "#f97316",
        "line-width": 4,
        "line-opacity": 0.9,
      },
    },
    beforeId,
  )

  ensureSource(map, "minhkhongWaypoints", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: chapter1Waypoints.map((w, idx) => ({
        type: "Feature",
        properties: { title: w.title, chapter: 1, order: idx + 1 },
        geometry: { type: "Point", coordinates: w.coordinates },
      })),
    },
  })

  ensureLayer(
    map,
    {
      id: "waypoints-circle",
      type: "circle",
      source: "minhkhongWaypoints",
      paint: {
        "circle-radius": 6,
        "circle-color": "#ef4444",
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": 2,
      },
    },
    beforeId,
  )

  ensureLayer(
    map,
    {
      id: "waypoints-label",
      type: "symbol",
      source: "minhkhongWaypoints",
      layout: {
        "text-field": ["get", "title"],
        "text-size": 12,
        "text-offset": [0, 1.2],
        "text-anchor": "top",
      },
      paint: {
        "text-color": "#111827",
        "text-halo-color": "#ffffff",
        "text-halo-width": 2,
      },
    },
    beforeId,
  )

  ensureSource(map, "minhkhongSites3d", {
    type: "geojson",
    data: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            title: "Cụm di tích (minh họa)",
            base: 0,
            height: 80,
            color: "#2563eb",
          },
          geometry: squarePolygon([105.8736, 20.2531]),
        },
        {
          type: "Feature",
          properties: {
            title: "Khối kiến trúc (minh họa)",
            base: 0,
            height: 120,
            color: "#7c3aed",
          },
          geometry: squarePolygon([105.865, 20.268]),
        },
      ],
    },
  })

  ensureLayer(
    map,
    {
      id: "sites-extrusion",
      type: "fill-extrusion",
      source: "minhkhongSites3d",
      paint: {
        "fill-extrusion-color": ["get", "color"],
        "fill-extrusion-base": ["get", "base"],
        "fill-extrusion-height": ["get", "height"],
        "fill-extrusion-opacity": 0.7,
      },
    },
    beforeId,
  )
}

function addInteractions(map) {
  if (map.__minhkhongInteractionsAdded) return
  map.__minhkhongInteractionsAdded = true

  map.on("click", "waypoints-circle", (e) => {
    const feature = e.features?.[0]
    if (!feature) return
    const coordinates = feature.geometry?.coordinates
    if (!Array.isArray(coordinates)) return

    const title = feature.properties?.title || ""
    new maplibregl.Popup({ closeButton: true, closeOnClick: true })
      .setLngLat(coordinates)
      .setHTML(`<strong>${title}</strong>`)
      .addTo(map)

    map.easeTo({
      center: coordinates,
      zoom: Math.max(map.getZoom(), 14),
      pitch: Math.max(map.getPitch(), 65),
      duration: 1000,
    })
  })

  map.on("mouseenter", "waypoints-circle", () => {
    map.getCanvas().style.cursor = "pointer"
  })
  map.on("mouseleave", "waypoints-circle", () => {
    map.getCanvas().style.cursor = ""
  })
}

class ViewControl {
  constructor({ getState, setBase, setMode }) {
    this.getState = getState
    this.setBase = setBase
    this.setMode = setMode
    this.container = null
  }

  onAdd(map) {
    this.map = map
    const container = document.createElement("div")
    container.className = "maplibregl-ctrl map-view-control"

    const groupBase = document.createElement("div")
    groupBase.className = "map-view-control__group"

    const btnStreet = document.createElement("button")
    btnStreet.type = "button"
    btnStreet.textContent = "Đường phố"
    btnStreet.addEventListener("click", () => this.setBase("street"))

    const btnSatellite = document.createElement("button")
    btnSatellite.type = "button"
    btnSatellite.textContent = "Vệ tinh"
    btnSatellite.addEventListener("click", () => this.setBase("satellite"))

    groupBase.append(btnStreet, btnSatellite)

    const groupMode = document.createElement("div")
    groupMode.className = "map-view-control__group"

    const btn2d = document.createElement("button")
    btn2d.type = "button"
    btn2d.textContent = "2D"
    btn2d.addEventListener("click", () => this.setMode("2d"))

    const btn3d = document.createElement("button")
    btn3d.type = "button"
    btn3d.textContent = "3D"
    btn3d.addEventListener("click", () => this.setMode("3d"))

    const btnFp = document.createElement("button")
    btnFp.type = "button"
    btnFp.textContent = "Góc đứng"
    btnFp.addEventListener("click", () => this.setMode("fp"))

    groupMode.append(btn2d, btn3d, btnFp)

    const groupPreset = document.createElement("div")
    groupPreset.className = "map-view-control__group"

    const btnNinhBinh = document.createElement("button")
    btnNinhBinh.type = "button"
    btnNinhBinh.textContent = "Ninh Bình"
    btnNinhBinh.addEventListener("click", () => this.setMode("preset-ninhbinh"))

    const btnHimalaya = document.createElement("button")
    btnHimalaya.type = "button"
    btnHimalaya.textContent = "Himalaya/Vân Nam"
    btnHimalaya.addEventListener("click", () => this.setMode("preset-himalaya"))

    groupPreset.append(btnNinhBinh, btnHimalaya)

    container.append(groupBase, groupMode, groupPreset)

    const updateActive = () => {
      const state = this.getState()
      btnStreet.classList.toggle("is-active", state.base === "street")
      btnSatellite.classList.toggle("is-active", state.base === "satellite")
      btn2d.classList.toggle("is-active", state.mode === "2d")
      btn3d.classList.toggle("is-active", state.mode === "3d")
      btnFp.classList.toggle("is-active", state.mode === "fp")
      btnNinhBinh.classList.toggle("is-active", state.preset === "ninhbinh")
      btnHimalaya.classList.toggle("is-active", state.preset === "himalaya")
    }

    this.updateActive = updateActive
    updateActive()

    this.container = container
    return container
  }

  onRemove() {
    if (this.container?.parentNode) {
      this.container.parentNode.removeChild(this.container)
    }
    this.container = null
    this.map = null
  }
}

const map = new maplibregl.Map({
  container: "map",
  style: "https://tiles.openfreemap.org/styles/liberty",
  center,
  zoom: 13,
  pitch: 60,
  bearing: -20,
  maxZoom: 18,
  maxPitch: 85,
})

map.addControl(
  new maplibregl.NavigationControl({
    visualizePitch: true,
    showZoom: true,
    showCompass: true,
  }),
  "top-right",
)

const marker = new maplibregl.Marker({ color: "#e11d48" })
  .setLngLat(center)
  .addTo(map)
marker.getElement().setAttribute("title", "Điềm Xá - Nơi sinh Quốc sư Minh Không")

const viewState = { base: "street", mode: "3d", preset: null }

const cameraPresets = {
  ninhbinh: {
    base: "satellite",
    center: [105.9246, 20.2487],
    zoom: 15.6,
    pitch: 85,
    bearing: 28,
    exaggeration: 2.8,
  },
  himalaya: {
    base: "satellite",
    center: [86.925, 27.988],
    zoom: 12.8,
    pitch: 85,
    bearing: 20,
    exaggeration: 1.9,
  },
}

function applyPreset(id) {
  const preset = cameraPresets[id]
  if (!preset) return

  viewState.preset = id
  viewState.mode = "fp"

  const run = () => {
    enableTerrain3d(map, preset.exaggeration)
    enableBuildings3d(map)
    map.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      duration: 1600,
    })
  }

  if (preset.base && preset.base !== viewState.base) {
    const restore = () => {
      map.off("style.load", restore)
      run()
      viewControl.updateActive?.()
    }
    applyBaseStyle(preset.base, { preserveCamera: false })
    map.on("style.load", restore)
    return
  }

  run()
}

function applyBaseStyle(base, { preserveCamera = true } = {}) {
  const style = baseStyles[base]
  if (!style) return

  const camera = preserveCamera
    ? {
        center: map.getCenter(),
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      }
    : null

  viewState.base = base

  const targetStyle = style.type === "url" ? style.value : style.value
  map.setStyle(targetStyle)

  if (camera) {
    const restore = () => {
      map.jumpTo(camera)
      map.off("style.load", restore)
    }
    map.on("style.load", restore)
  }
}

function applyMode(mode) {
  viewState.mode = mode
  if (mode.startsWith("preset-")) {
    applyPreset(mode.replace("preset-", ""))
    return
  }

  viewState.preset = null
  if (mode === "2d") {
    disableTerrain3d(map)
    disableBuildings3d(map)
    return
  }

  enableTerrain3d(map, mode === "fp" ? 2.6 : 1.6)
  enableBuildings3d(map)
  if (mode === "fp") applyStandingView(map, map.getCenter())
}

const viewControl = new ViewControl({
  getState: () => viewState,
  setBase: (base) => {
    applyBaseStyle(base)
    viewControl.updateActive?.()
  },
  setMode: (mode) => {
    applyMode(mode)
    viewControl.updateActive?.()
  },
})

map.addControl(viewControl, "top-left")

map.on("style.load", () => {
  addStoryLayers(map)
  addInteractions(map)
  if (viewState.mode !== "2d") {
    enableTerrain3d(map, viewState.mode === "fp" ? 2.6 : 1.6)
    enableBuildings3d(map)
  }
  viewControl.updateActive?.()
})
