require('dotenv').config();
const bcrypt = require('bcryptjs');
const readline = require('readline');
const { db, initDb } = require('../index');

const MIN_PASSWORD_LENGTH = 12;

function prompt(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(question, ans => { rl.close(); resolve(ans.trim()); }));
}

async function askUsername(index) {
  while (true) {
    const username = (await prompt(`Admin ${index} username (email): `)).toLowerCase();
    if (username) return username;
    console.log('[seed] username cannot be empty. Try again.');
  }
}

async function askPassword(username) {
  while (true) {
    const password = await prompt(`Password for ${username} (min ${MIN_PASSWORD_LENGTH} chars): `);
    if (password.length >= MIN_PASSWORD_LENGTH) return password;
    console.log(`[seed] too short (${password.length}/${MIN_PASSWORD_LENGTH}). Try again.`);
  }
}

(async () => {
  await initDb();
  
  const existingRes = await db.execute('SELECT COUNT(*) AS n FROM users');
  const existing = existingRes.rows[0].n;
  
  if (existing > 0 && !process.argv.includes('--force')) {
    console.log(`[seed] users table already has ${existing} row(s). Pass --force to re-seed.`);
    process.exit(0);
  }

  const admins = [
    { user: process.env.ADMIN1_USER, password: process.env.ADMIN1_PASSWORD },
    { user: process.env.ADMIN2_USER, password: process.env.ADMIN2_PASSWORD },
    { user: process.env.ADMIN3_USER, password: process.env.ADMIN3_PASSWORD },
  ];

  for (let i = 0; i < admins.length; i++) {
    const admin = admins[i];
    const username = admin.user ? admin.user.toLowerCase() : await askUsername(i + 1);
    const password = admin.password || await askPassword(username);

    const hash = await bcrypt.hash(password, 12);
    await db.execute({
      sql: `INSERT INTO users (username, password_hash) VALUES (?, ?)
            ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash`,
      args: [username, hash]
    });
    console.log(`[seed] upserted ${username}`);
  }

  console.log('[seed] done.');
})();