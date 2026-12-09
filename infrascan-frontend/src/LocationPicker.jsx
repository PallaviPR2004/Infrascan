
import { useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Fix default Leaflet marker icons in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
  iconUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
  shadowUrl:
    "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
});

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(event) {
      onSelect(event.latlng.lat, event.latlng.lng, "Map pin selected");
    },
  });

  return null;
}

function MapController({ position, zoom }) {
  const map = useMap();

  if (position) {
    map.setView(position, zoom);
  }

  return null;
}

export default function LocationPicker({ onLocationSelect }) {
  const [search, setSearch] = useState("");
  const [position, setPosition] = useState([20.5937, 78.9629]);
  const [selected, setSelected] = useState(null);
  const [results, setResults] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  function chooseLocation(lat, lon, label) {
    const point = { lat: Number(lat), lon: Number(lon) };

    setPosition([point.lat, point.lon]);
    setSelected(point);
    setResults([]);
    setMessage(label || "Location selected successfully.");

    onLocationSelect?.({
      ...point,
      location: label || `${point.lat}, ${point.lon}`,
    });
  }

  async function searchLocation() {
    const query = search.trim();

    if (!query) {
      setMessage("Please enter a village, town, city, or landmark.");
      return;
    }

    setLoading(true);
    setMessage("");
    setResults([]);

    try {
      const params = new URLSearchParams({
        q: query,
        format: "jsonv2",
        countrycodes: "in",
        limit: "5",
        addressdetails: "1",
      });

      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${params}`,
        { headers: { Accept: "application/json" } }
      );

      if (!response.ok) {
        throw new Error("Location search is temporarily unavailable.");
      }

      const data = await response.json();

      if (!Array.isArray(data) || data.length === 0) {
        setMessage("No locations found. Try a nearby town or landmark.");
      } else if (data.length === 1) {
        const item = data[0];
        chooseLocation(item.lat, item.lon, item.display_name);
      } else {
        setResults(data);
        setMessage(`Found ${data.length} possible locations. Select the correct one.`);
      }
    } catch (error) {
      setMessage(
        error.message ||
          "Search failed. Please check your internet connection and try again."
      );
    } finally {
      setLoading(false);
    }
  }

  function detectGPS() {
    if (!navigator.geolocation) {
      setMessage("GPS location is not supported by this browser.");
      return;
    }

    setMessage("Requesting permission to access your device location...");

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const { latitude, longitude } = coords;

        // Select coordinates immediately, even if address lookup fails.
        chooseLocation(latitude, longitude, "GPS location selected");

        try {
          const params = new URLSearchParams({
            lat: String(latitude),
            lon: String(longitude),
            format: "jsonv2",
          });

          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?${params}`,
            { headers: { Accept: "application/json" } }
          );

          if (response.ok) {
            const data = await response.json();

            if (data.display_name) {
              chooseLocation(latitude, longitude, data.display_name);
            }
          }
        } catch {
          setMessage(
            "GPS coordinates selected. The address name could not be retrieved."
          );
        }
      },
      (error) => {
        setMessage(
          error.code === 1
            ? "Location permission was denied. You can search or select a map point instead."
            : "Unable to detect GPS location. Please search or select a map point."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  return (
    <section className="location-picker">
      <div className="location-picker-heading">
        <span className="location-picker-eyebrow">LOCATION DETAILS</span>
        <h3>Choose bridge location</h3>
        <p>
          Search an Indian location, use your device GPS, or click the map
          to mark the bridge.
        </p>
      </div>

      <div className="location-search">
        <div className="location-search-input-wrap">
          <span className="location-search-icon" aria-hidden="true">
            ⌕
          </span>

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                if (!loading) searchLocation();
              }
            }}
            placeholder="Search village, town, city..."
            aria-label="Search location in India"
          />

          {search && (
            <button
              type="button"
              className="location-clear-button"
              onClick={() => {
                setSearch("");
                setResults([]);
                setMessage("");
              }}
              aria-label="Clear search"
            >
              ×
            </button>
          )}
        </div>

        <button
          type="button"
          className="location-search-button"
          disabled={loading}
          onClick={searchLocation}
        >
          {loading ? (
            <>
              <span className="location-spinner" />
              Searching
            </>
          ) : (
            <>
              <span aria-hidden="true">⌕</span>
              Search
            </>
          )}
        </button>
      </div>

      <button
        type="button"
        className="location-gps-button"
        onClick={detectGPS}
      >
        <span aria-hidden="true">◎</span>
        Detect my location
      </button>

      {message && (
        <div className="location-message" role="status">
          {message}
        </div>
      )}

      {results.length > 0 && (
        <div className="location-results">
          <p className="location-results-heading">Select the correct location</p>

          {results.map((item) => (
            <button
              type="button"
              className="location-result-item"
              key={item.place_id}
              onClick={() =>
                chooseLocation(item.lat, item.lon, item.display_name)
              }
            >
              <span className="location-result-pin" aria-hidden="true">
                ◎
              </span>
              <span>{item.display_name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="location-map-frame">
        <div className="location-map-label">
          <span className="location-map-dot" />
          Interactive map of India
        </div>

        <MapContainer
          center={position}
          zoom={selected ? 14 : 5}
          scrollWheelZoom
          style={{ height: "300px", width: "100%" }}
        >
          <MapController
            position={position}
            zoom={selected ? 14 : 5}
          />

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapClickHandler
            onSelect={(lat, lon, label) => chooseLocation(lat, lon, label)}
          />

          {selected && (
            <Marker position={[selected.lat, selected.lon]} />
          )}
        </MapContainer>
      </div>

      {selected && (
        <div className="location-selected-card">
          <span className="location-selected-icon">✓</span>
          <div>
            <strong>Location selected</strong>
            <p>
              {selected.lat.toFixed(6)}, {selected.lon.toFixed(6)}
            </p>
          </div>
        </div>
      )}

      <p className="location-map-attribution">
        Map data © OpenStreetMap contributors. Search results depend on
        available geographic data.
      </p>
    </section>
  );
}
