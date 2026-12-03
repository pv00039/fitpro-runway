/* FITPRO Runway — "Try the Look" section
   Carousel + shoppable pins + size sheet + bag drawer on the Shopify AJAX Cart API. */
(() => {
  if (window.FitproRunway) return; // script included twice (two sections) — boot once
  const instances = new Map();

  class FitproRunway {
    constructor(root) {
      this.root = root;
      this.data = JSON.parse(root.querySelector("[data-fr-data]").textContent);
      this.looks = this.data.looks;
      this.n = this.looks.length;
      this.cards = [...root.querySelectorAll("[data-fr-look]")];
      this.segs = [...root.querySelectorAll("[data-fr-seg]")];
      this.active = 0;
      this.progress = 0;
      this.userPaused = false;
      this.editorPaused = false;
      this.prevOffset = new Array(this.n).fill(null);
      this.firstLayout = true;
      this.sheetState = null;
      this.cart = null;
      this.money = new Intl.NumberFormat(this.data.locale || undefined, { style: "currency", currency: this.data.currency || "USD" });

      // overlays live on <body> so theme stacking contexts can't trap them
      this.portal = ["[data-fr-scrim]", "[data-fr-sheet]", "[data-fr-cart]", "[data-fr-toast]"].map((s) => {
        const el = root.querySelector(s);
        el.classList.add("fr-portal");
        document.body.appendChild(el);
        return el;
      });
      [this.scrim, this.sheet, this.cartEl, this.toastEl] = this.portal;
      this.q = (s) => this.sheet.querySelector(s);
      this.c = (s) => this.cartEl.querySelector(s);

      if (!this.n) return;
      this.bind();
      this.goTo(0);
      this.last = performance.now();
      this.raf = requestAnimationFrame((t) => this.tick(t));
    }

    /* ---------- helpers ---------- */
    fmt(cents) { return this.money.format(cents / 100); }
    pad(i) { return String(i + 1).padStart(2, "0"); }
    optIndex(p, re) { return (p.options || []).findIndex((o) => re.test(o)); }
    colourIdx(p) { return this.optIndex(p, /colou?r|shade/i); }
    sizeIdx(p) { return this.optIndex(p, /size/i); }
    eq(a, b) { return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase(); }
    lookForColour(value) { return this.looks.findIndex((l) => this.eq(l.colorValue, value) || this.eq(l.name, value)); }
    /** zoomed crop on the garment, using the pin as transform origin */
    crop(lookIdx, slot) {
      const l = this.looks[lookIdx];
      if (!l || !l.image) return null;
      if (slot > 1) return { src: l.image, style: "object-fit:contain;padding:4px 0" };
      const [x, y] = l.pins[slot];
      return { src: l.image, style: `transform-origin:${x}% ${y}%;transform:scale(1.6)` };
    }
    product(lookIdx, slot) { return (this.looks[lookIdx].products || []).find((p) => p.slot === slot); }
    minPrice(p) {
      const v = p.variants.filter((x) => x.available);
      return Math.min(...(v.length ? v : p.variants).map((x) => x.price));
    }

    /* ---------- events ---------- */
    bind() {
      const r = this.root;
      this.cards.forEach((el, i) => el.addEventListener("click", (e) => {
        const pin = e.target.closest("[data-fr-pin]");
        if (pin) { e.stopPropagation(); this.openSheet(i, +pin.dataset.frPin); return; }
        if (i !== this.active) this.goTo(i);
        else r.classList.add("is-focus");
      }));
      this.segs.forEach((s) => s.addEventListener("click", () => this.goTo(+s.dataset.frSeg)));
      r.querySelector("[data-fr-prev]").addEventListener("click", () => this.goTo(this.active - 1));
      r.querySelector("[data-fr-next]").addEventListener("click", () => this.goTo(this.active + 1));
      r.querySelector("[data-fr-focus-close]").addEventListener("click", () => r.classList.remove("is-focus"));
      const play = r.querySelector("[data-fr-play]");
      play.addEventListener("click", () => {
        this.userPaused = !this.userPaused;
        play.classList.toggle("is-paused", this.userPaused);
        play.setAttribute("aria-label", this.userPaused ? "Play slideshow" : "Pause slideshow");
      });

      const row = r.querySelector("[data-fr-shop-row]");
      if (row) row.addEventListener("click", (e) => {
        const b = e.target.closest("[data-slot]");
        if (b) this.openSheet(this.active, +b.dataset.slot);
      });

      // swipe
      const stage = r.querySelector("[data-fr-stage]");
      let sx = null;
      stage.addEventListener("pointerdown", (e) => (sx = e.clientX));
      stage.addEventListener("pointerup", (e) => {
        if (sx === null) return;
        const dx = e.clientX - sx; sx = null;
        if (Math.abs(dx) > 45 && !r.classList.contains("is-focus")) this.goTo(this.active + (dx < 0 ? 1 : -1));
      });
      r.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") this.goTo(this.active + 1);
        if (e.key === "ArrowLeft") this.goTo(this.active - 1);
      });
      this.onKey = (e) => {
        if (e.key !== "Escape") return;
        if (this.sheet.classList.contains("is-open")) this.closeSheet();
        else if (this.cartEl.classList.contains("is-open")) this.closeCart();
        else r.classList.remove("is-focus");
      };
      document.addEventListener("keydown", this.onKey);
      this.onResize = () => this.layout();
      window.addEventListener("resize", this.onResize);

      // sheet
      this.q("[data-fr-sheet-close]").addEventListener("click", () => this.closeSheet());
      this.q("[data-fr-swatches]").addEventListener("click", (e) => {
        const b = e.target.closest("[data-value]");
        if (!b || !this.sheetState) return;
        this.sheetState.colour = b.dataset.value;
        const li = this.lookForColour(b.dataset.value);
        if (li > -1) { this.sheetState.look = li; this.goTo(li); } // the runway follows the colour you pick
        this.ensureSizeStillValid();
        this.renderSheet();
      });
      this.q("[data-fr-sizes]").addEventListener("click", (e) => {
        const b = e.target.closest("[data-value]");
        if (!b || b.disabled || !this.sheetState) return;
        this.sheetState.size = b.dataset.value;
        this.renderSheet();
      });
      this.q("[data-fr-add]").addEventListener("click", () => this.add());

      // cart
      this.scrim.addEventListener("click", () => { this.closeSheet(); this.closeCart(); });
      this.c("[data-fr-cart-close]").addEventListener("click", () => this.closeCart());
      this.c("[data-fr-cart-list]").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-line]");
        if (b) this.changeLine(+b.dataset.line, +b.dataset.qty);
      });

      // theme editor: selecting a Look block jumps to it and holds still
      this.onBlockSelect = (e) => {
        const i = this.cards.indexOf(e.target);
        if (i < 0) return;
        this.editorPaused = true;
        this.goTo(i);
      };
      this.onBlockDeselect = (e) => { if (this.cards.includes(e.target)) this.editorPaused = false; };
      document.addEventListener("shopify:block:select", this.onBlockSelect);
      document.addEventListener("shopify:block:deselect", this.onBlockDeselect);
    }

    destroy() {
      cancelAnimationFrame(this.raf);
      document.removeEventListener("keydown", this.onKey);
      window.removeEventListener("resize", this.onResize);
      document.removeEventListener("shopify:block:select", this.onBlockSelect);
      document.removeEventListener("shopify:block:deselect", this.onBlockDeselect);
      this.portal.forEach((el) => el.remove());
    }

    /* ---------- carousel ---------- */
    layout() {
      const w = this.cards[0].offsetWidth;
      const narrow = window.innerWidth < 560;
      const spread = narrow ? [0, 0.82, 1.45, 2.0] : [0, 1.1, 2.05, 2.85];
      const half = Math.floor(this.n / 2);
      const wrapped = this.firstLayout ? [...this.cards] : [];
      if (this.firstLayout) this.cards.forEach((el) => el.classList.add("no-anim"));
      this.firstLayout = false;
      this.cards.forEach((el, i) => {
        const o = ((i - this.active + this.n + half) % this.n) - half;
        const a = Math.min(Math.abs(o), 3);
        // a card wrapping from one side to the other teleports instead of sliding across
        if (this.prevOffset[i] !== null && Math.abs(o - this.prevOffset[i]) > 2) {
          el.classList.add("no-anim"); wrapped.push(el);
        }
        this.prevOffset[i] = o;
        el.style.setProperty("--x", `${Math.sign(o) * spread[a] * w}px`);
        el.style.setProperty("--s", [1, 0.84, 0.72, 0.62][a]);
        el.style.setProperty("--b", `${[0, 1.5, 4, 8][a]}px`);
        el.style.setProperty("--o", [1, 0.9, 0.6, 0][a]);
        el.style.setProperty("--sat", [1, 0.9, 0.75, 0.6][a]);
        el.style.setProperty("--z", 10 - a);
        el.classList.toggle("is-active", a === 0);
        el.setAttribute("aria-hidden", a === 0 ? "false" : "true");
      });
      if (wrapped.length) { void this.root.offsetWidth; wrapped.forEach((el) => el.classList.remove("no-anim")); }
    }

    goTo(i) {
      this.active = ((i % this.n) + this.n) % this.n;
      this.progress = 0;
      this.layout();
      this.segs.forEach((s, k) => {
        s.classList.toggle("is-active", k === this.active);
        s.querySelector("span").style.setProperty("--p", k < this.active ? 1 : 0);
      });
      this.root.style.setProperty("--fr-accent", this.looks[this.active].color || "#ddd");
      this.renderShop();
    }

    tick(now) {
      const dt = now - this.last; this.last = now;
      const halted = this.userPaused || this.editorPaused || document.hidden || this.root.classList.contains("is-focus")
        || this.sheet.classList.contains("is-open") || this.cartEl.classList.contains("is-open");
      if (!halted && this.n > 1) {
        this.progress += dt / (this.data.autoplayMs || 5500);
        if (this.progress >= 1) this.goTo(this.active + 1);
      }
      const bar = this.segs[this.active] && this.segs[this.active].querySelector("span");
      if (bar) bar.style.setProperty("--p", Math.min(this.progress, 1));
      this.raf = requestAnimationFrame((t) => this.tick(t));
    }

    renderShop() {
      const row = this.root.querySelector("[data-fr-shop-row]");
      if (!row) return;
      const look = this.looks[this.active];
      const products = (look.products || []).slice().sort((a, b) => a.slot - b.slot);
      this.root.querySelector("[data-fr-shop-title]").textContent = `Look ${this.pad(this.active)} — ${look.name}`;
      this.root.querySelector("[data-fr-shop-count]").textContent = `${products.length} piece${products.length === 1 ? "" : "s"}`;
      row.innerHTML = "";
      products.forEach((p, k) => {
        const crop = this.crop(this.active, p.slot) || { src: p.image, style: "" };
        const b = document.createElement("button");
        b.type = "button"; b.className = "fr-product"; b.dataset.slot = p.slot; b.style.setProperty("--i", k);
        b.innerHTML = `<span class="fr-thumb"><img alt="" loading="lazy"></span>
          <span class="fr-info"><span class="fr-pname"></span><span class="fr-pprice" style="display:block"></span></span>
          <span class="fr-plus" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span>`;
        const img = b.querySelector("img");
        if (crop.src) { img.src = crop.src; img.style.cssText = crop.style; }
        b.querySelector(".fr-pname").textContent = p.title;
        b.querySelector(".fr-pprice").textContent = `${this.fmt(this.minPrice(p))} · ${look.name}`;
        b.setAttribute("aria-label", `Shop ${p.title}`);
        row.appendChild(b);
      });
    }

    /* ---------- product sheet ---------- */
    openSheet(lookIdx, slot) {
      const p = this.product(lookIdx, slot);
      if (!p) return;
      const ci = this.colourIdx(p);
      let colour = null;
      if (ci > -1) {
        const want = this.looks[lookIdx].colorValue;
        const hit = p.variants.find((v) => this.eq(v.options[ci], want));
        colour = (hit || p.variants.find((v) => v.available) || p.variants[0]).options[ci];
      }
      this.sheetState = { look: lookIdx, slot, product: p, colour, size: null };
      // a product with only one size (or none) needs no size pick
      const sizes = this.sizeValues(p);
      if (sizes.length === 1) this.sheetState.size = sizes[0];
      this.renderSheet();
      this.sheet.hidden = false;
      void this.sheet.offsetWidth;
      this.sheet.classList.add("is-open");
      this.scrim.classList.add("is-on");
      setTimeout(() => { const f = this.q(".fr-size:not(:disabled)"); if (f) f.focus({ preventScroll: true }); }, 300);
    }
    closeSheet() {
      if (!this.sheet.classList.contains("is-open")) return;
      this.sheet.classList.remove("is-open");
      setTimeout(() => { if (!this.sheet.classList.contains("is-open")) this.sheet.hidden = true; }, 550);
      if (!this.cartEl.classList.contains("is-open")) this.scrim.classList.remove("is-on");
      this.sheetState = null;
    }
    colourValues(p) {
      const ci = this.colourIdx(p);
      return ci < 0 ? [] : [...new Set(p.variants.map((v) => v.options[ci]))];
    }
    sizeValues(p) {
      const si = this.sizeIdx(p);
      return si < 0 ? [] : [...new Set(p.variants.map((v) => v.options[si]))];
    }
    variantFor(p, colour, size) {
      const ci = this.colourIdx(p), si = this.sizeIdx(p);
      return p.variants.find((v) => (ci < 0 || v.options[ci] === colour) && (si < 0 || v.options[si] === size));
    }
    ensureSizeStillValid() {
      const s = this.sheetState;
      const v = s.size && this.variantFor(s.product, s.colour, s.size);
      if (s.size && (!v || !v.available) && this.sizeValues(s.product).length > 1) s.size = null;
    }
    swatchColour(value) {
      const li = this.lookForColour(value);
      if (li > -1 && this.looks[li].color) return this.looks[li].color;
      const name = String(value).toLowerCase().replace(/\s+/g, "");
      return window.CSS && CSS.supports("color", name) ? name : "#ccc";
    }
    renderSheet() {
      const s = this.sheetState, p = s.product;
      const ci = this.colourIdx(p), si = this.sizeIdx(p);
      const sizes = this.sizeValues(p);
      const variant = (si < 0 || s.size) ? this.variantFor(p, s.colour, s.size) : null;
      const shown = variant || this.variantFor(p, s.colour, sizes.find((z) => this.variantFor(p, s.colour, z))) || p.variants[0];

      this.q("[data-fr-sheet-name]").textContent = p.title;
      this.q("[data-fr-sheet-price]").textContent = this.fmt(shown.price);
      this.q("[data-fr-sheet-desc]").textContent = p.desc || "";
      this.q("[data-fr-sheet-link]").href = variant ? `${p.url}?variant=${variant.id}` : p.url;

      // image: the look that wears this colour, zoomed on the piece; else the variant/product image
      const li = ci > -1 ? this.lookForColour(s.colour) : s.look;
      const crop = this.crop(li > -1 ? li : s.look, s.slot);
      const img = this.q("[data-fr-sheet-img]");
      const src = (li > -1 && crop) ? crop.src : (shown.image || p.image || (crop && crop.src));
      img.src = src || "";
      img.style.cssText = (li > -1 && crop) ? crop.style : "";

      const cf = this.q("[data-fr-colour-field]");
      cf.hidden = ci < 0;
      if (ci > -1) {
        this.q("[data-fr-colour-label]").textContent = p.options[ci];
        this.q("[data-fr-colour-value]").textContent = s.colour;
        const wrap = this.q("[data-fr-swatches]");
        wrap.innerHTML = "";
        this.colourValues(p).forEach((val) => {
          const b = document.createElement("button");
          b.type = "button"; b.className = "fr-swatch"; b.dataset.value = val;
          b.style.setProperty("--c", this.swatchColour(val));
          b.setAttribute("aria-label", val);
          b.setAttribute("aria-pressed", String(val === s.colour));
          wrap.appendChild(b);
        });
      }

      const sf = this.q("[data-fr-size-field]");
      sf.hidden = si < 0 || sizes.length < 2;
      if (si > -1) {
        this.q("[data-fr-size-label]").textContent = p.options[si];
        const wrap = this.q("[data-fr-sizes]");
        wrap.innerHTML = "";
        sizes.forEach((val) => {
          const v = this.variantFor(p, s.colour, val);
          const b = document.createElement("button");
          b.type = "button"; b.className = "fr-size"; b.dataset.value = val; b.textContent = val;
          b.disabled = !v || !v.available;
          b.setAttribute("aria-pressed", String(val === s.size));
          wrap.appendChild(b);
        });
      }

      const add = this.q("[data-fr-add]");
      const ok = variant && variant.available;
      add.disabled = !ok;
      add.textContent = ok ? `Add to bag — ${this.fmt(variant.price)}` : variant ? "Sold out" : "Select a size";
      s.variant = ok ? variant : null;
    }

    /* ---------- cart (Shopify AJAX API) ---------- */
    themeBubbleIds() {
      return ["cart-icon-bubble"].filter((id) => document.getElementById(id)); // Dawn & friends
    }
    refreshThemeBubbles(sections) {
      if (!sections) return;
      Object.entries(sections).forEach(([id, html]) => {
        const el = document.getElementById(id);
        if (!el || !html) return;
        const doc = new DOMParser().parseFromString(html, "text/html");
        const inner = doc.querySelector(".shopify-section") || doc.body;
        el.innerHTML = inner.innerHTML;
      });
    }
    async post(url, body) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.description || json.message || "Something went wrong. Please try again.");
      return json;
    }
    async add() {
      const s = this.sheetState;
      if (!s || !s.variant) return;
      const btn = this.q("[data-fr-add]");
      btn.classList.add("is-loading");
      const before = this.cart ? this.cart.total_price : 0;
      try {
        const sections = this.themeBubbleIds();
        const res = await this.post(this.data.cartAddUrl, {
          items: [{ id: s.variant.id, quantity: 1 }],
          ...(sections.length ? { sections, sections_url: window.location.pathname } : {}),
        });
        this.refreshThemeBubbles(res.sections);
        await this.loadCart();
        this.closeSheet();
        setTimeout(() => {
          this.openCart();
          if (this.crossed(before)) setTimeout(() => this.confetti(), 350);
        }, 380);
      } catch (err) {
        this.toast(err.message);
      } finally {
        btn.classList.remove("is-loading");
      }
    }
    async loadCart() {
      const res = await fetch(this.data.cartUrl, { headers: { Accept: "application/json" } });
      this.cart = await res.json();
      this.renderCart();
      document.dispatchEvent(new CustomEvent("cart:updated", { detail: { cart: this.cart } }));
    }
    async changeLine(line, quantity) {
      const list = this.c("[data-fr-cart-list]");
      list.classList.add("is-busy");
      const before = this.cart ? this.cart.total_price : 0;
      try {
        const sections = this.themeBubbleIds();
        const res = await this.post(this.data.cartChangeUrl, { line, quantity, ...(sections.length ? { sections } : {}) });
        this.refreshThemeBubbles(res.sections);
        this.cart = res.items ? res : this.cart;
        await this.loadCart();
        if (this.crossed(before)) this.confetti();
      } catch (err) {
        this.toast(err.message);
      } finally {
        list.classList.remove("is-busy");
      }
    }
    crossed(beforeCents) {
      const t = this.data.freeShippingCents;
      return t > 0 && beforeCents < t && this.cart && this.cart.total_price >= t;
    }
    renderCart() {
      const cart = this.cart;
      if (!cart) return;
      this.c("[data-fr-cart-qty]").textContent = `(${cart.item_count})`;
      this.c("[data-fr-cart-total]").textContent = `${this.fmt(cart.total_price)} ${cart.currency || ""}`.trim();
      const t = this.data.freeShippingCents;
      const msg = this.c("[data-fr-ship-msg]");
      if (msg && t > 0) {
        msg.textContent = cart.total_price >= t ? "You've got free standard shipping." : `Spend ${this.fmt(t - cart.total_price)} more for free shipping`;
        this.c("[data-fr-ship-fill]").style.width = `${Math.min(100, (cart.total_price / t) * 100)}%`;
      }
      const checkout = this.c("[data-fr-checkout]");
      checkout.setAttribute("aria-disabled", String(cart.item_count === 0));
      const list = this.c("[data-fr-cart-list]");
      list.innerHTML = "";
      if (!cart.items.length) {
        list.innerHTML = `<li class="fr-cart-empty">Your bag is empty. Pick a look and tap a pin.</li>`;
        return;
      }
      cart.items.forEach((item, idx) => {
        const line = idx + 1;
        const li = document.createElement("li");
        li.className = "fr-line";
        li.innerHTML = `
          <div class="fr-thumb"><img alt="" loading="lazy"></div>
          <div class="fr-line-info">
            <div class="fr-line-top"><a></a><span></span></div>
            <div class="fr-line-opts"></div>
            <div class="fr-qty">
              <button type="button" data-line="${line}" data-qty="${item.quantity - 1}" aria-label="Decrease">−</button>
              <span>${item.quantity}</span>
              <button type="button" data-line="${line}" data-qty="${item.quantity + 1}" aria-label="Increase">+</button>
            </div>
            <button type="button" class="fr-remove" data-line="${line}" data-qty="0">Remove</button>
          </div>`;
        const img = li.querySelector("img");
        if (item.image) img.src = item.image + (item.image.includes("?") ? "&" : "?") + "width=200";
        const a = li.querySelector(".fr-line-top a");
        a.textContent = item.product_title; a.href = item.url;
        li.querySelector(".fr-line-top span").textContent = this.fmt(item.final_line_price);
        const opts = (item.options_with_values || []).filter((o) => o.value !== "Default Title").map((o) => o.value).join(" / ");
        li.querySelector(".fr-line-opts").textContent = opts;
        list.appendChild(li);
      });
    }
    async openCart() {
      if (!this.cart) await this.loadCart().catch(() => {});
      this.cartEl.hidden = false;
      void this.cartEl.offsetWidth;
      this.cartEl.classList.add("is-open");
      this.scrim.classList.add("is-on");
    }
    closeCart() {
      if (!this.cartEl.classList.contains("is-open")) return;
      this.cartEl.classList.remove("is-open");
      setTimeout(() => { if (!this.cartEl.classList.contains("is-open")) this.cartEl.hidden = true; }, 550);
      if (!this.sheet.classList.contains("is-open")) this.scrim.classList.remove("is-on");
    }

    /* ---------- feedback ---------- */
    toast(msg) {
      const t = this.toastEl;
      t.textContent = msg; t.classList.add("is-on");
      clearTimeout(this.toastT);
      this.toastT = setTimeout(() => t.classList.remove("is-on"), 2800);
    }
    confetti() {
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const cols = this.looks.map((l) => l.color).filter(Boolean).concat("#111");
      const ox = window.innerWidth - Math.min(420, window.innerWidth) / 2, oy = 110;
      for (let k = 0; k < 70; k++) {
        const i = document.createElement("i");
        i.className = "fr-confetti";
        i.style.cssText = `background:${cols[k % cols.length]};left:${ox}px;top:${oy}px`;
        document.body.appendChild(i);
        const ang = Math.random() * Math.PI * 2, v = 120 + Math.random() * 220;
        i.animate([
          { transform: "translate(0,0) rotate(0)", opacity: 1 },
          { transform: `translate(${Math.cos(ang) * v}px, ${Math.sin(ang) * v + 260}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
        ], { duration: 1200 + Math.random() * 700, easing: "cubic-bezier(.2,.7,.4,1)" }).onfinish = () => i.remove();
      }
    }
  }

  function boot(scope = document) {
    scope.querySelectorAll("[data-fr]").forEach((root) => {
      if (instances.has(root)) return;
      try { instances.set(root, new FitproRunway(root)); } catch (e) { console.error("[FITPRO Runway]", e); }
    });
  }
  function teardown(scope) {
    scope.querySelectorAll("[data-fr]").forEach((root) => {
      const inst = instances.get(root);
      if (inst) { inst.destroy(); instances.delete(root); }
    });
  }

  window.FitproRunway = { boot, instances };
  document.addEventListener("shopify:section:load", (e) => boot(e.target));
  document.addEventListener("shopify:section:unload", (e) => teardown(e.target));
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => boot());
  else boot();
})();
