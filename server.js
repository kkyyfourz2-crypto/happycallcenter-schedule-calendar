const express = require('express');
const { MongoClient } = require('mongodb');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

let db = null;
let lastDbError = '';

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

function needDb(req, res, next) {
  if (!db) return res.status(503).json({ error: 'db_not_ready', detail: lastDbError });
  next();
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, db: !!db, detail: db ? '' : lastDbError });
});

const KEY_RE = /^[A-Za-z0-9_]{1,40}$/;

app.get('/api/employees', needDb, async (req, res) => {
  try {
    const doc = await db.collection('settings').findOne({ _id: 'employees' });
    res.json({
      employees: doc?.employees || [
        { name: '이순옥', time: '09:00~12:00' },
        { name: '이경숙', time: '12:00~15:00' },
        { name: '박봉임', time: '15:00~18:00' }
      ],
      org: doc?.org || ''
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/employees', needDb, async (req, res) => {
  try {
    const employees = Array.isArray(req.body.employees) ? req.body.employees : [];
    await db.collection('settings').updateOne(
      { _id: 'employees' },
      { $set: { employees, org: String(req.body.org || '') } },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/schedule/:year/:month', needDb, async (req, res) => {
  try {
    const key = `${req.params.year}_${req.params.month}`;
    const doc = await db.collection('schedules').findOne({ _id: key });
    res.json({ data: doc?.data || {} });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.patch('/api/schedule/:year/:month', needDb, async (req, res) => {
  try {
    const key = `${req.params.year}_${req.params.month}`;
    const set = {};
    const unset = {};
    const changes = req.body.changes || {};
    const removes = Array.isArray(req.body.removes) ? req.body.removes : [];
    for (const k of Object.keys(changes)) {
      if (KEY_RE.test(k)) set['data.' + k] = String(changes[k]);
    }
    for (const k of removes) {
      if (KEY_RE.test(k)) unset['data.' + k] = '';
    }
    const update = {};
    if (Object.keys(set).length) update.$set = set;
    if (Object.keys(unset).length) update.$unset = unset;
    if (!Object.keys(update).length) return res.json({ ok: true });
    await db.collection('schedules').updateOne({ _id: key }, update, { upsert: true });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.listen(PORT, '0.0.0.0', () => console.log(`서버 실행 중: ${PORT}`));

async function connectDB() {
  if (!MONGODB_URI) {
    lastDbError = 'MONGODB_URI 환경변수가 없습니다';
    console.error(lastDbError);
    return;
  }
  while (!db) {
    try {
      const client = new MongoClient(MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
      await client.connect();
      db = client.db('schedule_calendar');
      lastDbError = '';
      console.log('MongoDB 연결 성공!');
    } catch (e) {
      lastDbError = e.message;
      console.error('MongoDB 연결 실패, 5초 후 재시도:', e.message);
      await new Promise(r => setTimeout(r, 5000));
    }
  }
}
connectDB();

// 저장소가 일시정지되지 않도록 1시간마다 실제로 조회한다
setInterval(async () => {
  if (!db) return;
  try {
    await db.collection('settings').findOne({ _id: 'employees' });
    await db.command({ ping: 1 });
    console.log('DB keepalive OK');
  } catch (e) { console.error('DB keepalive 실패:', e.message); }
}, 60 * 60 * 1000);
