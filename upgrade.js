// Island Cook add-ons. Loads after app.js and leaves it unchanged.
(() => {
  // 1. Loading splash
  const hideAppLoader = () => document.querySelector('#app-loader')?.classList.add('done');
  window.hideAppLoader = hideAppLoader;
  const menuBox = document.querySelector('#menu');
  new MutationObserver((_, watcher) => { hideAppLoader(); watcher.disconnect(); })
    .observe(menuBox, { childList: true });
  setTimeout(hideAppLoader, 7000); // never hang

  // 2. Pill buttons in place of dropdowns
  const selects = [...document.querySelectorAll('#custom select, #checkout select')];
  function drawChips(select) {
    let box = select.parentElement.querySelector('.chips');
    if (!box) { box = document.createElement('div'); box.className = 'chips'; select.after(box); }
    box.replaceChildren(...[...select.options].map((option) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.textContent = option.text;
      chip.setAttribute('aria-pressed', option.value === select.value);
      chip.onclick = () => { select.value = option.value; drawChips(select); };
      return chip;
    }));
  }
  selects.forEach((s) => {
    drawChips(s);
    new MutationObserver(() => drawChips(s)).observe(s, { childList: true });
  });
  // app.js resets the popup each time it opens, so redraw after that
  document.addEventListener('click', (e) => {
    if (e.target.closest('button[data-add]')) selects.forEach(drawChips);
  });

  // 4. Remember orders on this phone
  const KEY = 'islandCookOrders';
  const slug = new URLSearchParams(location.search).get('shop') || APP.defaultShop;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = (list) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch {} };

  function drawOrders() {
    const box = document.querySelector('#myOrders');
    const mine = read().filter((o) => o.slug === slug).slice(0, 5);
    box.hidden = !mine.length;
    box.innerHTML = '<h3>Your recent orders</h3>' + mine.map((o) =>
      `<p><b>#${esc(o.id.slice(-4))}</b> ${esc(formatPrice(o.total))}
       <small>${esc(o.items)}</small><small>Sent ${esc(new Date(o.at).toLocaleString())}</small></p>`
    ).join('') + '<button type="button" id="clearOrders">Clear this list</button>';
    box.querySelector('#clearOrders').onclick = () => {
      write(read().filter((o) => o.slug !== slug)); drawOrders();
    };
  }

  const sendOrder = api.placeOrder;
  api.placeOrder = async (order) => {
    const items = order.cart.map((i) => `${i.quantity}x ${i.name}`).join(', ');
    const total = order.cart.reduce((a, i) => a + i.price * i.quantity, 0);
    const id = await sendOrder(order);
    write([{ id: String(id), slug, items, total, at: Date.now() }, ...read()].slice(0, 20));
    drawOrders();
    return id;
  };
  drawOrders();
})();
