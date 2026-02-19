const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const app = express();
const PORT = 7777;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Users config
const users = {
    'romain': { password: 'gym123', id: 1 },
    'hiromi': { password: 'gym456', id: 2 }
};

// Custom auth middleware
const auth = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    if (!authHeader) {
        res.set('WWW-Authenticate', 'Basic realm="Gym Tracker"');
        return res.status(401).send('Authentication required');
    }
    
    const base64 = authHeader.split(' ')[1];
    const credentials = Buffer.from(base64, 'base64').toString('utf8');
    const [username, password] = credentials.split(':');
    
    const user = users[username];
    if (!user || user.password !== password) {
        res.set('WWW-Authenticate', 'Basic realm="Gym Tracker"');
        return res.status(401).send('Invalid credentials');
    }
    
    req.userId = user.id;
    req.username = username;
    next();
};

// Database setup
const db = new sqlite3.Database('/data/.openclaw/workspace/projects/gym-tracker/data/gym.db');

db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL)`);
    db.run("INSERT OR IGNORE INTO users (id, username) VALUES (1, 'romain'), (2, 'hiromi')");
    db.run(`CREATE TABLE IF NOT EXISTS machines (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, UNIQUE(user_id, name), FOREIGN KEY (user_id) REFERENCES users(id))`);
    db.run(`CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY AUTOINCREMENT, machine_id INTEGER, user_id INTEGER NOT NULL, session_date DATE DEFAULT CURRENT_DATE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (machine_id) REFERENCES machines(id), FOREIGN KEY (user_id) REFERENCES users(id))`);
    db.run(`CREATE TABLE IF NOT EXISTS sets (id INTEGER PRIMARY KEY AUTOINCREMENT, session_id INTEGER, set_number INTEGER, reps INTEGER, weight REAL, FOREIGN KEY (session_id) REFERENCES sessions(id))`);
});

// Get all machines for current user
app.get('/api/machines', auth, (req, res) => {
    db.all(`SELECT m.*, (SELECT MAX(session_date) FROM sessions WHERE machine_id = m.id) as last_session, (SELECT COUNT(*) FROM sessions WHERE machine_id = m.id) as session_count FROM machines m WHERE m.user_id = ? ORDER BY m.name`, [req.userId], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// Add new machine
app.post('/api/machines', auth, (req, res) => {
    const { name } = req.body;
    db.run("INSERT INTO machines (user_id, name) VALUES (?, ?)", [req.userId, name], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: this.lastID, name });
    });
});

// Delete machine
app.delete('/api/machines/:id', auth, (req, res) => {
    const machineId = req.params.id;
    db.get("SELECT id FROM machines WHERE id = ? AND user_id = ?", [machineId, req.userId], (err, row) => {
        if (!row) return res.status(403).json({ error: 'Not authorized' });
        db.run("DELETE FROM sets WHERE session_id IN (SELECT id FROM sessions WHERE machine_id = ?)", [machineId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            db.run("DELETE FROM sessions WHERE machine_id = ?", [machineId], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                db.run("DELETE FROM machines WHERE id = ?", [machineId], function(err) {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: 'Machine deleted', changes: this.changes });
                });
            });
        });
    });
});

// Get machine stats
app.get('/api/machines/:id/stats', auth, (req, res) => {
    const machineId = req.params.id;
    db.get("SELECT id FROM machines WHERE id = ? AND user_id = ?", [machineId, req.userId], (err, row) => {
        if (!row) return res.status(403).json({ error: 'Not authorized' });
        db.all(`SELECT s.session_date, st.weight, st.reps FROM sessions s JOIN sets st ON st.session_id = s.id WHERE s.machine_id = ? ORDER BY s.session_date ASC`, [machineId], (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            const stats = { totalSessions: 0, totalSets: 0, maxWeight: 0, avgWeight: 0, progression: [] };
            if (rows.length > 0) {
                const sessions = {};
                rows.forEach(row => {
                    if (!sessions[row.session_date]) sessions[row.session_date] = { maxWeight: 0, totalWeight: 0, count: 0 };
                    sessions[row.session_date].maxWeight = Math.max(sessions[row.session_date].maxWeight, row.weight);
                    sessions[row.session_date].totalWeight += row.weight;
                    sessions[row.session_date].count++;
                });
                stats.totalSessions = Object.keys(sessions).length;
                stats.totalSets = rows.length;
                stats.maxWeight = Math.max(...rows.map(r => r.weight));
                stats.avgWeight = (rows.reduce((sum, r) => sum + r.weight, 0) / rows.length).toFixed(1);
                stats.progression = Object.entries(sessions).map(([date, data]) => ({ date, maxWeight: data.maxWeight, avgWeight: (data.totalWeight / data.count).toFixed(1) }));
            }
            res.json(stats);
        });
    });
});

// Get machine history
app.get('/api/machines/:id/sessions', auth, (req, res) => {
    const machineId = req.params.id;
    db.get("SELECT id FROM machines WHERE id = ? AND user_id = ?", [machineId, req.userId], (err, row) => {
        if (!row) return res.status(403).json({ error: 'Not authorized' });
        db.all(`SELECT s.id, s.session_date, s.created_at, GROUP_CONCAT(st.set_number || ':' || st.reps || ':' || st.weight) as sets_data FROM sessions s LEFT JOIN sets st ON st.session_id = s.id WHERE s.machine_id = ? GROUP BY s.id ORDER BY s.session_date DESC`, [machineId], (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            const sessions = rows.map(row => {
                const sets = row.sets_data ? row.sets_data.split(',').map(s => { const [num, reps, weight] = s.split(':'); return { set_number: parseInt(num), reps: parseInt(reps), weight: parseFloat(weight) }; }) : [];
                return { ...row, sets };
            });
            res.json(sessions);
        });
    });
});

// Save session
app.post('/api/machines/:id/sessions', auth, (req, res) => {
    const machineId = req.params.id;
    const { sets, date } = req.body;
    db.get("SELECT id FROM machines WHERE id = ? AND user_id = ?", [machineId, req.userId], (err, row) => {
        if (!row) return res.status(403).json({ error: 'Not authorized' });
        db.run("INSERT INTO sessions (machine_id, user_id, session_date) VALUES (?, ?, ?)", [machineId, req.userId, date || new Date().toISOString().split('T')[0]], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            const sessionId = this.lastID;
            const stmt = db.prepare("INSERT INTO sets (session_id, set_number, reps, weight) VALUES (?, ?, ?, ?)");
            sets.forEach((set, index) => { if (set.reps && set.weight) stmt.run(sessionId, index + 1, set.reps, set.weight); });
            stmt.finalize();
            res.json({ id: sessionId, message: 'Session saved' });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Gym Tracker API running on port ${PORT}`);
});
