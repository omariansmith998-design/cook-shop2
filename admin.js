// Replace with your island-cook Supabase URL & Anon Key if not loaded from supabase.js
const SUPABASE_URL = window.SUPABASE_URL || "https://lsgyuwvssxsqgpssyyar.supabase.co";
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "YOUR_SUPABASE_ANON_KEY";
const sb = window.supabaseClient || supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let isPlatformAdmin = false;
let currentShop = null;
let allShops = [];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// ---- Helpers ----
function slugify(str) {
  return (str || "")
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
}

function formatDateTime(ts) {
  if (!ts) return "";
  return new Date(ts).toLocaleString("en-JM", {
    timeZone: "America/Jamaica",
    dateStyle: "medium",
    timeStyle: "short"
  });
}

// Auto-generate slug on first-time setup and developer create form
document.getElementById("setupShopName").addEventListener("input", (e) => {
  const slug = slugify(e.target.value);
  document.getElementById("setupShopSlug").value = slug;
  document.getElementById("slugPreview").textContent = `Storefront URL: ?shop=${slug || "..."}`;
});
document.getElementById("setupShopSlug").addEventListener("input", (e) => {
  document.getElementById("slugPreview").textContent = `Storefront URL: ?shop=${slugify(e.target.value) || "..."}`;
});
document.getElementById("devNewName").addEventListener("input", (e) => {
  document.getElementById("devNewSlug").value = slugify(e.target.value);
});

// Auto-switch modifier group when category changes (no ketchup/gravy on drinks!)
document.getElementById("dishCategory").addEventListener("change", (e) => {
  const modSelect = document.getElementById("dishModifierGroup");
  if (e.target.value === "Drinks") modSelect.value = "drink";
  else if (e.target.value === "Desserts") modSelect.value = "none";
  else modSelect.value = "food";
});

// ---- Tabs ----
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.remove("hidden");
    if (btn.dataset.tab === "developer") loadDevDashboard();
    if (btn.dataset.tab === "orders") loadOrders();
    if (btn.dataset.tab === "menu") loadMenu();
  });
});

// ---- Auth ----
document.getElementById("authForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) document.getElementById("authMsg").textContent = error.message;
  else initSession();
});

document.getElementById("btnSignUp").addEventListener("click", async () => {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  if (!email || !password) return showToast("Enter email and password first.");
  const { error } = await sb.auth.signUp({ email, password });
  document.getElementById("authMsg").textContent = error
    ? error.message
    : "Account created! Check your email or sign in.";
});

document.getElementById("btnLogout").addEventListener("click", async () => {
  await sb.auth.signOut();
  location.reload();
});

// ---- Init ----
async function initSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    document.getElementById("authView").classList.remove("hidden");
    document.getElementById("setupView").classList.add("hidden");
    document.getElementById("appView").classList.add("hidden");
    return;
  }
  currentUser = session.user;
  document.getElementById("authView").classList.add("hidden");

  // Check if platform admin (developer)
  const { data: adminRow } = await sb
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", currentUser.id)
    .maybeSingle();
  isPlatformAdmin = Boolean(adminRow);
  if (isPlatformAdmin) document.getElementById("devTabBtn").classList.remove("hidden");

  // Load owner's shop
  const { data: shops } = await sb
    .from("shops")
    .select("*")
    .eq("owner_id", currentUser.id)
    .limit(1);

  if (!shops || shops.length === 0) {
    if (isPlatformAdmin) {
      const { data: anyShop } = await sb.from("shops").select("*").limit(1);
      if (anyShop && anyShop.length > 0) {
        loadShopIntoUI(anyShop[0], false);
        return;
      }
    }
    document.getElementById("setupView").classList.remove("hidden");
    return;
  }

  loadShopIntoUI(shops[0], false);
}

