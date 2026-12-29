/*! Crownwinter. Copyright (c) 2026 Drewsaffur14. All rights reserved. Not open source: see LICENSE. */
/* Accounts: where players' saves are kept. These are free public relays that anyone may use (the Nostr network), so
   there is nothing to sign up for or pay. Everything is encrypted on the player's own device before it is sent, and
   every save goes to all of them, so one or two may disappear without losing anything. Empty the list to turn accounts off. */
window.AM_STORE = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://nostr.mom',
  'wss://offchain.pub',
  'wss://nostr.bitcoiner.social',
  'wss://relay.damus.io',
  'wss://relay.ditto.pub',
  'wss://purplerelay.com'
];
