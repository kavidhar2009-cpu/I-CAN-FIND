const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const Database = require("better-sqlite3");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const db = new Database("findit.db");
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('lost','found')),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  contact TEXT,
  image TEXT,
  status TEXT DEFAULT 'open',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  location TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL,
  claimant_id INTEGER NOT NULL,
  message TEXT,
  status TEXT DEFAULT 'pending',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(post_id) REFERENCES posts(id),
  FOREIGN KEY(claimant_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(user_id) REFERENCES users(id)
);
`);

const uploadDir = path.join(__dirname, "public", "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, Date.now() + "-" + Math.random().toString(36).slice(2) + ext);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPG, PNG, WEBP or GIF images are allowed."));
  }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-secret-before-publishing",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

const safeUser = u => ({ id: u.id, name: u.name, email: u.email, phone: u.phone });
function auth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please log in first." });
  next();
}
function notify(userId, message) {
  db.prepare("INSERT INTO notifications (user_id,message) VALUES (?,?)").run(userId, message);
}

app.post("/api/register", async (req, res) => {
  const { name, email, phone, password } = req.body;
  if (!name || !email || !password || password.length < 6)
    return res.status(400).json({ error: "Enter your name, email and a password of at least 6 characters." });
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = db.prepare("INSERT INTO users (name,email,phone,password_hash) VALUES (?,?,?,?)")
      .run(name.trim(), email.trim().toLowerCase(), (phone || "").trim(), hash);
    req.session.userId = result.lastInsertRowid;
    res.json({ user: safeUser(db.prepare("SELECT * FROM users WHERE id=?").get(req.session.userId)) });
  } catch (e) {
    res.status(400).json({ error: e.code === "SQLITE_CONSTRAINT_UNIQUE" ? "This email is already registered." : "Could not create account." });
  }
});

app.post("/api/login", async (req, res) => {
  const user = db.prepare("SELECT * FROM users WHERE email=?").get((req.body.email || "").trim().toLowerCase());
  if (!user || !(await bcrypt.compare(req.body.password || "", user.password_hash)))
    return res.status(401).json({ error: "Incorrect email or password." });
  req.session.userId = user.id;
  res.json({ user: safeUser(user) });
});
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", (req, res) => {
  if (!req.session.userId) return res.json({ user: null });
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.session.userId);
  res.json({ user: user ? safeUser(user) : null });
});

app.get("/api/posts", (req, res) => {
  const search = (req.query.search || "").trim();
  const type = ["lost", "found"].includes(req.query.type) ? req.query.type : "";
  let sql = `SELECT p.*, u.name AS owner_name FROM posts p JOIN users u ON u.id=p.user_id WHERE p.status='open'`;
  const args = [];
  if (type) { sql += " AND p.type=?"; args.push(type); }
  if (search) { sql += " AND (p.title LIKE ? OR p.description LIKE ? OR p.location LIKE ?)"; args.push(`%${search}%`,`%${search}%`,`%${search}%`); }
  sql += " ORDER BY p.id DESC";
  res.json(db.prepare(sql).all(...args));
});

app.post("/api/posts", auth, upload.single("image"), (req, res) => {
  const { type, title, description, location, contact } = req.body;
  if (!["lost","found"].includes(type) || !title || !description || !location)
    return res.status(400).json({ error: "Please complete all required fields." });
  const image = req.file ? "/uploads/" + req.file.filename : null;
  db.prepare("INSERT INTO posts (user_id,type,title,description,location,contact,image) VALUES (?,?,?,?,?,?,?)")
    .run(req.session.userId, type, title.trim(), description.trim(), location.trim(), (contact || "").trim(), image);
  res.json({ ok: true });
});

app.post("/api/questions", auth, (req, res) => {
  const message = (req.body.message || "").trim();
  if (!message) return res.status(400).json({ error: "Write your question or missing-item message." });
  db.prepare("INSERT INTO questions (user_id,message,location) VALUES (?,?,?)")
    .run(req.session.userId, message, (req.body.location || "").trim());
  res.json({ ok: true });
});
app.get("/api/questions", (_req, res) => {
  res.json(db.prepare(`SELECT q.*,u.name AS author_name FROM questions q JOIN users u ON u.id=q.user_id ORDER BY q.id DESC`).all());
});

app.post("/api/posts/:id/claim", auth, (req, res) => {
  const post = db.prepare("SELECT * FROM posts WHERE id=? AND status='open'").get(req.params.id);
  if (!post) return res.status(404).json({ error: "This listing is no longer available." });
  if (post.user_id === req.session.userId) return res.status(400).json({ error: "You cannot claim your own listing." });
  const result = db.prepare("INSERT INTO claims (post_id,claimant_id,message) VALUES (?,?,?)")
    .run(post.id, req.session.userId, (req.body.message || "").trim());
  const claimant = db.prepare("SELECT name FROM users WHERE id=?").get(req.session.userId);
  notify(post.user_id, `${claimant.name} says they may own "${post.title}". Review the claim in My Claims.`);
  res.json({ ok: true, claimId: result.lastInsertRowid });
});

app.get("/api/my-claims", auth, (req, res) => {
  res.json(db.prepare(`SELECT c.*,p.title AS post_title,p.user_id AS owner_id,u.name AS claimant_name
    FROM claims c JOIN posts p ON p.id=c.post_id JOIN users u ON u.id=c.claimant_id
    WHERE p.user_id=? ORDER BY c.id DESC`).all(req.session.userId));
});
app.post("/api/claims/:id/decision", auth, (req, res) => {
  const claim = db.prepare(`SELECT c.*,p.user_id AS owner_id,p.title AS post_title,p.id AS pid
    FROM claims c JOIN posts p ON p.id=c.post_id WHERE c.id=?`).get(req.params.id);
  if (!claim || claim.owner_id !== req.session.userId) return res.status(403).json({ error: "Not allowed." });
  const decision = req.body.decision;
  if (!["approved","rejected","completed"].includes(decision)) return res.status(400).json({ error: "Invalid decision." });
  db.prepare("UPDATE claims SET status=? WHERE id=?").run(decision, claim.id);
  if (decision === "completed") {
    db.prepare("UPDATE posts SET status='completed' WHERE id=?").run(claim.pid);
    notify(claim.claimant_id, `The owner confirmed "${claim.post_title}" has been returned. Thank you!`);
  } else {
    notify(claim.claimant_id, `Your claim for "${claim.post_title}" was ${decision}.`);
  }
  res.json({ ok: true });
});
app.get("/api/notifications", auth, (req, res) => {
  res.json(db.prepare("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50").all(req.session.userId));
});
app.post("/api/notifications/read", auth, (req, res) => {
  db.prepare("UPDATE notifications SET is_read=1 WHERE user_id=?").run(req.session.userId);
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || "Upload failed." });
});
app.listen(PORT, () => console.log(`FindIt is running at http://localhost:${PORT}`));
