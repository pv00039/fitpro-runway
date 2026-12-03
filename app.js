/* FITPRO Active — Runway "Try the Look" */
(() => {
  const LOOKS = [
    { name: "Sunbeam",   color: "#F6C21B", img: "images/cutout-01-sunbeam.webp",   foot: 4.1, pins: { bra: [48.5, 27.3], short: [50.1, 45.4] } },
    { name: "Sky",       color: "#A9D2EF", img: "images/cutout-02-sky.webp",       foot: 1.4, pins: { bra: [65.9, 25.2], short: [64.3, 45.4] } },
    { name: "Evergreen", color: "#1F6B3F", img: "images/cutout-03-evergreen.webp", foot: 2.6, pins: { bra: [41.4, 27.3], short: [47.9, 45.4] } },
    { name: "Volt",      color: "#B6F01E", img: "images/cutout-04-volt.webp",      foot: 3.3, pins: { bra: [59.6, 25.2], short: [58.0, 45.4] } },
    { name: "Blush",     color: "#F2A3B5", img: "images/cutout-05-blush.webp",     foot: 4.2, pins: { bra: [57.4, 29.3], short: [52.5, 39.4] } },
    { name: "Cloud",     color: "#ECEBE6", img: "images/cutout-06-cloud.webp",     foot: 1.0, pins: { bra: [62.1, 27.3], short: [62.1, 47.4] } },
  ];

  const PRODUCTS = {
    bra:   { name: "Sculpt Sports Bra",      price: 48, desc: "Racerback, medium support. Buttery 4-way stretch with removable cups.", zoom: "bra" },
    short: { name: "Sculpt High-Rise Short", price: 52, desc: "5\" inseam, squat-proof double layer, sculpting waistband with no front seam.", zoom: "short" },
    set:   { name: "The Sculpt Set",         price: 90, desc: "Bra and short in a matched colourway. Save $10 over buying separately.", zoom: null },
  };
  const SIZES = ["XS", "S", "M", "L", "XL"];
  const DURATION = 5500;
  const FREE_SHIP = 100;

  const $ = (s) => document.querySelector(s);
  const track = $("#track"), segs = $("#segments"), shopRow = $("#shopRow");
  const sheet = $("#sheet"), cart = $("#cart"), scrim = $("#scrim");
  const n = LOOKS.length;

  let active = 0, progress = 0, last = performance.now();
  let userPaused = false;
  let sheetState = null; // { productId, look, size }
  const bag = [];

  const money = (v) => `$${v.toFixed(2)}`;
  // zoomed crop on the actual garment, using the pin coordinate as the origin
  const cropStyle = (look, zoom) => {
    if (!zoom) return "object-fit:contain;padding:4px 0";
    const [x, y] = look.pins[zoom];
    return `transform-origin:${x}% ${y}%;transform:scale(1.6)`;
  };

  /* ---------- build looks ---------- */
  const cards = LOOKS.map((look, i) => {
    const el = document.createElement("div");
    el.className = "look";
    el.style.setProperty("--foot", `${look.foot}%`); // gap below the shoes, so the floor shadow sits under them
    el.setAttribute("role", "group");
    el.setAttribute("aria-roledescription", "slide");
    el.setAttribute("aria-label", `Look ${i + 1} of ${n}: ${look.name}`);
    el.innerHTML = `
      <div class="frame"><img src="${look.img}" alt="Model wearing the Sculpt Set in ${look.name}" ${i ? 'loading="lazy"' : ""} draggable="false"/></div>
      ${["bra", "short"].map((p, k) => `
        <button class="pin" style="--px:${look.pins[p][0]}%;--py:${look.pins[p][1]}%;--i:${k}" data-product="${p}" aria-label="Shop ${PRODUCTS[p].name}">
          ${k + 1}<span class="pin-label">${PRODUCTS[p].name} · ${money(PRODUCTS[p].price)}</span>
        </button>`).join("")}
      <span class="tag">${String(i + 1).padStart(2, "0")} — ${look.name}</span>`;
    el.addEventListener("click", (e) => {
      const pin = e.target.closest(".pin");
      if (pin) { e.stopPropagation(); openSheet(pin.dataset.product, i); return; }
      if (i !== active) goTo(i);
      else document.body.classList.add("focus");
    });
    track.appendChild(el);
    return el;
  });

  segs.innerHTML = LOOKS.map((l, i) => `
    <li class="seg" data-i="${i}">
      <div class="bar"><span></span></div>
      <div class="meta"><span class="num">${String(i + 1).padStart(2, "0")}</span><span class="name">${l.name}</span></div>
    </li>`).join("");
  const segEls = [...segs.children];
  segEls.forEach((s) => s.addEventListener("click", () => goTo(+s.dataset.i)));

  /* ---------- layout ---------- */
  const prevOffset = new Array(n).fill(null);
  let firstLayout = true;
  function layout() {
    const w = cards[0].offsetWidth;
    const narrow = innerWidth < 560;
    const wrapped = firstLayout ? [...cards] : []; // first paint: place cards without animating in
    if (firstLayout) cards.forEach((el) => el.classList.add("no-anim"));
    firstLayout = false;
    const spread = narrow ? [0, 0.82, 1.45, 2.0] : [0, 1.1, 2.05, 2.85];
    cards.forEach((el, i) => {
      let o = ((i - active + n + Math.floor(n / 2)) % n) - Math.floor(n / 2); // -3..2
      const a = Math.abs(o);
      // a card wrapping from one side to the other should teleport, not slide across
      if (prevOffset[i] !== null && Math.abs(o - prevOffset[i]) > 3) {
        el.classList.add("no-anim");
        wrapped.push(el);
      }
      prevOffset[i] = o;
      el.style.setProperty("--x", `${Math.sign(o) * spread[a] * w}px`);
      el.style.setProperty("--s", [1, 0.84, 0.72, 0.62][a]);
      el.style.setProperty("--b", `${[0, 1.5, 4, 8][a]}px`);
      el.style.setProperty("--o", [1, 0.9, 0.6, 0][a]);
      el.style.setProperty("--sat", [1, 0.9, 0.75, 0.6][a]);
      el.style.setProperty("--z", 10 - a);
      el.classList.toggle("is-active", a === 0);
      el.setAttribute("aria-hidden", a === 0 ? "false" : "true");
    });
    if (wrapped.length) { void track.offsetWidth; wrapped.forEach((el) => el.classList.remove("no-anim")); }
  }

  function goTo(i) {
    active = ((i % n) + n) % n;
    progress = 0;
    layout();
    segEls.forEach((s, k) => {
      s.classList.toggle("is-active", k === active);
      s.classList.toggle("is-done", k < active);
      s.querySelector("span").style.setProperty("--p", k < active ? 1 : 0);
    });
    const look = LOOKS[active];
    document.documentElement.style.setProperty("--accent", look.color);
    renderShop();
  }

  /* ---------- shop row ---------- */
  function renderShop() {
    const look = LOOKS[active];
    $("#shopTitle").textContent = `Look ${String(active + 1).padStart(2, "0")} — ${look.name}`;
    shopRow.innerHTML = Object.entries(PRODUCTS).map(([id, p], k) => `
      <button class="product" data-product="${id}" style="--i:${k}">
        <span class="thumb"><img src="${look.img}" alt="" style="${cropStyle(look, p.zoom)}"/></span>
        <span class="info"><div class="pname">${p.name}</div><div class="pprice">${money(p.price)} · ${look.name}</div></span>
        <span class="plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>
      </button>`).join("");
  }
  shopRow.addEventListener("click", (e) => {
    const b = e.target.closest(".product");
    if (b) openSheet(b.dataset.product, active);
  });

  /* ---------- product sheet ---------- */
  const swatchWrap = $("#swatches"), sizeWrap = $("#sizes"), addBtn = $("#addBtn");
  swatchWrap.innerHTML = LOOKS.map((l, i) => `<button class="swatch" style="--c:${l.color}" data-i="${i}" aria-label="${l.name}" aria-pressed="false"></button>`).join("");
  sizeWrap.innerHTML = SIZES.map((s) => `<button class="size" data-size="${s}" aria-pressed="false">${s}</button>`).join("");

  function renderSheet() {
    const { productId, look: li, size } = sheetState;
    const p = PRODUCTS[productId], look = LOOKS[li];
    $("#sheetName").textContent = p.name;
    $("#sheetPrice").textContent = money(p.price);
    $("#sheetDesc").textContent = p.desc;
    $("#sheetColour").textContent = look.name;
    $("#sizeNote").textContent = "— model wears S";
    const img = $("#sheetImg");
    img.src = look.img;
    img.style.cssText = cropStyle(look, p.zoom);
    swatchWrap.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.i === li));
    sizeWrap.querySelectorAll(".size").forEach((b) => b.setAttribute("aria-pressed", b.dataset.size === size));
    addBtn.disabled = !size;
    addBtn.textContent = size ? `Add to bag — ${money(p.price)}` : "Select a size";
  }
  function openSheet(productId, li) {
    sheetState = { productId, look: li, size: null };
    renderSheet();
    sheet.hidden = false;
    void sheet.offsetWidth; // commit hidden=false before animating
    sheet.classList.add("open");
    scrim.classList.add("on");
    setTimeout(() => sizeWrap.querySelector(".size").focus({ preventScroll: true }), 300);
  }
  function closeSheet() {
    sheet.classList.remove("open");
    setTimeout(() => { if (!sheet.classList.contains("open")) sheet.hidden = true; }, 550);
    if (!cart.classList.contains("open")) scrim.classList.remove("on");
    sheetState = null;
  }
  swatchWrap.addEventListener("click", (e) => {
    const b = e.target.closest(".swatch");
    if (!b || !sheetState) return;
    sheetState.look = +b.dataset.i;
    goTo(sheetState.look); // the runway follows the colour you pick
    renderSheet();
  });
  sizeWrap.addEventListener("click", (e) => {
    const b = e.target.closest(".size");
    if (!b || !sheetState) return;
    sheetState.size = b.dataset.size;
    renderSheet();
  });
  addBtn.addEventListener("click", () => {
    if (!sheetState?.size) return;
    const { productId, look, size } = sheetState;
    const key = `${productId}|${look}|${size}`;
    const hit = bag.find((x) => x.key === key);
    const before = subtotal();
    hit ? hit.qty++ : bag.push({ key, productId, look, size, qty: 1 });
    closeSheet();
    renderCart();
    bump();
    setTimeout(() => {
      openCart();
      if (before < FREE_SHIP && subtotal() >= FREE_SHIP) setTimeout(confetti, 350);
    }, 380);
  });
  $("#sheetClose").addEventListener("click", closeSheet);

  /* ---------- cart ---------- */
  const subtotal = () => bag.reduce((t, x) => t + PRODUCTS[x.productId].price * x.qty, 0);
  const count = () => bag.reduce((t, x) => t + x.qty, 0);
  function renderCart() {
    const sub = subtotal(), c = count();
    $("#cartQty").textContent = `(${c})`;
    const badge = $("#bagCount");
    badge.textContent = c;
    badge.classList.toggle("has", c > 0);
    $("#bagBtn").setAttribute("aria-label", `Bag, ${c} item${c === 1 ? "" : "s"}`);
    $("#cartTotal").textContent = `${money(sub)} USD`;
    $("#shipFill").style.width = `${Math.min(100, (sub / FREE_SHIP) * 100)}%`;
    $("#shipMsg").textContent = sub >= FREE_SHIP ? "You've got free standard shipping." : `Spend ${money(FREE_SHIP - sub)} more for free shipping`;
    $("#checkoutBtn").disabled = c === 0;
    const list = $("#cartList");
    if (!bag.length) { list.innerHTML = `<li class="cart-empty">Your bag is empty. Pick a look and tap a pin.</li>`; return; }
    list.innerHTML = bag.map((x, i) => {
      const p = PRODUCTS[x.productId], l = LOOKS[x.look];
      return `<li class="line">
        <div class="thumb"><img src="${l.img}" alt="" style="${cropStyle(l, p.zoom)}"/></div>
        <div class="info">
          <div class="top"><span>${p.name}</span><span>${money(p.price * x.qty)}</span></div>
          <div class="opts">${l.name} / ${x.size}</div>
          <div class="qty"><button data-a="dec" data-i="${i}" aria-label="Decrease">−</button><span>${x.qty}</span><button data-a="inc" data-i="${i}" aria-label="Increase">+</button></div>
          <button class="remove" data-a="rm" data-i="${i}">Remove</button>
        </div></li>`;
    }).join("");
  }
  $("#cartList").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]");
    if (!b) return;
    const item = bag[+b.dataset.i], before = subtotal();
    if (b.dataset.a === "inc") item.qty++;
    if (b.dataset.a === "dec") item.qty--;
    if (b.dataset.a === "rm" || item.qty < 1) bag.splice(+b.dataset.i, 1);
    renderCart(); bump();
    if (before < FREE_SHIP && subtotal() >= FREE_SHIP) confetti();
  });
  function openCart() {
    cart.hidden = false;
    void cart.offsetWidth;
    cart.classList.add("open");
    scrim.classList.add("on");
  }
  function closeCart() {
    cart.classList.remove("open");
    setTimeout(() => { if (!cart.classList.contains("open")) cart.hidden = true; }, 550);
    if (!sheet.classList.contains("open")) scrim.classList.remove("on");
  }
  $("#bagBtn").addEventListener("click", openCart);
  $("#cartClose").addEventListener("click", closeCart);
  $("#checkoutBtn").addEventListener("click", () => toast("Demo store — checkout is not connected yet."));
  scrim.addEventListener("click", () => { closeSheet(); closeCart(); });

  function bump() {
    const b = $("#bagCount");
    b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump");
  }
  let toastT;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2600);
  }
  function confetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const wrap = $("#confetti"), cols = LOOKS.map((l) => l.color).concat("#111");
    const ox = innerWidth - Math.min(420, innerWidth) / 2, oy = 110;
    for (let k = 0; k < 70; k++) {
      const i = document.createElement("i");
      i.style.background = cols[k % cols.length];
      i.style.left = `${ox}px`; i.style.top = `${oy}px`;
      wrap.appendChild(i);
      const ang = Math.random() * Math.PI * 2, v = 120 + Math.random() * 220;
      i.animate([
        { transform: "translate(0,0) rotate(0)", opacity: 1 },
        { transform: `translate(${Math.cos(ang) * v}px, ${Math.sin(ang) * v + 260}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
      ], { duration: 1200 + Math.random() * 700, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => i.remove();
    }
  }

  /* ---------- controls ---------- */
  const playBtn = $("#playBtn");
  playBtn.addEventListener("click", () => {
    userPaused = !userPaused;
    playBtn.classList.toggle("paused", userPaused);
    playBtn.setAttribute("aria-label", userPaused ? "Play slideshow" : "Pause slideshow");
  });
  $("#prevBtn").addEventListener("click", () => goTo(active - 1));
  $("#nextBtn").addEventListener("click", () => goTo(active + 1));
  $("#focusClose").addEventListener("click", () => document.body.classList.remove("focus"));

  addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (sheet.classList.contains("open")) closeSheet();
      else if (cart.classList.contains("open")) closeCart();
      else document.body.classList.remove("focus");
    }
    if (sheet.classList.contains("open") || cart.classList.contains("open")) return;
    if (e.key === "ArrowRight") goTo(active + 1);
    if (e.key === "ArrowLeft") goTo(active - 1);
  });

  // swipe on the stage
  let sx = null;
  const stage = $("#stage");
  stage.addEventListener("pointerdown", (e) => (sx = e.clientX));
  stage.addEventListener("pointerup", (e) => {
    if (sx === null) return;
    const dx = e.clientX - sx; sx = null;
    if (Math.abs(dx) > 45 && !document.body.classList.contains("focus")) goTo(active + (dx < 0 ? 1 : -1));
  });

  addEventListener("resize", layout);

  /* ---------- autoplay loop ---------- */
  function tick(now) {
    const dt = now - last; last = now;
    const halted = userPaused || document.hidden || document.body.classList.contains("focus")
      || sheet.classList.contains("open") || cart.classList.contains("open");
    if (!halted) {
      progress += dt / DURATION;
      if (progress >= 1) goTo(active + 1);
    }
    segEls[active].querySelector("span").style.setProperty("--p", Math.min(progress, 1));
    requestAnimationFrame(tick);
  }

  // preload the rest so neighbours are never blank
  LOOKS.forEach((l) => { const im = new Image(); im.src = l.img; });
  renderCart();
  goTo(0);
  requestAnimationFrame(tick);
})();
