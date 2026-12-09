import console from 'node:console';
import process from 'node:process';
import pg from 'pg';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://enerwise:enerwise@localhost:5432/enerwise';

const DISCOS = [
  ['ikeja-electric', 'Ikeja Electric', 'IE', ['Lagos (North)']],
  ['eko-electric', 'Eko Electricity Distribution Company', 'EKEDC', ['Lagos (South)']],
  [
    'abuja-electric',
    'Abuja Electricity Distribution Company',
    'AEDC',
    ['FCT', 'Kogi', 'Nasarawa', 'Niger'],
  ],
  [
    'ibadan-electric',
    'Ibadan Electricity Distribution Company',
    'IBEDC',
    ['Oyo', 'Ogun', 'Osun', 'Kwara'],
  ],
  [
    'benin-electric',
    'Benin Electricity Distribution Company',
    'BEDC',
    ['Edo', 'Delta', 'Ondo', 'Ekiti'],
  ],
  [
    'enugu-electric',
    'Enugu Electricity Distribution Company',
    'EEDC',
    ['Enugu', 'Anambra', 'Imo', 'Abia', 'Ebonyi'],
  ],
  [
    'port-harcourt-electric',
    'Port Harcourt Electricity Distribution Company',
    'PHED',
    ['Rivers', 'Bayelsa', 'Cross River', 'Akwa Ibom'],
  ],
  [
    'kano-electric',
    'Kano Electricity Distribution Company',
    'KEDCO',
    ['Kano', 'Katsina', 'Jigawa'],
  ],
  [
    'kaduna-electric',
    'Kaduna Electricity Distribution Company',
    'KAEDCO',
    ['Kaduna', 'Sokoto', 'Kebbi', 'Zamfara'],
  ],
  [
    'jos-electric',
    'Jos Electricity Distribution Company',
    'JED',
    ['Plateau', 'Bauchi', 'Benue', 'Gombe'],
  ],
  [
    'yola-electric',
    'Yola Electricity Distribution Company',
    'YEDC',
    ['Adamawa', 'Borno', 'Taraba', 'Yobe'],
  ],
];

const BANDS = ['A', 'B', 'C', 'D', 'E'];
const CLASSES = ['residential', 'commercial', 'industrial'];

const client = new pg.Client({ connectionString });
await client.connect();
try {
  for (const [code, name, shortName, states] of DISCOS) {
    await client.query(
      `INSERT INTO discos (code, name, short_name, states_served)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (code) DO NOTHING`,
      [code, name, shortName, JSON.stringify(states)]
    );
  }

  const { rows: discoRows } = await client.query('SELECT id FROM discos');
  let inserted = 0;

  for (const { id: discoId } of discoRows) {
    for (const band of BANDS) {
      for (const customerClass of CLASSES) {
        const existing = await client.query(
          `SELECT 1 FROM tariff_rates WHERE disco_id = $1 AND band = $2 AND customer_class = $3 LIMIT 1`,
          [discoId, band, customerClass]
        );
        if (existing.rowCount === 0) {
          await client.query(
            `INSERT INTO tariff_rates (
               disco_id, band, customer_class, rate_kobo_per_kwh, currency,
               effective_from, effective_to, source_url, verification_status, version
             ) VALUES ($1, $2, $3, NULL, 'NGN', '2026-01-01', NULL, NULL, 'unverified', 1)`,
            [discoId, band, customerClass]
          );
          inserted += 1;
        }
      }
    }
  }

  const adminEmails = (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  if (adminEmails.length > 0) {
    await client.query(`UPDATE users SET is_platform_admin = true WHERE email = ANY($1::text[])`, [
      adminEmails,
    ]);
  }

  console.log(
    `Seed complete: ${discoRows.length} DisCos, ${inserted} unverified placeholder tariff rows added.`
  );
} finally {
  await client.end();
}
