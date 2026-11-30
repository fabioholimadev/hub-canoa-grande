/* Página "Minha startup": cadastro/entrada, resgate de convite, edição do próprio projeto. */
(function(){
  var H = window.Hub, $ = function(id){ return document.getElementById(id); };
  var db = H.db, user = null;
  function msg(id, t, bad){ var e = $(id); e.textContent = t || ""; e.style.color = bad ? "var(--err)" : ""; }
  function show(which){ ["viewOff","viewAuth","viewInvite","viewProject","viewMember"].forEach(function(v){ $(v).hidden = v !== which; }); }
  if(!db){ show("viewOff"); return; }

  async function refresh(){
    var s = await db.auth.getSession(); user = s.data.session && s.data.session.user;
    if(!user){ show("viewAuth"); return; }
    $("who").textContent = user.email;
    var pr = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    var role = pr.data ? pr.data.role : "membro";
    if(role === "governanca"){ $("govLink").hidden = false; }
    if(role === "startup"){
      var p = await db.from("projects").select("*").eq("owner", user.id).maybeSingle();
      if(p.data){ fill(p.data); show("viewProject"); return; }
    }
    show(role === "membro" ? "viewInvite" : "viewMember");
  }
  var current = null;
  function fill(p){
    current = p; $("p-titulo").value = p.titulo; $("p-desc").value = p.descricao;
    var url = H.safeUrl(p.foto_url); $("p-foto-atual").src = url || ""; $("p-foto-atual").hidden = !url;
    $("p-status").textContent = p.aprovado ? "Publicado no site." : "Aguardando aprovação da governança.";
  }

  $("authForm").addEventListener("submit", async function(e){
    e.preventDefault(); msg("authMsg", "Aguarde…");
    var em = $("a-email").value.trim(), pw = $("a-senha").value, mode = e.submitter && e.submitter.value;
    var r = mode === "signup" ? await db.auth.signUp({ email:em, password:pw }) : await db.auth.signInWithPassword({ email:em, password:pw });
    if(r.error) return msg("authMsg", r.error.message, true);
    if(mode === "signup" && !r.data.session) return msg("authMsg", "Conta criada. Confirme o e-mail que enviamos e depois entre.");
    msg("authMsg", ""); refresh();
  });
  $("logout").addEventListener("click", async function(){ await db.auth.signOut(); refresh(); });

  $("inviteForm").addEventListener("submit", async function(e){
    e.preventDefault(); msg("inviteMsg", "Verificando…");
    var r = await db.rpc("redeem_invite", { p_token: $("i-token").value });
    if(r.error) return msg("inviteMsg", "Convite inválido, usado ou expirado.", true);
    msg("inviteMsg", ""); refresh();
  });

  $("projForm").addEventListener("submit", async function(e){
    e.preventDefault(); msg("projMsg", "Salvando…");
    var upd = { titulo: $("p-titulo").value.trim().slice(0,120), descricao: $("p-desc").value.trim().slice(0,2000) };
    if(!upd.titulo) return msg("projMsg", "Informe o título.", true);
    var f = $("p-foto").files[0];
    if(f){
      var ext = { "image/jpeg":"jpg", "image/png":"png", "image/webp":"webp" }[f.type];
      if(!ext) return msg("projMsg", "A foto deve ser JPG, PNG ou WEBP.", true);
      if(f.size > 2 * 1024 * 1024) return msg("projMsg", "A foto deve ter no máximo 2 MB.", true);
      var path = user.id + "/" + Date.now() + "." + ext;
      var up = await db.storage.from("projetos").upload(path, f, { contentType:f.type });
      if(up.error) return msg("projMsg", "Não foi possível enviar a foto.", true);
      upd.foto_url = db.storage.from("projetos").getPublicUrl(path).data.publicUrl;
    }
    var r = await db.from("projects").update(upd).eq("id", current.id).select().single();
    if(r.error) return msg("projMsg", "Não foi possível salvar.", true);
    $("p-foto").value = ""; fill(r.data); msg("projMsg", "Salvo.");
  });

  db.auth.onAuthStateChange(function(ev){ if(ev === "SIGNED_OUT") refresh(); });
  refresh();
})();
