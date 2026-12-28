const fs = require('fs');
const init = require('sql.js');
init().then((SQL) => {
  const db = new SQL.Database(fs.readFileSync('data/yks.db'));
  const q = (s) => db.exec(s)[0]?.values || [];
  console.log('smoke subjects', JSON.stringify(q("SELECT id,name FROM subjects WHERE name LIKE 'Smoke%'")));
  console.log('smoke topics', JSON.stringify(q("SELECT id,name,subject_id FROM topics WHERE name LIKE 'Smoke%' LIMIT 10")));
  console.log('orphan progress', JSON.stringify(q("SELECT COUNT(*) FROM topic_progress WHERE topic_id NOT IN (SELECT id FROM topics)")));
  console.log('progress total', JSON.stringify(q("SELECT COUNT(*) FROM topic_progress")));
  console.log('recent smoke progress', JSON.stringify(q("SELECT p.id,p.topic_id,t.name,p.updated_at FROM topic_progress p LEFT JOIN topics t ON t.id=p.topic_id WHERE t.name LIKE 'Smoke%' ORDER BY p.updated_at DESC LIMIT 10")));
});
