/* Painel da governança: convites e projetos. A segurança real está nas políticas RLS do Supabase. */
(function(){
  var H = window.Hub, $ = function(id){ return document.getElementById(id); }, db = H.db;
  function show(which){ ["viewOff","viewAuth","viewDenied","viewAdmin"].forEach(function(v){ $(v).hidden = v !== which; }); }
  if(!db){ show("viewOff"); return; }

  async function refresh(){
    var s = await db.auth.getSession(), user = s.data.session && s.data.session.user;
    if(!user) return show("viewAuth");
    var pr = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if(!pr.data || pr.data.role !== "governanca") return show("viewDenied");
    show("viewAdmin"); load();
  }
  async function load(){
    var r = await db.from("projects").select("*").order("updated_at", { ascending:false });
    var list = $("projList"); list.textContent = "";
    if(r.error) return list.appendChild(H.el("p", "", "Erro ao carregar projetos."));
    if(!r.data.length) list.appendChild(H.el("p", "hint", "Nenhum projeto ainda."));
    r.data.forEach(function(p){ list.appendChild(row(p)); });
  }
  function field(label, node){ var d = H.el("div", "field"); d.appendChild(H.el("label", "", label)); d.appendChild(node); return d; }
  function row(p){
    var card = H.el("form", "card hub-form");
    var t = H.el("input"); t.value = p.titulo; t.maxLength = 120;
    var d = H.el("textarea"); d.value = p.descricao; d.maxLength = 2000;
    var st = H.el("p", "form-status", p.aprovado ? "Publicado" : "Oculto (não aparece no site)");
    var img = H.safeUrl(p.foto_url);
    if(img){ var i = H.el("img", "proj-img"); i.src = img; i.alt = ""; card.appendChild(i); }
    card.appendChild(field("Título", t)); card.appendChild(field("Descrição", d)); card.appendChild(st);
    var save = H.el("button", "btn sm", "Salvar texto"); save.type = "submit";
    var tog = H.el("button", "btn sm alt", p.aprovado ? "Ocultar" : "Aprovar"); tog.type = "button";
    card.appendChild(save); card.appendChild(tog);
    card.addEventListener("submit", async function(e){
      e.preventDefault();
      var r = await db.from("projects").update({ titulo:t.value.trim(), descricao:d.value.trim() }).eq("id", p.id);
      st.textContent = r.error ? "Erro ao salvar." : "Salvo.";
    });
    tog.addEventListener("click", async function(){
      var r = await db.from("projects").update({ aprovado: !p.aprovado }).eq("id", p.id);
      if(!r.error) load(); else st.textContent = "Erro ao alterar.";
    });
    return card;
  }

  async function sha256(s){
    var b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
    return Array.from(new Uint8Array(b)).map(function(x){ return x.toString(16).padStart(2, "0"); }).join("");
  }
  $("inviteForm").addEventListener("submit", async function(e){
    e.preventDefault();
    var bytes = crypto.getRandomValues(new Uint8Array(18));
    var token = Array.from(bytes).map(function(x){ return x.toString(16).padStart(2, "0"); }).join("");
    var r = await db.rpc("create_invite", { p_token_hash: await sha256(token), p_role: $("i-role").value, p_dias: parseInt($("i-dias").value, 10) || 7 });
    if(r.error) return ($("inviteOut").textContent = "Erro ao criar convite.");
    $("inviteOut").textContent = "Token (aparece só agora, copie e envie): " + token;
  });

  $("authForm").addEventListener("submit", async function(e){
    e.preventDefault();
    var r = await db.auth.signInWithPassword({ email:$("a-email").value.trim(), password:$("a-senha").value });
    if(r.error) $("authMsg").textContent = r.error.message; else refresh();
  });
  document.querySelectorAll(".logout").forEach(function(b){ b.addEventListener("click", async function(){ await db.auth.signOut(); refresh(); }); });
  refresh();
})();
