// Island Cook owner dashboard: login and live orders.
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STATUSES = [['accepted', 'Accept'], ['preparing', 'Preparing'], ['ready', 'Ready'],
  ['completed', 'Completed'], ['cancelled', 'Cancel']];
let shop = null, orders = [], stopWatching = null;
const say = (text) => { $('#msg').textContent = text; };

function draw() {
  $('#orders').innerHTML = orders.map((o) => `<article>
    <b>#${esc(String(o.id).slice(-4))} · ${esc(o.customer_name)}</b>
    <p><a style="color:#fbbf24" href="tel:${esc(o.customer_phone)}">${esc(o.customer_phone)}</a>
      · ${esc(o.fulfilment)} · ${esc(o.payment_method)}</p>
    ${o.delivery_address ? `<p>${esc(o.delivery_address)}</p>` : ''}
    <p>${esc(o.note)}</p>
    <p>${o.total != null ? `<b>J$${Number(o.total).toLocaleString()}</b> · ` : ''}${esc(new Date(o.created_at).toLocaleString())}</p>
    <p>Status: <b>${esc(o.status)}</b></p>
    ${STATUSES.map(([value, label]) =>
      `<button data-id="${esc(o.id)}" data-status="${value}" class="${o.status === value ? 'on' : ''}">${label}</button>`).join('')}
    <button data-id="${esc(o.id)}" data-pay="${o.payment_status === 'paid' ? 'unpaid' : 'paid'}"
      class="${o.payment_status === 'paid' ? 'on' : ''}">${o.payment_status === 'paid' ? '✓ Paid' : 'Unpaid'}</button>
  </article>`).join('') || '<p>No orders yet.</p>';
}

// Reads every order, 1000 at a time
async function loadOrders() {
  if (!shop) return;
  try {
    const all = [];
    for (let from = 0; ; from += 1000) {
      const page = await run(db.from('orders').select('*').eq('shop_id', shop.id)
        .order('created_at', { ascending: false }).range(from, from + 999));
      all.push(...page);
      if (page.length < 1000) break;
    }
    orders = all; say(''); draw();
  } catch (err) { say('Could not load orders: ' + err.message); }
}

async function start() {
  try {
    const user = await api.getUser();
    shop = user ? await api.getMyShop() : null;
    $('#login').hidden = !!user;
    $('#newShop').hidden = !user || !!shop;
    $('#dash').hidden = !shop;
    $('#title').textContent = shop ? shop.name + ' orders' : user ? 'Set up your shop' : 'Owner login';
    if (!shop) return;
    await loadOrders();
    stopWatching?.();
    stopWatching = api.watchOrders(shop.id, loadOrders);
  } catch (err) { say(err.message); }
}

async function auth(action) {
  const f = $('#login');
  if (!f.reportValidity()) return;
  say('Please wait…');
  try {
    const data = await api[action](f.email.value.trim(), f.password.value);
    say(data.session ? '' : 'Check your email to confirm, then log in.');
    await start();
  } catch (err) { say(err.message); }
}
$('#login').onsubmit = (e) => { e.preventDefault(); auth('signIn'); };
$('#signup').onclick = () => auth('signUp');

$('#newShop').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  try { await api.createShop(f.shop.value.trim(), f.slug.value.trim()); await start(); }
  catch (err) { say(err.message); }
};

$('#orders').onclick = async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  b.disabled = true;
  try {
    if (b.dataset.status) await api.setOrderStatus(b.dataset.id, b.dataset.status);
    else await api.setPaymentStatus(b.dataset.id, b.dataset.pay);
    await loadOrders();
  } catch (err) { say('Could not update: ' + err.message); b.disabled = false; }
};
$('#refresh').onclick = loadOrders;
$('#logout').onclick = async () => { stopWatching?.(); await api.signOut(); location.reload(); };
// Backup for weak internet, in case the live connection drops
setInterval(loadOrders, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadOrders(); });
start();