// ---- First-time shop creation ----
document.getElementById("setupForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("setupShopName").value.trim();
  const slug = slugify(document.getElementById("setupShopSlug").value);
  if (!slug) return showToast("Please enter a valid link name.");

  const { data, error } = await sb
    .from("shops")
    .insert({ name, slug, owner_id: currentUser.id, is_active: true })
    .select()
    .single();

  if (error) return showToast(error.message);
  document.getElementById("setupView").classList.add("hidden");
  loadShopIntoUI(data, false);
});

// ---- Load Active Shop into UI ----
function loadShopIntoUI(shop, impersonating = false) {
  currentShop = shop;
  document.getElementById("appView").classList.remove("hidden");
  document.getElementById("activeShopTitle").textContent = shop.name;
  const statusBadge = document.getElementById("activeShopStatus");
  statusBadge.textContent = shop.is_active === false ? "Paused" : "Active";
  statusBadge.className = `badge ${shop.is_active === false ? "red" : "green"}`;

  const storefrontUrl = `${window.location.origin}/?shop=${shop.slug}`;
  document.getElementById("viewStorefrontLink").href = storefrontUrl;

  const banner = document.getElementById("devImpersonateBanner");
  if (impersonating) {
    document.getElementById("impersonateShopName").textContent = shop.name;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }

  fillSettingsForm(shop, storefrontUrl);
  renderHoursEditor(shop.settings?.hours || {});
  loadOrders();
  loadMenu();
}

document.getElementById("btnBackToDev").addEventListener("click", () => {
  document.getElementById("devTabBtn").click();
});

// ---- Orders ----
async function loadOrders() {
  if (!currentShop) return;
  const { data, error } = await sb
    .from("orders")
    .select("*")
    .eq("shop_id", currentShop.id)
    .order("created_at", { ascending: false });

  const container = document.getElementById("ordersList");
  if (error) {
    container.innerHTML = `<div class="card"><p class="muted">${error.message}</p></div>`;
    return;
  }
  if (!data || data.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">No orders yet.</p></div>`;
    return;
  }

  container.innerHTML = data.map((o) => {
    const items = Array.isArray(o.items)
      ? o.items.map((i) => `${i.qty || 1}x ${i.name}`).join(", ")
      : JSON.stringify(o.items || "");
    const status = o.status || "New";
    return `
      <div class="card">
        <div class="row between">
          <strong>${o.customer_name || "Customer"}</strong>
          <span class="badge amber">${status}</span>
        </div>
        <p class="muted" style="margin:4px 0;">${formatDateTime(o.created_at)} • ${o.customer_phone || ""}</p>
        <p style="margin:6px 0;">${items}</p>
        <div class="row between" style="margin-top:8px;">
          <strong>JMD $${o.total || 0}</strong>
          <div class="row">
            ${["Preparing", "Ready", "Completed"].map((st) =>
              `<button class="secondary small" onclick="updateOrderStatus('${o.id}', '${st}')">${st}</button>`
            ).join("")}
          </div>
        </div>
      </div>`;
  }).join("");
}

window.updateOrderStatus = async (orderId, status) => {
  const { error } = await sb.from("orders").update({ status }).eq("id", orderId);
  if (error) return showToast(error.message);
  showToast(`Order marked ${status}`);
  loadOrders();
};

document.getElementById("btnRefreshOrders").addEventListener("click", loadOrders);

// ---- Media Upload (cookshop-media) ----
async function uploadMediaFile(file) {
  if (!file || !currentShop) return null;
  const ext = file.name.split(".").pop();
  const path = `${currentShop.id}/${Date.now()}.${ext}`;
  const { error } = await sb.storage.from("cookshop-media").upload(path, file, { upsert: true });
  if (error) {
    showToast("Upload failed: " + error.message);
    return null;
  }
  const { data } = sb.storage.from("cookshop-media").getPublicUrl(path);
  return data.publicUrl;
}

document.getElementById("dishPhotoFile").addEventListener("change", async (e) => {
  const url = await uploadMediaFile(e.target.files[0]);
  if (url) {
    document.getElementById("dishPhotoUrl").value = url;
    const prev = document.getElementById("dishPhotoPreview");
    prev.src = url;
    prev.classList.remove("hidden");
    showToast("Photo uploaded!");
  }
});

