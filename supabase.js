// Island Cook: database connection and helpers.
// Load the Supabase library (supabase-js v2) BEFORE this file.
const SUPABASE_URL = 'https://lsgyuwvssxsqgpssyyar.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_mC-YXc7n3zgEGxAxiDur7g__pNbcQX0'; // public key, safe in the browser

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Returns the data, or throws so the screen can show a message
async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

const api = {
  // ----- Customers -----
  listShops: () => run(db.from('shops').select('*').eq('is_active', true).order('name')),
  getShop: (slug) => run(db.from('shops').select('*').eq('slug', slug).maybeSingle()),
  getMenu: (shopId) =>
    run(db.from('menu_items').select('*').eq('shop_id', shopId).order('category').order('name')),

  // cart = [{ id, quantity }]. The database sets the prices and total.
  placeOrder: (o) => run(db.rpc('place_order', {
    p_shop_id: o.shopId,
    p_customer_name: o.name,
    p_customer_phone: o.phone,
    p_fulfilment: o.fulfilment,          // 'pickup' or 'delivery'
    p_payment_method: o.paymentMethod,   // 'cash' or 'online'
    p_items: o.cart.map((i) => ({ item_id: i.id, quantity: i.quantity })),
    p_delivery_address: o.address || null,
    p_note: o.note || null
  })),

  // ----- Owner login -----
  signUp: (email, password) => run(db.auth.signUp({ email, password })),
  signIn: (email, password) => run(db.auth.signInWithPassword({ email, password })),
  signOut: async () => { const { error } = await db.auth.signOut(); if (error) throw error; },
  getUser: async () => (await db.auth.getSession()).data.session?.user ?? null,

  // ----- Owner dashboard -----
  getMyShop: async () => {
    const user = await api.getUser();
    if (!user) return null;
    const shops = await run(db.from('shops').select('*').eq('owner_id', user.id).limit(1));
    return shops[0] ?? null;
  },
  createShop: (name, slug) => run(db.from('shops').insert({ name, slug }).select().single()),
  updateShop: (id, changes) => run(db.from('shops').update(changes).eq('id', id).select().single()),

  addItem: (item) => run(db.from('menu_items').insert(item).select().single()),
  updateItem: (id, changes) =>
    run(db.from('menu_items').update(changes).eq('id', id).select().single()),
  deleteItem: (id) => run(db.from('menu_items').delete().eq('id', id)),

  getOrders: (shopId) => run(db.from('orders').select('*').eq('shop_id', shopId)
    .order('created_at', { ascending: false }).limit(100)),
  setOrderStatus: (id, status) =>
    run(db.from('orders').update({ status }).eq('id', id).select().single()),
  setPaymentStatus: (id, payment_status) =>
    run(db.from('orders').update({ payment_status }).eq('id', id).select().single()),

  // Live orders. Returns a function that stops listening.
  watchOrders: (shopId, onChange) => {
    const channel = db.channel('orders-' + shopId)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: 'shop_id=eq.' + shopId },
        onChange)
      .subscribe();
    return () => db.removeChannel(channel);
  }
};
