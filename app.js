// Island Cook: customer menu, plate and checkout.
const $ = (s) => document.querySelector(s);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
let shop = null, menu = [], cart = [], category = 'All Items', picking = null;
const form = $('#checkout');

function toast(text) {
  const t = $('#toast');
  // show inside an open popup so it is not hidden behind it
  (document.querySelector('dialog[open]') || document.body).append(t);
  t.textContent = text; t.classList.add('show');
  clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('show'), 3500);
}

function drawMenu() {
  $('#tabs').innerHTML = APP.categories.map((c) =>
    `<button data-cat="${c}" class="${c === category ? 'on' : ''}">${c}</button>`).join('');
  const list = menu.filter((d) => category === 'All Items' || d.category === category);
  $('#menu').innerHTML = list.map((d) => `<article>
    ${d.image_url ? `<img src="${esc(d.image_url)}" alt="${esc(d.name)}" loading="lazy">` : ''}
    <div><span class="badge ${d.is_available ? '' : 'out'}">${d.is_available ? '● Available' : '● Sold out'}</span>
    <h3>${esc(d.name)}</h3><p>${esc(d.description)}</p>
    <div class="row"><b>${formatPrice(d.price)}</b>
    <button class="primary" data-add="${esc(d.id)}" ${d.is_available ? '' : 'disabled'}>+ Add to plate</button></div></div>
  </article>`).join('') || '<p>No dishes here yet.</p>';
}

function drawCart() {
  const total = cart.reduce((a, i) => a + i.price * i.quantity, 0);
  const count = cart.reduce((a, i) => a + i.quantity, 0);
  $('#bar').hidden = !count;
  $('#bar').textContent = `🛒 View plate (${count}) · ${formatPrice(total)}`;
  $('#total').textContent = formatPrice(total);
  $('#lines').innerHTML = cart.map((i, n) => `<div class="row">
    <span>${esc(i.name)}<small>${esc(i.extras)}</small></span>
    <span class="row"><button data-qty="-1" data-n="${n}" aria-label="Less">−</button>${i.quantity}
    <button data-qty="1" data-n="${n}" aria-label="More">+</button></span></div>`).join('')
    || '<p>Nothing here yet. Add a dish from the menu.</p>';
  form.hidden = !count;
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.cat) { category = b.dataset.cat; drawMenu(); }
  if (b.dataset.add) {
    picking = menu.find((d) => d.id === b.dataset.add);
    $('#customForm').reset();
    $('#customTitle').textContent = 'Customize: ' + picking.name;
    $('#custom').returnValue = '';
    $('#custom').showModal();
  }
  if (b.dataset.qty) {
    const i = cart[b.dataset.n];
    i.quantity = Math.min(50, i.quantity + Number(b.dataset.qty));
    if (i.quantity < 1) cart.splice(b.dataset.n, 1);
    drawCart();
  }
});
$('#bar').onclick = () => $('#drawer').showModal();
$('#close').onclick = () => $('#drawer').close();

$('#custom').addEventListener('close', () => {
  if ($('#custom').returnValue !== 'add') return;
  const f = new FormData($('#customForm'));
  const extras = [`Spice: ${f.get('spice')}`, `Gravy: ${f.get('gravy')}`,
    f.get('ketchup') && '+Ketchup', f.get('pepper') && '+Pepper', f.get('notes')].filter(Boolean).join(' | ');
  cart.push({ id: picking.id, name: picking.name, price: Number(picking.price), quantity: 1, extras });
  drawCart(); toast(`${picking.name} added to your plate`);
});

form.addEventListener('change', () => {
  const delivery = form.fulfilment.value === 'delivery';
  form.address.hidden = !delivery; form.address.required = delivery; $('#fee').hidden = !delivery;
});

form.onsubmit = async (e) => {
  e.preventDefault();
  if (!shop) return toast('Preview only. Set up the shop to take orders.');
  const note = cart.map((i) => `${i.quantity}x ${i.name}: ${i.extras}`).join('; ');
  if (note.length > 500) return toast('Too many notes. Please shorten them or split the order.');
  const button = form.querySelector('.primary');
  button.disabled = true;
  try {
    const id = await api.placeOrder({ shopId: shop.id, name: form.name.value.trim(),
      phone: form.phone.value.trim(), fulfilment: form.fulfilment.value,
      paymentMethod: form.payment.value, address: form.address.value.trim(), note, cart });
    cart = []; drawCart(); $('#drawer').close();
    toast(`Order sent! #${id.slice(-4)}`);
  } catch (err) { toast(err.message); }
  button.disabled = false;
};

async function start() {
  const f = $('#customForm');
  for (const key of ['gravy', 'spice']) f[key].innerHTML = APP[key].map((o) =>
    `<option ${o === 'Medium' ? 'selected' : ''}>${o}</option>`).join('');
  try {
    shop = await api.getShop(new URLSearchParams(location.search).get('shop') || APP.defaultShop);
    menu = shop ? await api.getMenu(shop.id) : STARTER_MENU;
  } catch { shop = null; menu = STARTER_MENU; toast('Could not reach the kitchen. Showing a preview.'); }
  const info = shop || STARTER_SHOP;
  $('#shopName').textContent = info.name;
  $('#tagline').textContent = shop ? shop.settings.tagline || '' : info.tagline;
  const banner = shop ? shop.settings.banner_url : IMG(STARTER_SHOP.banner, 1000);
  if (banner) $('#hero').style.backgroundImage = `linear-gradient(transparent,#0a0a0a),url("${encodeURI(banner)}")`;
  form.payment.innerHTML =
    (!shop || shop.accepts_cash ? '<option value="cash">Cash on delivery / pickup</option>' : '') +
    (shop?.accepts_online ? '<option value="online">Lynk / Bank transfer</option>' : '');
  drawMenu(); drawCart();
}
start();
