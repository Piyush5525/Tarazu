// The smallest adapter that works, on the fictional checked shop. Copy the shape,
// not the data: in the app, `openShop` puts the fixture into an EMPTY TEST ledger
// with the app's own calls, and `read` turns that ledger into tarazu.shop-read/1.
//   node tools/check-adapter.mjs backend/shop/example-adapter.mjs
export async function openShop({ fixture, person }) {
  return {
    viewer: async (shopId) => (shopId === fixture.shop.id ? person : null), // person: { id, role, changes } from the login, or null
    read: async () => structuredClone(fixture),
  };
}
