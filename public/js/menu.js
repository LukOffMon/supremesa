/* Supremesa — menú digital de la mesa (pide, llama al mesero o pide la cuenta) */
'use strict';
{
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => '$' + Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const qs = new URLSearchParams(location.search);
  const mesa = qs.get('mesa') || '';
  /* Modo nube: el QR trae el restaurante (l) y la dirección de su nube (n). */
  const local = qs.get('l');
  let nube = null;
  try { if (qs.get('n')) nube = JSON.parse(decodeURIComponent(escape(atob(qs.get('n').replace(/-/g, '+').replace(/_/g, '/'))))); } catch { nube = null; }
  const ERR = { mesa_con_pendientes: 'Ya hay solicitudes pendientes en esta mesa; el mesero va en camino', demasiadas_solicitudes: 'Hay muchas solicitudes en este momento, intenta en un minuto', pedidos_desactivados: 'Los pedidos desde la mesa están desactivados', mesa_no_encontrada: 'Mesa no encontrada' };
  const nubeHeaders = () => { const h = { apikey: nube.k, 'Content-Type': 'application/json' }; if (/^eyJ/.test(nube.k)) h.Authorization = 'Bearer ' + nube.k; return h; };
  const nubeUrl = (path) => nube.u.replace(/[/]+$/, '') + path;
  async function rpc(fn, args) {
    const r = await fetch(nubeUrl('/rest/v1/rpc/' + fn), { method: 'POST', headers: nubeHeaders(), body: JSON.stringify(args) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(ERR[j?.message] || 'No se pudo enviar, intenta de nuevo');
    return j;
  }
  /* Avisa a los equipos del restaurante para que vean la solicitud al instante. */
  function avisar() {
    fetch(nubeUrl('/realtime/v1/api/broadcast'), { method: 'POST', headers: nubeHeaders(), body: JSON.stringify({ messages: [{ topic: 'supremesa-' + local, event: 'mesa', payload: {} }] }) }).catch(() => {});
  }
  const cartKey = 'supremesa.qr.' + mesa;
  let data = null;
  let cart = [];
  try { cart = JSON.parse(sessionStorage.getItem(cartKey) || '[]'); } catch { cart = []; }
  const saveCart = () => { try { sessionStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* sin almacenamiento */ } drawBar(); };

  const toast = (t, err) => { const el = $('#toast'); el.textContent = t; el.className = 'toast' + (err ? ' err' : ''); el.style.display = 'block'; setTimeout(() => { el.style.display = 'none'; }, 3200); };
  const promoFor = (p) => {
    const d = new Date(), day = d.getDay(), hm = d.toTimeString().slice(0, 5);
    return data.promotions.find((x) => x.days.includes(day) && hm >= x.from && hm <= x.to && (x.productIds.includes(p.id) || x.catIds.includes(p.catId)));
  };
  const unit = (it) => it.price + it.mods.reduce((s, m) => s + m.price, 0);
  const lineTotal = (it) => { const u = unit(it); if (it.promo?.type === '2x1') return u * (it.qty - Math.floor(it.qty / 2)); if (it.promo?.type === 'pct') return u * it.qty * (1 - it.promo.value / 100); return u * it.qty; };

  async function load() {
    try {
      if (local && nube) {
        data = await rpc('supremesa_menu', { p_publico: local });
        if (!data) throw new Error();
        data.table = (data.tables || []).find((t) => t.id === mesa)?.name || null;
      } else {
        const r = await fetch('api/public/menu?mesa=' + encodeURIComponent(mesa));
        if (!r.ok) throw new Error();
        data = await r.json();
      }
    } catch { $('#menu').innerHTML = '<div class="msg"><b>No pudimos cargar el menú</b>Pide ayuda a tu mesero.</div>'; $('#tbl').textContent = ''; return; }
    $('#biz').textContent = data.name;
    document.title = 'Menú · ' + data.name;
    $('#tbl').textContent = data.table ? `Mesa ${data.table}` : 'Escanea el código de tu mesa para pedir';
    if (!data.table) $('.quick').style.display = 'none';
    const cats = data.categories.filter((c) => data.products.some((p) => p.catId === c.id));
    $('#cats').innerHTML = cats.map((c) => `<a href="#c-${esc(c.id)}">${esc(c.name)}</a>`).join('');
    $('#menu').innerHTML = cats.map((c) => `<h2 id="c-${esc(c.id)}" style="--c:${esc(c.color)}"><i></i>${esc(c.name)}</h2>` + data.products.filter((p) => p.catId === c.id).map((p) => {
      const pr = promoFor(p);
      return `<button class="item" data-p="${esc(p.id)}" ${p.soldOut || !data.table || !data.enabled ? 'disabled' : ''}><span><b>${esc(p.name)}</b>${pr ? `<small class="promo">${esc(pr.name)}</small>` : ''}${p.soldOut ? '<small>Agotado por hoy</small>' : ''}</span><span class="row"><span class="pr">${money(p.price)}</span>${p.soldOut || !data.table || !data.enabled ? '' : '<span class="add" aria-hidden="true">+</span>'}</span></button>`;
    }).join('')).join('') || '<div class="msg">El menú está vacío.</div>';
    document.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => openItem(data.products.find((p) => p.id === b.dataset.p))));
    drawBar();
  }

  const sheet = (html) => { $('#panel').innerHTML = html; $('#sheet').classList.add('show'); };
  const closeSheet = () => $('#sheet').classList.remove('show');
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

  function openItem(p) {
    const groups = p.modGroups.map((id) => data.modGroups.find((g) => g.id === id)).filter(Boolean);
    let qty = 1;
    sheet(`<h3>${esc(p.name)}</h3><div>${money(p.price)}</div>
      ${groups.map((g) => `<fieldset data-g="${esc(g.id)}"><legend>${esc(g.name)} <small>${g.min ? '(obligatorio)' : '(opcional)'}${g.max > 1 ? ` · hasta ${g.max}` : ''}</small></legend>${g.options.map((o, k) => `<label class="opt"><input type="${g.max === 1 ? 'radio' : 'checkbox'}" name="${esc(g.id)}" value="${k}" style="width:auto"> ${esc(o.name)} ${o.price ? `<small>+${money(o.price)}</small>` : ''}</label>`).join('')}</fieldset>`).join('')}
      <textarea id="nt" rows="2" maxlength="120" placeholder="Indicaciones (sin cebolla, término…)"></textarea>
      <div class="qty"><button id="mn" aria-label="Menos">−</button><b id="q">1</b><button id="pl" aria-label="Más">+</button></div>
      <button class="primary" id="ok">Agregar</button><button class="ghost" id="cx">Cancelar</button>`);
    $('#mn').onclick = () => { qty = Math.max(1, qty - 1); $('#q').textContent = qty; };
    $('#pl').onclick = () => { qty = Math.min(20, qty + 1); $('#q').textContent = qty; };
    $('#cx').onclick = closeSheet;
    $('#ok').onclick = () => {
      const mods = [];
      for (const g of groups) {
        const chosen = [...document.querySelectorAll(`[name="${CSS.escape(g.id)}"]:checked`)].map((x) => g.options[Number(x.value)]);
        if (chosen.length < g.min) return toast(`Elige ${g.name}`, true);
        if (chosen.length > g.max) return toast(`Máximo ${g.max} en ${g.name}`, true);
        chosen.forEach((o) => mods.push({ group: g.id, name: o.name, price: o.price || 0 }));
      }
      const pr = promoFor(p);
      cart.push({ productId: p.id, name: p.name, price: p.price, qty, mods, notes: $('#nt').value.trim(), promo: pr ? { type: pr.type, value: pr.value, name: pr.name } : null });
      saveCart(); closeSheet(); toast('Agregado a tu pedido');
    };
  }

  function drawBar() {
    const n = cart.reduce((s, i) => s + i.qty, 0);
    $('#bar').classList.toggle('show', n > 0);
    $('#cartbtn').textContent = `Ver mi pedido · ${n} · ${money(cart.reduce((s, i) => s + lineTotal(i), 0))}`;
  }

  function openCart() {
    sheet(`<h3>Tu pedido</h3>${cart.map((i, k) => `<div class="line"><span>${i.qty}× ${esc(i.name)}${i.mods.length ? `<small>${i.mods.map((m) => esc(m.name)).join(', ')}</small>` : ''}${i.notes ? `<small>“${esc(i.notes)}”</small>` : ''}${i.promo ? `<small style="color:var(--ok)">${esc(i.promo.name)}</small>` : ''}</span><span class="row"><b>${money(lineTotal(i))}</b><button class="ghost" style="width:auto;margin:0;padding:0 12px" data-rm="${k}" aria-label="Quitar">✕</button></span></div>`).join('')}
      <div class="line"><b>Total estimado</b><b>${money(cart.reduce((s, i) => s + lineTotal(i), 0))}</b></div>
      <input id="nm" maxlength="40" placeholder="Tu nombre (opcional)" style="margin-top:12px">
      <button class="primary" id="send">Enviar pedido al mesero</button><button class="ghost" id="cx">Seguir viendo el menú</button>`);
    document.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { cart.splice(Number(b.dataset.rm), 1); saveCart(); cart.length ? openCart() : closeSheet(); });
    $('#cx').onclick = closeSheet;
    $('#send').onclick = async () => {
      $('#send').disabled = true;
      if (await request('pedido', { items: cart.map(({ productId, qty, mods, notes }) => ({ productId, qty, mods, notes })), name: $('#nm').value })) {
        cart = []; saveCart();
        sheet('<div class="msg"><b>¡Pedido enviado!</b>Tu mesero lo confirmará en un momento.</div><button class="primary" id="cx">Listo</button>');
        $('#cx').onclick = closeSheet;
      } else $('#send').disabled = false;
    };
  }

  async function request(kind, extra = {}) {
    try {
      if (local && nube) {
        try { await rpc('supremesa_pedir', { p_publico: local, p_mesa: mesa, p_datos: { kind, ...extra } }); } catch (e) { toast(e.message, true); return false; }
        avisar();
        return true;
      }
      const r = await fetch('api/public/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tableId: mesa, kind, ...extra }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast(j.error || 'No se pudo enviar', true); return false; }
      return true;
    } catch { toast('Sin conexión con el restaurante', true); return false; }
  }

  $('#cartbtn').onclick = openCart;
  $('#call').onclick = async () => { if (await request('mesero')) toast('Tu mesero viene en camino'); };
  $('#bill').onclick = async () => { if (await request('cuenta')) toast('Pedimos tu cuenta'); };
  load();
}
