'use strict';

const crypto = require('crypto');

const token = () => crypto.randomBytes(18).toString('base64url');
const hoursAgo = (hours) => new Date(Date.now() - hours * 3600 * 1000).toISOString();

// Ten believable reports, including the demo pair from the pitch:
// a lost blue bottle in the library, and a found blue bottle in the reading room.
function demoItems() {
  return [
    {
      type: 'lost',
      name: 'Blue steel water bottle',
      category: 'Bottles & Lunchboxes',
      location: 'Library',
      event_time: hoursAgo(5),
      description:
        'Blue steel bottle, small dent near the bottom. There is a white sticker on the lid. I left it somewhere in the library during third period.',
      secret_detail: null,
      display_name: 'Ishaan',
      status: 'active',
      returned_at: null
    },
    {
      type: 'found',
      name: 'Blue bottle with sticker',
      category: 'Bottles & Lunchboxes',
      location: 'Library reading room',
      event_time: hoursAgo(2),
      description:
        'Blue metal bottle with a white sticker on the lid. Found on a table in the library reading room after lunch. It is with the librarian for now.',
      secret_detail: "Name 'ARYA' scratched under the base",
      display_name: 'Noor',
      status: 'active',
      returned_at: null
    },
    {
      type: 'lost',
      name: 'Black school backpack',
      category: 'Bags',
      location: 'Playground',
      event_time: hoursAgo(27),
      description:
        'Black school backpack with a broken left strap. My maths worksheet and a grey pencil case are inside. Last seen near the basketball court.',
      secret_detail: null,
      display_name: 'Anonymous',
      status: 'active',
      returned_at: null
    },
    {
      type: 'found',
      name: 'House keys with a red tag',
      category: 'Keys',
      location: 'Bus stop',
      event_time: hoursAgo(1.5),
      description:
        'Two keys on a ring with a red plastic tag. Found on the bench at the bus stop outside the school gate.',
      secret_detail: 'The red tag has a small crack on one edge',
      display_name: 'Meera',
      status: 'active',
      returned_at: null
    },
    {
      type: 'lost',
      name: 'Casio calculator',
      category: 'Books & Stationery',
      location: 'Classroom block',
      event_time: hoursAgo(9),
      description:
        'Casio fx-82MS calculator. My name is written on the back in blue marker. It went missing after the maths test.',
      secret_detail: null,
      display_name: 'Dev',
      status: 'active',
      returned_at: null
    },
    {
      type: 'found',
      name: 'Grey hoodie',
      category: 'Clothing',
      location: 'Playground',
      event_time: hoursAgo(30),
      description:
        'Plain grey hoodie, size M, left on the bench near the basketball court. Clean, no name inside.',
      secret_detail: 'There is a bus ticket in the front pocket',
      display_name: 'Anonymous',
      status: 'active',
      returned_at: null
    },
    {
      type: 'lost',
      name: 'Black smartphone',
      category: 'Phones & Gadgets',
      location: 'Canteen',
      event_time: hoursAgo(3),
      description:
        'Black phone in a clear case. The screen has a cracked corner and the lock screen is a photo of a dog.',
      secret_detail: null,
      display_name: 'Anonymous',
      status: 'active',
      returned_at: null
    },
    {
      type: 'found',
      name: 'Silver folding umbrella',
      category: 'Other',
      location: 'School gate',
      event_time: hoursAgo(6),
      description:
        'Silver folding umbrella with a black handle, left by the school gate after the rain. Keeping it dry in the office.',
      secret_detail: null,
      display_name: 'Ayaan',
      status: 'active',
      returned_at: null
    },
    {
      type: 'lost',
      name: 'Blue lunchbox',
      category: 'Bottles & Lunchboxes',
      location: 'Canteen',
      event_time: hoursAgo(20),
      description:
        'Blue lunchbox with a star sticker inside the lid. I think I left it on the corner table in the canteen.',
      secret_detail: null,
      display_name: 'Zoya',
      status: 'active',
      returned_at: null
    },
    {
      type: 'found',
      name: 'Brown leather wallet',
      category: 'Wallets & Cards',
      location: 'Market',
      event_time: hoursAgo(48),
      description:
        'Brown leather wallet with a bus pass inside. Handed back to its owner at the school office on the same afternoon.',
      secret_detail: 'Bus pass in the front flap',
      display_name: 'Office',
      status: 'returned',
      returned_at: hoursAgo(40)
    }
  ];
}

function seedIfEmpty(db) {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM items').get();
  if (count > 0) return;

  const insert = db.prepare(`
    INSERT INTO items
      (type, name, category, location, event_time, description, photo, secret_detail,
       display_name, status, manage_token, created_at, returned_at)
    VALUES
      (@type, @name, @category, @location, @event_time, @description, NULL, @secret_detail,
       @display_name, @status, @manage_token, @created_at, @returned_at)
  `);

  const rows = demoItems().map((item) => ({
    ...item,
    manage_token: token(),
    created_at: item.event_time
  }));

  db.transaction((items) => {
    for (const item of items) insert.run(item);
  })(rows);

  console.log(`Claimcheck: seeded ${rows.length} items.`);
}

module.exports = { seedIfEmpty, demoItems };
