// Island Cook: app settings and starter content (from the old app).
const APP = {
  name: 'Island Cook', currency: 'JMD', defaultShop: 'mamas-yard',
  categories: ['All Items', 'Mains', 'Drinks', 'Snacks', 'Sides', 'Soups'],
  payments: { cash: true, online: false },
  orderSteps: ['new', 'accepted', 'preparing', 'ready', 'completed'],
  gravy: ['Normal', 'Extra Gravy', 'No Gravy / Dry', 'Gravy on Side'],
  spice: ['Mild', 'Medium', 'Hot & Spicy']
};
const STARTER_SHOP = { name: "Mama's Yard Cookshop", tagline: 'Authentic Jamaican Home-Style Flavours',
  banner: 'photo-1504674900247-0877df9cc836' };
const IMG = (id, w = 500) => `https://images.unsplash.com/${id}?auto=format&fit=crop&q=80&w=${w}`;
const dish = (id, name, price, category, photo, description) =>
  ({ id, name, price, category, description, image_url: IMG(photo), is_available: true });
const STARTER_MENU = [
  dish('1', 'Brown Stew Chicken', 1200, 'Mains', 'photo-1544025162-d76694265947', 'Slow-braised chicken in rich savory spices with carrots and butter beans.'),
  dish('2', 'Ackee & Saltfish', 1400, 'Mains', 'photo-1588166524941-3bf61a9c41db', 'Classic national dish sautéed with onions, tomatoes, and scotch bonnet peppers.'),
  dish('3', 'Fresh Soursop Juice', 500, 'Drinks', 'photo-1551024709-8f23befc6f87', 'Creamy soursop blended with nutmeg and condensed milk.'),
  dish('4', 'Fried Dumplings (4 Pack)', 400, 'Sides', 'photo-1509722747041-616f39b57569', 'Golden, crispy traditional fried Johnny cakes.')
];
const formatPrice = (n) => 'J$' + Number(n).toLocaleString('en-JM', { maximumFractionDigits: 2 });
