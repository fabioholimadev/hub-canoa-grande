/* Hub Canoa Grande — acesso ao Supabase (chave anon pública) e projetos públicos aprovados. */
(function(){
  var c = window.HUB_CONFIG || {}, client = null;
  var ok = c.SUPABASE_URL && /^https:\/\//.test(c.SUPABASE_URL) && c.SUPABASE_ANON_KEY &&
           c.SUPABASE_URL.indexOf("COLE_AQUI") < 0 && c.SUPABASE_ANON_KEY.indexOf("COLE_AQUI") < 0;
  try{ if(ok && window.supabase) client = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY); }catch(e){ client = null; }
  var H = window.Hub = { db: client, configured: !!client };

  H.el = function(tag, cls, text){ var e = document.createElement(tag); if(cls) e.className = cls; if(text != null) e.textContent = text; return e; };
  H.safeUrl = function(u){ return typeof u === "string" && /^https:\/\//.test(u) ? u : null; };
  H.projectCard = function(p){
    var a = H.el("article", "card proj");
    var img = H.safeUrl(p.foto_url);
    if(img){ var i = H.el("img", "proj-img"); i.src = img; i.alt = "Foto de " + p.titulo; i.loading = "lazy"; a.appendChild(i); }
    a.appendChild(H.el("span", "proj-type", "Startup · comunidade"));
    a.appendChild(H.el("h3", "", p.titulo));
    a.appendChild(H.el("p", "", p.descricao));
    return a;
  };

  // Página pública: acrescenta projetos aprovados. Qualquer falha = página como está.
  var box = document.getElementById("db-projetos");
  if(box && client){
    client.from("projects").select("titulo,descricao,foto_url").eq("aprovado", true).order("updated_at", { ascending:false })
      .then(function(r){
        if(r.error || !r.data || !r.data.length) return;
        var grid = box.querySelector(".grid-3");
        r.data.forEach(function(p){ grid.appendChild(H.projectCard(p)); });
        box.hidden = false;
      }, function(){});
  }
})();
