// Central list of store types and what each can do.
// Screens ask for a capability (can this store rent?), not for a type name.
// Mirror of backend src/config/storeTypes.js — keep the two in step.
// Unknown or empty type behaves like a product store.

const CAPS = {
  product: { buy: true, rent: false, booking: false },
  service: { buy: false, rent: false, booking: true },
  rental:  { buy: true, rent: true, booking: false },
};

export function normalizeStoreType(type) {
  return Object.prototype.hasOwnProperty.call(CAPS, type) ? type : 'product';
}

export function getCapabilities(type) {
  return { ...CAPS[normalizeStoreType(type)] };
}

export function can(type, capability) {
  return !!getCapabilities(type)[capability];
}
