import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";

const db = new Database("meeting_rooms.db");

// Initialize Database
db.exec(`
  CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    location TEXT NOT NULL,
    amenities TEXT,
    image_url TEXT
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id INTEGER NOT NULL,
    user_name TEXT NOT NULL,
    title TEXT NOT NULL,
    attendees INTEGER NOT NULL,
    start_time DATETIME NOT NULL,
    end_time DATETIME NOT NULL,
    FOREIGN KEY (room_id) REFERENCES rooms (id)
  );
`);

// Seed initial data
db.exec("DELETE FROM rooms");
const insertRoom = db.prepare("INSERT INTO rooms (name, capacity, location, amenities, image_url) VALUES (?, ?, ?, ?, ?)");
insertRoom.run("ห้องเล็ก", 6, "", "", "https://picsum.photos/seed/small-room/800/600");
insertRoom.run("ห้องกลาง(ร.5)", 12, "", "", "https://picsum.photos/seed/medium-room/800/600");
insertRoom.run("ห้องใหญ่", 25, "", "", "https://picsum.photos/seed/large-room/800/600");

async function startServer() {
  const app = express();
  app.use(express.json());
  const PORT = 3000;

  // API Routes
  app.get("/api/rooms", (req, res) => {
    const rooms = db.prepare("SELECT * FROM rooms").all();
    res.json(rooms);
  });

  app.get("/api/bookings", (req, res) => {
    const bookings = db.prepare(`
      SELECT b.*, r.name as room_name 
      FROM bookings b 
      JOIN rooms r ON b.room_id = r.id
      ORDER BY b.start_time ASC
    `).all();
    res.json(bookings);
  });

  app.post("/api/bookings", (req, res) => {
    const { room_id, user_name, title, attendees, start_time, end_time } = req.body;

    // Basic conflict check
    const conflict = db.prepare(`
      SELECT COUNT(*) as count FROM bookings 
      WHERE room_id = ? 
      AND (
        (start_time < ? AND end_time > ?) OR
        (start_time < ? AND end_time > ?) OR
        (start_time >= ? AND end_time <= ?)
      )
    `).get(room_id, end_time, start_time, start_time, start_time, start_time, end_time) as { count: number };

    if (conflict.count > 0) {
      return res.status(400).json({ error: "ช่วงเวลานี้มีการจองแล้ว" });
    }

    const result = db.prepare("INSERT INTO bookings (room_id, user_name, title, attendees, start_time, end_time) VALUES (?, ?, ?, ?, ?, ?)")
      .run(room_id, user_name, title, attendees, start_time, end_time);
    
    res.json({ id: result.lastInsertRowid });
  });

  app.delete("/api/bookings/:id", (req, res) => {
    db.prepare("DELETE FROM bookings WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
