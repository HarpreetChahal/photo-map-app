# Photo Map App

A full-stack web app that lets users upload geotagged photos, automatically extracts GPS coordinates from EXIF metadata, stores them in SQLite, and displays them as clickable pins on an interactive world map.

## Stack

- **Frontend:** React + Vite + React Leaflet
- **Backend:** Express + Multer + exifr
- **Database:** SQLite
- **Map tiles:** OpenStreetMap

## Features

- Upload one or many photos at once
- Read GPS coordinates from each image's EXIF metadata automatically
- Reject photos that do not contain GPS metadata
- Persist photo records and image files on the server
- View photos as clickable pins on a world map
- Open map popups with a preview image, coordinates, and timestamp
- Delete uploaded photos

## Project structure

photo-map-app/
- client/   React frontend
- server/   Express API + SQLite + uploads

## Run locally

### 1) Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 2) Configure the backend

Copy the environment example:

```bash
cd server
cp .env.example .env
```

Default values:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
```

### 3) Start the backend

```bash
cd server
npm run dev
```

### 4) Start the frontend

In a new terminal:

```bash
cd client
npm run dev
```

The frontend runs on `http://localhost:5173` and talks to the API at `http://localhost:4000`.

## API

### `GET /api/photos`
Returns all stored photo records.

### `POST /api/photos`
Multipart form upload with field name `photos`.

Response shape:

```json
{
  "saved": [
    {
      "id": 1,
      "originalName": "IMG_1234.jpg",
      "latitude": 48.85837,
      "longitude": 2.29448,
      "imageUrl": "/uploads/17123456789-IMG_1234.jpg"
    }
  ],
  "rejected": [
    {
      "originalName": "screenshot.png",
      "reason": "Missing GPS coordinates in EXIF metadata."
    }
  ]
}
```

### `DELETE /api/photos/:id`
Deletes a photo and its uploaded file.

## Notes

- EXIF GPS metadata usually exists on photos taken by phones or cameras with location services enabled.
- Many social apps strip EXIF metadata when exporting or sharing images.
- SQLite data is stored in `server/data/photos.db`.
- Uploaded image files are stored in `server/uploads/`.
