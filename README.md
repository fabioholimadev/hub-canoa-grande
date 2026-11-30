# Hub Canoa Grande

Site do **Hub Canoa Grande**, o hub de inovação de Igarassu (PE).

Site estático (HTML, CSS e JavaScript puros), sem dependências.

## Estrutura

| Caminho | O que é |
|---|---|
| `index.html`, `o-porto.html`, `rotas.html`, `projetos.html`, `como-embarcar.html`, `contato.html` | Páginas do site |
| `rotas/` | Uma página para cada rota (eixo de trabalho) |
| `assets/style.css` | Cores, fontes, espaçamentos e todo o visual |
| `assets/main.js` | Menu do celular, tema claro/escuro e filtro de projetos |
| `assets/form.js` | Formulário de embarque (envio por e-mail) |
| `conta.html`, `admin.html` | Área da startup e painel da governança (precisam do Supabase) |
| `assets/config.js`, `hub-db.js`, `conta.js`, `admin.js` | Config e código das contas |
| `supabase/schema.sql` | Tabelas, políticas RLS, funções e bucket de fotos |
| `build.js` | Gerador das páginas: cabeçalho, rodapé, textos, rotas e projetos |

## Editar textos, rotas ou projetos

Os textos ficam em `build.js`. Depois de editar, gere as páginas de novo:

```bash
node build.js .
```

> Não edite os arquivos `.html` direto: eles são sobrescritos pelo `build.js`.

## Formulário

As inscrições são enviadas pelo [FormSubmit](https://formsubmit.co) para o e-mail do Hub.
Na primeira inscrição chega um e-mail de ativação: clique em **Activate Form** uma vez.
Para trocar de serviço (Formspree, Web3Forms), edite `FORM_ENDPOINT` no topo de `assets/form.js`.

## Contas (Supabase)

Sem configurar nada o site funciona como antes; `conta.html` e `admin.html` mostram "indisponível".

1. Crie um projeto em [supabase.com](https://supabase.com) (plano gratuito basta).
2. Em **SQL Editor > New query**, cole todo o `supabase/schema.sql` e rode (**Run**).
3. Em **Project Settings > API**, copie a **Project URL** e a chave **anon public** e cole em `assets/config.js`. Nunca use a `service_role`.
4. Em **Authentication > URL Configuration**, ponha o endereço do site em *Site URL* (e `http://localhost:5500` em *Redirect URLs* para testes). Por padrão o cadastro exige confirmar o e-mail.
5. Abra `conta.html`, crie sua conta e confirme o e-mail. Depois, no SQL Editor, torne-se governança (troque o e-mail):
   ```sql
   update public.profiles set role = 'governanca'
   where id = (select id from auth.users where email = 'SEU_EMAIL');
   ```
6. Entre em `admin.html`, gere um token de convite (aparece uma única vez; só o hash fica no banco) e envie à startup. A startup cria conta em `conta.html`, informa o token e edita título, descrição e foto. O projeto só aparece em `projetos.html` depois que a governança clicar em **Aprovar**.

A chave anon é pública por desenho; quem protege os dados são as políticas RLS do `schema.sql`.

## Rodar localmente

```bash
npx http-server -p 5500
```

## Hospedagem

O arquivo `render.yaml` configura o site no [Render](https://render.com) como site estático:
no painel, **New > Blueprint** e escolha este repositório.

## Primeiro usuário da governança
O schema já foi aplicado no projeto `hub-canoa-grande`. Para criar a primeira conta de governança: cadastre-se em `conta.html` e, no SQL Editor do Supabase, rode `update public.profiles set role='governanca' where id = (select id from auth.users where email='SEU_EMAIL');`. Depois use `admin.html` para gerar convites.
