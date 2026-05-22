const express    = require('express');
const { MongoClient } = require('mongodb');
const path       = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const MONGODB_URI = process.env.MONGODB_URI;

let db;

async function connectDB() {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  db = client.db('schedule_calendar');
  console.log('MongoDB 연결 성공!');
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 직원 목록 조회
app.get('/api/employees', async (req, res) => {
  try {
    const doc = await db.collection('settings').findOne({ _id: 'employees' });
    res.json({
      employees: doc?.employees || [
        {name:'이순옥', time:'09:00~12:00'},
        {name:'이경숙', time:'12:00~15:00'},
        {name:'박봉임', time:'15:00~18:00'}
      ],
      org: doc?.org || ''
    });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 직원 목록 저장
app.post('/api/employees', async (req, res) => {
  try {
    await db.collection('settings').updateOne(
      { _id: 'employees' },
      { $set: { employees: req.body.employees, org: req.body.org } },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 특정 월 데이터 조회
app.get('/api/schedule/:year/:month', async (req, res) => {
  try {
    const key = `${req.params.year}_${req.params.month}`;
    const doc = await db.collection('schedules').findOne({ _id: key });
    res.json({ data: doc?.data || {} });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

// 특정 월 데이터 저장
app.post('/api/schedule/:year/:month', async (req, res) => {
  try {
    const key = `${req.params.year}_${req.params.month}`;
    await db.collection('schedules').updateOne(
      { _id: key },
      { $set: { data: req.body.data } },
      { upsert: true }
    );
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

connectDB().then(() => {
  app.listen(PORT, () => console.log(`서버 실행 중: http://localhost:${PORT}`));
}).catch(err => {
  console.error('MongoDB 연결 실패:', err);
  process.exit(1);
});
