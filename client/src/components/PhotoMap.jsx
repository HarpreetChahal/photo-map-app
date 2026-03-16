import { useEffect, useRef } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import marker2x from 'leaflet/dist/images/marker-icon-2x.png';
import marker from 'leaflet/dist/images/marker-icon.png';
import shadow from 'leaflet/dist/images/marker-shadow.png';
import PhotoPreview from './PhotoPreview';

const defaultMarkerIcon = L.icon({
  iconRetinaUrl: marker2x,
  iconUrl: marker,
  shadowUrl: shadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const fallbackCenter = [20, 0];
const worldBounds = [
  [-85, -180],
  [85, 180],
];

function ActivePhotoController({ photos, selectedPhotoId, markerRefs }) {
  const map = useMap();

  useEffect(() => {
    if (!selectedPhotoId) return;
    const photo = photos.find((item) => item.id === selectedPhotoId);
    if (!photo) return;

    const markerInstance = markerRefs.current.get(selectedPhotoId);
    map.flyTo([photo.latitude, photo.longitude], Math.max(map.getZoom(), 4), {
      animate: true,
      duration: 0.6,
    });
    markerInstance?.openPopup();
  }, [map, markerRefs, photos, selectedPhotoId]);

  return null;
}

export default function PhotoMap({
  photos,
  apiBaseUrl,
  onDelete,
  selectedPhotoId,
  onSelectPhoto,
  latestPhoto,
  formatTakenAt,
}) {
  const center = fallbackCenter;
  const markerRefs = useRef(new Map());

  function getPhotoPreviewUrl(photo) {
    return `${apiBaseUrl}${photo.previewUrl || photo.imageUrl}`;
  }

  return (
    <div className="map-wrap">
      {latestPhoto && (
        <div className="map-overlay-card">
          <div className="highlight-card-label">Latest pin</div>
          <strong>{latestPhoto.originalName}</strong>
          <span>{formatTakenAt ? formatTakenAt(latestPhoto) : 'No capture date'}</span>
          <button
            type="button"
            className="secondary-button"
            onClick={() => onSelectPhoto?.(latestPhoto.id)}
          >
            Show on map
          </button>
        </div>
      )}

      <MapContainer
        center={center}
        zoom={2.5}
        minZoom={2.5}
        zoomSnap={0.1}
        zoomDelta={0.5}
        maxBounds={worldBounds}
        maxBoundsViscosity={1}
        scrollWheelZoom
        className="map"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          noWrap
        />
        <ActivePhotoController
          photos={photos}
          selectedPhotoId={selectedPhotoId}
          markerRefs={markerRefs}
        />

        {photos.map((photo) => (
          <Marker
            key={photo.id}
            position={[photo.latitude, photo.longitude]}
            icon={defaultMarkerIcon}
            ref={(instance) => {
              if (instance) markerRefs.current.set(photo.id, instance);
              else markerRefs.current.delete(photo.id);
            }}
            eventHandlers={{
              click: () => onSelectPhoto?.(photo.id),
            }}
          >
            <Popup minWidth={220}>
              <div className="popup-card">
                <PhotoPreview
                  src={getPhotoPreviewUrl(photo)}
                  alt={photo.originalName}
                  className="popup-image"
                />
                <strong>{photo.originalName}</strong>
                <div>{photo.latitude.toFixed(5)}, {photo.longitude.toFixed(5)}</div>
                <div>{photo.takenAt ? new Date(photo.takenAt).toLocaleString() : 'Unknown capture date'}</div>
                <div className="popup-actions">
                  <button className="secondary-button" onClick={() => onSelectPhoto?.(photo.id)}>
                    Locate
                  </button>
                  <button className="delete-button" onClick={() => onDelete(photo.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
