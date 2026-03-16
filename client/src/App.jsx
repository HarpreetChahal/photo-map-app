import { useEffect, useMemo, useRef, useState } from 'react';
import PhotoMap from './components/PhotoMap';
import PhotoPreview from './components/PhotoPreview';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

export default function App() {
  const [photos, setPhotos] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [messageTone, setMessageTone] = useState('info');
  const [uploadDetails, setUploadDetails] = useState([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const [selectedPhotoId, setSelectedPhotoId] = useState(null);
  const fileInputRef = useRef(null);

  const stats = useMemo(() => {
    const latestPhoto = photos[0] || null;

    return {
      totalPhotos: photos.length,
      countriesVisitedHint: new Set(photos.map((p) => `${Math.round(p.latitude)},${Math.round(p.longitude)}`)).size,
      latestPhoto,
    };
  }, [photos]);

  async function loadPhotos() {
    setLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/photos`);
      const data = await response.json();
      setPhotos(data);
    } catch (error) {
      setMessage('Could not load photos from the server.');
      setMessageTone('error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPhotos();
  }, []);

  useEffect(() => {
    if (!photos.length) {
      setSelectedPhotoId(null);
    } else if (selectedPhotoId && !photos.some((photo) => photo.id === selectedPhotoId)) {
      setSelectedPhotoId(null);
    }
  }, [photos, selectedPhotoId]);

  function updateSelectedFiles(files) {
    setSelectedFiles(Array.from(files || []));
  }

  function handleFileChange(event) {
    updateSelectedFiles(event.target.files);
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragActive(false);
    updateSelectedFiles(event.dataTransfer.files);
  }

  function handleDragOver(event) {
    event.preventDefault();
    setIsDragActive(true);
  }

  function handleDragLeave(event) {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setIsDragActive(false);
  }

  async function handleUpload(event) {
    event.preventDefault();
    if (!selectedFiles.length) {
      setMessage('Choose one or more photos first.');
      setMessageTone('info');
      setUploadDetails([]);
      return;
    }

    const formData = new FormData();
    selectedFiles.forEach((file) => formData.append('photos', file));

    setUploading(true);
    setMessage('');
    setMessageTone('info');
    setUploadDetails([]);

    try {
      const response = await fetch(`${API_BASE_URL}/api/photos`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Upload failed.');
      }

      const savedCount = data.saved?.length || 0;
      const rejected = data.rejected || [];
      const rejectedText = rejected.length
        ? ` ${rejected.length} file(s) were skipped.`
        : '';

      setMessage(`Uploaded ${savedCount} photo(s).${rejectedText}`);
      setMessageTone(rejected.length ? 'warning' : 'success');
      setUploadDetails(rejected);
      setSelectedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadPhotos();
    } catch (error) {
      setMessage(error.message || 'Upload failed.');
      setMessageTone('error');
      setUploadDetails([]);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/photos/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Delete failed.');
      setPhotos((current) => current.filter((photo) => photo.id !== id));
      setMessage('Photo removed from the map.');
      setMessageTone('success');
    } catch (error) {
      setMessage('Could not delete that photo.');
      setMessageTone('error');
    }
  }

  function getPhotoPreviewUrl(photo) {
    return `${API_BASE_URL}${photo.previewUrl || photo.imageUrl}`;
  }

  function formatTakenAt(photo) {
    if (!photo?.takenAt) return 'No capture date';
    return new Date(photo.takenAt).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-intro">
          <p className="eyebrow">Photo geotag explorer</p>
          <h1>Pin your photos on a world map</h1>
          <p className="lede">
            Upload photos, extract GPS coordinates automatically from EXIF metadata,
            and browse them as interactive map pins.
          </p>
          
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span>Total photos</span>
            <strong>{stats.totalPhotos}</strong>
          </div>
          <div className="stat-card">
            <span>Approx. places</span>
            <strong>{stats.countriesVisitedHint}</strong>
          </div>
        </div>

        <form className="upload-card" onSubmit={handleUpload}>
          

          <input
            ref={fileInputRef}
            id="photos"
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            onChange={handleFileChange}
          />

          <label
            htmlFor="photos"
            className={`upload-dropzone ${isDragActive ? 'is-drag-active' : ''}`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <span className="upload-drop-icon" aria-hidden="true">
              <span className="upload-drop-arrow" />
            </span>
            <strong>Upload to map</strong>
            <span>Drag and drop or click to browse.</span>
            <span className="upload-drop-hint">JPEG, PNG, HEIC with location metadata</span>
          </label>

          {selectedFiles.length > 0 && (
            <div className="upload-selection">
              <div className="upload-selection-header">
                <strong>{selectedFiles.length} file(s) ready</strong>
                <button
                  type="button"
                  className="clear-files-button"
                  onClick={() => {
                    setSelectedFiles([]);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  Clear
                </button>
              </div>
              <ul className="selected-file-list">
                {selectedFiles.map((file) => (
                  <li key={`${file.name}-${file.size}`}>{file.name}</li>
                ))}
              </ul>
            </div>
          )}

          <button className="primary-button" type="submit" disabled={uploading}>
            {uploading ? 'Uploading…' : 'Upload and pin photos'}
          </button>

         
        </form>

        {message && <div className={`message-banner is-${messageTone}`}>{message}</div>}
        {uploadDetails.length > 0 && (
          <div className="message-banner is-warning">
            <strong>Skipped files:</strong>
            <ul className="file-list">
              {uploadDetails.map((item) => (
                <li key={`${item.originalName}-${item.reason}`}>
                  {item.originalName}: {item.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="photo-list-card">
          <div className="photo-list-header">
            <h2>Recent uploads</h2>
            <span className="photo-count-pill">{photos.length}</span>
          </div>
          {loading ? (
            <p>Loading photos…</p>
          ) : photos.length === 0 ? (
            <div className="empty-state">
              <strong>No geotagged photos yet</strong>
              <p>Your uploaded photos will appear here with quick actions.</p>
            </div>
          ) : (
            <ul className="photo-list">
              {photos.map((photo) => (
                <li key={photo.id} className={photo.id === selectedPhotoId ? 'is-active' : ''}>
                  <PhotoPreview
                    src={getPhotoPreviewUrl(photo)}
                    alt={photo.originalName}
                    className="photo-thumb"
                  />
                  <button
                    type="button"
                    className="photo-row-button"
                    onClick={() => setSelectedPhotoId(photo.id)}
                  >
                    <strong>{photo.originalName}</strong>
                    <span>{formatTakenAt(photo)}</span>
                    <span>{photo.latitude.toFixed(4)}, {photo.longitude.toFixed(4)}</span>
                  </button>
                  <button
                    type="button"
                    className="photo-row-action"
                    onClick={() => handleDelete(photo.id)}
                    aria-label={`Delete ${photo.originalName}`}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>

      <main className="map-panel">
        <PhotoMap
          photos={photos}
          apiBaseUrl={API_BASE_URL}
          onDelete={handleDelete}
          selectedPhotoId={selectedPhotoId}
          onSelectPhoto={setSelectedPhotoId}
          latestPhoto={stats.latestPhoto}
          formatTakenAt={formatTakenAt}
        />
      </main>
    </div>
  );
}