document.getElementById("setBannerFile").addEventListener("change", async (e) => {
  const url = await uploadMediaFile(e.target.files[0]);
  if (url) {
    document.getElementById("setBannerUrl").value = url;
    const prev = document.getElementById("setBannerPreview");
    prev.src = url;
    prev.classList.remove("hidden");
    showToast("Banner uploaded!");
  }
});

// ---- Menu CRUD ----
async function loadMenu() {
  if (!currentShop) return;
  const { data } = await sb
    .from("menu_items")
    .select("*")
    .eq("shop_id", currentShop.id)
    .order("category", { ascending: true });

  const container = document.getElementById("menuList");
  if (!data || data.length === 0) {
    container.innerHTML = `<div class="card"><p class="muted">No menu items yet. Add one above.</p></div>`;
    return;
  }
  container.innerHTML = data.map((item) => `
    <div class="card">
      <div class="row between">
        <div>
          <strong>${item.name}</strong>
          <span class="badge">${item.category || "Mains"}</span>
          <span class="badge ${item.is_available === false ? "red" : "green"}">${item.is_available === false ? "Sold Out" : "In Stock"}</span>
          <p class="muted" style="margin:4px 0;">JMD $${item.price} • Modifiers: ${item.modifier_group || "food"}</p>
        </div>
        <div class="row">
          <button class="secondary small" onclick='editDish(${JSON.stringify(item).replace(/'/g, "&apos;")})'>Edit</button>
          <button class="danger small" onclick="deleteDish('${item.id}')">Delete</button>
        </div>
      </div>
    </div>
  `).join("");
}

document.getElementById("dishForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("dishId").value;
  const payload = {
    shop_id: currentShop.id,
    name: document.getElementById("dishName").value.trim(),
    category: document.getElementById("dishCategory").value,
    price: Number(document.getElementById("dishPrice").value),
    description: document.getElementById("dishDesc").value.trim(),
    modifier_group: document.getElementById("dishModifierGroup").value,
    is_available: document.getElementById("dishAvailable").value === "true",
    image_url: document.getElementById("dishPhotoUrl").value || null
  };

  const { error } = id
    ? await sb.from("menu_items").update(payload).eq("id", id)
    : await sb.from("menu_items").insert(payload);

  if (error) return showToast(error.message);
  showToast(id ? "Item updated!" : "Item added!");
  resetDishForm();
  loadMenu();
});

