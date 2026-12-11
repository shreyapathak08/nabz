#!/usr/bin/env node
/**
 * Double-booking proof against a running Nabz API (local or live).
 *
 *   node scripts/race-test.mjs https://your-api.onrender.com
 *
 * 1. Finds the next free slot of the first doctor.
 * 2. Fires 50 "hold this slot" requests at exactly the same time  -> expect 1 x 201, 49 x 409.
 * 3. Fires 50 "confirm booking" requests with the winning hold    -> expect exactly 1 booking.
 * 4. Cancels that booking again so the demo data stays clean.
 *
 * Needs Node 18+ (built-in fetch). No dependencies.
 */
const API = (process.argv[2] || 'http://localhost:8080').replace(/\/$/, '');
const N = Number(process.argv[3] || 50);
const PHONE = '9899999999';

const j = (r) => r.json().catch(() => ({}));
const post = (path, body) =>
  fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function tally(results) {
  return results.reduce((acc, s) => ((acc[s] = (acc[s] || 0) + 1), acc), {});
}

async function main() {
  console.log(`\nNabz double-booking test against ${API}\n`);
  const doctors = await j(await fetch(`${API}/api/public/doctors`));
  const doctor = doctors.find((d) => d.nextAvailable);
  if (!doctor) throw new Error('No doctor has a free slot in the booking window.');
  const slotStart = doctor.nextAvailable;
  console.log(`Target: ${doctor.name}, slot ${slotStart}`);

  // --- Round 1: N people try to hold the same slot at once
  const holdResponses = await Promise.all(
    Array.from({ length: N }, () => post('/api/public/holds', { doctorId: doctor.id, slotStart })),
  );
  const holdStatuses = holdResponses.map((r) => r.status);
  const winner = holdResponses.find((r) => r.status === 201);
  console.log(`\n[1] ${N} simultaneous holds  ->`, tally(holdStatuses));
  if (!winner) throw new Error('Nobody got the hold – is the slot really free?');
  const { holdToken } = await j(winner);

  // --- Round 2: N simultaneous confirmations using the one valid hold
  const confirmResponses = await Promise.all(
    Array.from({ length: N }, (_, i) =>
      post('/api/public/bookings', {
        holdToken,
        name: `Race Tester ${i}`,
        phone: PHONE,
        age: 30,
        gender: 'Other',
        reason: 'Automated double-booking test',
      }),
    ),
  );
  const confirmStatuses = confirmResponses.map((r) => r.status);
  console.log(`[2] ${N} simultaneous confirms ->`, tally(confirmStatuses));

  const booked = confirmResponses.filter((r) => r.status === 201);
  const ok1 = holdStatuses.filter((s) => s === 201).length === 1;
  const ok2 = booked.length === 1;

  // --- Clean up
  if (booked.length) {
    const b = await j(booked[0]);
    await post(`/api/public/bookings/${b.code}/cancel`, { phone: PHONE });
    console.log(`[3] Cleaned up booking ${b.code}`);
  }

  console.log(
    ok1 && ok2
      ? '\n✅ PASS – exactly one person got the slot, every other request was rejected.\n'
      : '\n❌ FAIL – more than one request succeeded.\n',
  );
  process.exit(ok1 && ok2 ? 0 : 1);
}

main().catch((e) => {
  console.error('Test could not run:', e.message);
  process.exit(2);
});