window.editDish = (item) => {
  document.getElementById("dishFormTitle").textContent = `Edit: ${item.name}`;
  document.getElementById("dishId").value = item.id;
  document.getElementById("dishName").value = item.name || "";
  document.getElementById("dishCategory").value = item.category || "Mains";
  document.getElementById("dishPrice").value = item.price || 0;
  document.getElementById("dishDesc").value = item.description || "";
  document.getElementById("dishModifierGroup").value = item.modifier_group || (item.category === "Drinks" ? "drink" : "food");
  document.getElementById("dishAvailable").value = item.is_available === false ? "false" : "true";
  document.getElementById("dishPhotoUrl").value = item.image_url || "";
  const prev = document.getElementById("dishPhotoPreview");
  if (item.image_url) { prev.src = item.image_url; prev.classList.remove("hidden"); }
  else prev.classList.add("hidden");
  document.getElementById("btnCancelDishEdit").classList.remove("hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
};

window.deleteDish = async (id) => {
  if (!confirm("Delete this menu item?")) return;
  const { error } = await sb.from("menu_items").delete().eq("id", id);
  if (error) return showToast(error.message);
  showToast("Item deleted");
  loadMenu();
};

function resetDishForm() {
  document.getElementById("dishForm").reset();
  document.getElementById("dishId").value = "";
  document.getElementById("dishPhotoUrl").value = "";
  document.getElementById("dishPhotoPreview").classList.add("hidden");
  document.getElementById("dishFormTitle").textContent = "Add New Dish / Drink";
  document.getElementById("btnCancelDishEdit").classList.add("hidden");
}
document.getElementById("btnCancelDishEdit").addEventListener("click", resetDishForm);

// ---- Hours & Dates ----
function renderHoursEditor(hoursObj) {
  const container = document.getElementById("hoursContainer");
  container.innerHTML = DAYS.map((day) => {
    const h = hoursObj[day] || { open: "08:30", close: "18:00", closed: false };
    return `
      <div class="hour-row">
        <strong>${day}</strong>
        <input type="time" data-day="${day}" data-field="open" value="${h.open}" />
        <input type="time" data-day="${day}" data-field="close" value="${h.close}" />
        <label style="margin:0; display:flex; align-items:center; gap:6px;">
          <input type="checkbox" style="width:auto;" data-day="${day}" data-field="closed" ${h.closed ? "checked" : ""} /> Closed
        </label>
      </div>`;
  }).join("");
}

document.getElementById("btnSaveHours").addEventListener("click", async () => {
  const hours = {};
  DAYS.forEach((day) => {
    hours[day] = {
      open: document.querySelector(`[data-day="${day}"][data-field="open"]`).value,
      close: document.querySelector(`[data-day="${day}"][data-field="close"]`).value,
      closed: document.querySelector(`[data-day="${day}"][data-field="closed"]`).checked
    };
  });
  const settings = {
    ...(currentShop.settings || {}),
    hours,
    manual_status: document.getElementById("manualOpenStatus").value,
    special_closed_date: document.getElementById("specialClosedDate").value
  };
  const { data, error } = await sb.from("shops").update({ settings }).eq("id", currentShop.id).select().single();
  if (error) return showToast(error.message);
  currentShop = data;
  showToast("Hours & dates saved!");
});

// ---- Settings & QR ----
function fillSettingsForm(shop, storefrontUrl) {
  const s = shop.settings || {};
  document.getElementById("setShopName").value = shop.name || "";
  document.getElementById("setShopSlug").value = shop.slug || "";
  document.getElementById("setTagline").value = s.tagline || "";
  document.getElementById("setAccentColor").value = s.accent_color || "#f59e0b";
  document.getElementById("setPhone").value = s.phone || "";
  document.getElementById("setAddress").value = s.address || "";
  document.getElementById("setInstagram").value = s.instagram || "";
  document.getElementById("setTiktok").value = s.tiktok || "";
  document.getElementById("setFacebook").value = s.facebook || "";
  document.getElementById("setCashEnabled").value = s.cash_enabled === false ? "false" : "true";
  document.getElementById("setPaymentNote").value = s.payment_note || "";
  document.getElementById("manualOpenStatus").value = s.manual_status || "auto";
  document.getElementById("specialClosedDate").value = s.special_closed_date || "";

  const bannerPrev = document.getElementById("setBannerPreview");
  document.getElementById("setBannerUrl").value = s.banner_url || "";
  if (s.banner_url) { bannerPrev.src = s.banner_url; bannerPrev.classList.remove("hidden"); }
  else bannerPrev.classList.add("hidden");

  // Render QR
  const qrEl = document.getElementById("qrcode");
  qrEl.innerHTML = "";
  new QRCode(qrEl, { text: storefrontUrl, width: 160, height: 160 });
  document.getElementById("qrUrlText").textContent = storefrontUrl;
}

document.getElementById("settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const settings = {
    ...(currentShop.settings || {}),
    tagline: document.getElementById("setTagline").value.trim(),
    accent_color: document.getElementById("setAccentColor").value,
    phone: document.getElementById("setPhone").value.trim(),
    address: document.getElementById("setAddress").value.trim(),
    instagram: document.getElementById("setInstagram").value.trim(),
    tiktok: document.getElementById("setTiktok").value.trim(),
    facebook: document.getElementById("setFacebook").value.trim(),
    cash_enabled: document.getElementById("setCashEnabled").value === "true",
    payment_note: document.getElementById("setPaymentNote").value.trim(),
    banner_url: document.getElementById("setBannerUrl").value || null
  };
  const { data, error } = await sb
    .from("shops")
    .update({
      name: document.getElementById("setShopName").value.trim(),
      slug: slugify(document.getElementById("setShopSlug").value),
      settings
    })
    .eq("id", currentShop.id)
    .select()
    .single();
  if (error) return showToast(error.message);
  showToast("Shop settings saved!");
  loadShopIntoUI(data, !document.getElementById("devImpersonateBanner").classList.contains("hidden"));
});

document.getElementById("btnDownloadQR").addEventListener("click", () => {
  const canvas = document.querySelector("#qrcode canvas");
  if (!canvas) return showToast("QR code not ready yet.");
  const a = document.createElement("a");
  a.download = `${currentShop.slug}-qr.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
});

// ---- Developer Master Hub ----
async function loadDevDashboard() {
  if (!isPlatformAdmin) return;
  const { data: shops } = await sb.from("shops").select("*").order("created_at", { ascending: false });
  const { count: orderCount } = await sb.from("orders").select("*", { count: "exact", head: true });
  allShops = shops || [];
  document.getElementById("statTotalShops").textContent = allShops.length;
  document.getElementById("statTotalOrders").textContent = orderCount || 0;

  const list = document.getElementById("devShopsList");
  list.innerHTML = allShops.map((shop) => `
    <div class="card" style="background:var(--bg);">
      <div class="row between">
        <div>
          <strong>${shop.name}</strong>
          <span class="badge ${shop.is_active === false ? "red" : "green"}">${shop.is_active === false ? "Paused" : "Active"}</span>
          <p class="muted" style="margin:4px 0;">Slug: <code>${shop.slug}</code></p>
        </div>
        <div class="row">
          <button class="small" onclick="manageAsOwner('${shop.id}')">Manage Shop</button>
          <button class="secondary small" onclick="toggleShopActive('${shop.id}', ${shop.is_active === false})">${shop.is_active === false ? "Activate" : "Pause"}</button>
        </div>
      </div>
    </div>
  `).join("");
}

window.manageAsOwner = (shopId) => {
  const shop = allShops.find((s) => s.id === shopId);
  if (!shop) return;
  loadShopIntoUI(shop, true);
  document.querySelector('.tab-btn[data-tab="orders"]').click();
};

window.toggleShopActive = async (shopId, activate) => {
  const { error } = await sb.from("shops").update({ is_active: activate }).eq("id", shopId);
  if (error) return showToast(error.message);
  showToast(activate ? "Shop activated!" : "Shop paused.");
  loadDevDashboard();
};

document.getElementById("devCreateShopForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("devNewName").value.trim();
  const slug = slugify(document.getElementById("devNewSlug").value);
  const template = document.getElementById("devNewTemplate").value;

  const { data: newShop, error } = await sb
    .from("shops")
    .insert({ name, slug, owner_id: currentUser.id, is_active: true })
    .select()
    .single();
  if (error) return showToast(error.message);

  if (template === "jamaican") {
    await sb.from("menu_items").insert([
      { shop_id: newShop.id, name: "Brown Stew Chicken", category: "Mains", price: 1200, modifier_group: "food", is_available: true },
      { shop_id: newShop.id, name: "Curry Chicken", category: "Mains", price: 1200, modifier_group: "food", is_available: true },
      { shop_id: newShop.id, name: "Fried Dumplings (3)", category: "Sides", price: 300, modifier_group: "food", is_available: true },
      { shop_id: newShop.id, name: "Sorrel / Ginger Beer", category: "Drinks", price: 350, modifier_group: "drink", is_available: true }
    ]);
  }
  showToast(`Created ${name}!`);
  e.target.reset();
  loadDevDashboard();
});

initSession();
