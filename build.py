"""Googleスプレッドシートを読み、サイトを _site/ に書き出す。"""
import datetime, html, io, json, os, re, shutil, sys, urllib.request
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parent
SAVED = ROOT / "data" / "content.json"
OUT = ROOT / "_site"
TABS = {
    "Settings": ["項目", "日本語", "English"],
    "News": ["日付", "種別", "Type", "本文", "Text", "補足", "Note", "リンク", "注目"],
    "Publications": ["年", "著者", "題名", "掲載誌", "リンク", "arXiv", "トップ表示"],
    "Talks": ["区分", "時期", "発表者", "題名", "会議"],
    "Career": ["区分", "期間", "日本語", "English", "トップ表示"],
    "Notes": ["分類", "題名", "Title", "説明", "Description", "リンク"],
    "Diary": ["日付", "題名", "本文", "写真"],
    "Works": ["題名", "分類", "リンク", "サムネイル"],
    "Bookshelf": ["タイトル", "著者", "登録日", "一言", "書影"],
    "Links": ["名前", "URL"],
}


def warn(msg):
    print(f"::warning::{msg}")


def text(v):
    if v is None:
        return ""
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y.%m.%d")
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def read_book(raw):
    book = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
    data = {}
    for tab, cols in TABS.items():
        if tab not in book.sheetnames:
            if tab in ("Diary", "Works", "Bookshelf"):
                data[tab] = []
                continue
            raise ValueError(f"シート「{tab}」がありません")
        rows = list(book[tab].iter_rows(values_only=True))
        head = [text(c) for c in rows[0]] if rows else []
        if tab in ("Diary", "Works", "Bookshelf") and not any(head):
            data[tab] = []  # 空のタブでも壊れない
            continue
        missing = [c for c in cols if c not in head]
        if missing and tab != "Bookshelf":
            raise ValueError(f"シート「{tab}」の1行目に {missing} がありません")
        at = {c: head.index(c) for c in cols if c in head}
        out = [{c: text(r[at[c]]) if c in at and at[c] < len(r) else "" for c in cols} for r in rows[1:]]
        data[tab] = [r for r in out if any(r.values())]
    for tab in ("Settings", "Publications"):
        if not data[tab]:
            raise ValueError(f"シート「{tab}」が空です")
    for n in data["News"]:
        m = re.match(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", n["日付"])
        if m:
            n["日付"] = "%s.%02d.%02d" % (m[1], int(m[2]), int(m[3]))
        else:
            warn(f"Newsの日付を読めません: {n['日付']!r}")
    return data


def load():
    url = (ROOT / "sheet-url.txt").read_text(encoding="utf-8")
    m = re.search(r"/spreadsheets/d/([\w-]{20,})", url)
    if m:
        try:
            src = f"https://docs.google.com/spreadsheets/d/{m[1]}/export?format=xlsx"
            with urllib.request.urlopen(src, timeout=60) as r:
                data = read_book(r.read())
            SAVED.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
            print("スプレッドシートを読み込みました")
            return data
        except Exception as e:
            warn(f"スプレッドシートを読めなかったため、前回の内容で作成します: {e}")
    else:
        warn("sheet-url.txt にスプレッドシートのURLがありません。保存済みの内容で作成します")
    return json.loads(SAVED.read_text(encoding="utf-8"))


e = html.escape


def safe(u):
    if re.match(r"https?://", u) or re.match(r"files/[\w./ -]+$", u) and ".." not in u:
        return u
    if u:
        warn(f"使えないリンクを省きました: {u}")
    return ""


def link(u, inner, cls="", base=""):
    u = safe(u)
    c = f' class="{cls}"' if cls else ""
    if not u:
        return f"<div{c}>{inner}</div>"
    return f'<a{c} href="{e(u if u.startswith("http") else base + u)}">{inner}</a>'


UI = {
    "ja": dict(all_news="すべてのニュース", all_pubs="すべての業績", more="経歴の詳細", stop="動きを止める", go="動きを再開",
               caps=["ねじれ二層グラフェンの準結晶", "イジング模型の相転移", "量子アニーリング"], other="EN", menu="メイン", ext="外部リンク",
               empty="準備中です。", photo="ピサの斜塔の前に立つ人見 将", papers="論文・プレプリント"),
    "en": dict(all_news="All news", all_pubs="All publications", more="Full profile", stop="Pause motion", go="Resume motion",
               caps=["Quasicrystal in twisted bilayer graphene", "Phase transition of the Ising model", "Quantum annealing"], other="JA", menu="Main", ext="External links",
               empty="In preparation.", photo="Masaru Hitomi in front of the Leaning Tower of Pisa", papers="Papers and preprints"),
}
PAGES = ["index", "publications", "news", "profile", "note"]


def build(data, lang):
    ui, ja = UI[lang], lang == "ja"
    base = "" if ja else "../"
    conf = {r["項目"]: r["日本語" if ja else "English"] or r["日本語"] for r in data["Settings"]}
    s = lambda k: e(conf.get(k, ""))
    pick = lambda r, a, b: e((r[a] if ja else r[b]) or r[a] or r[b])
    news = sorted(data["News"], key=lambda n: n["日付"], reverse=True)

    def news_row(n):
        note = pick(n, "補足", "Note")
        return link(n["リンク"], f'<span class="meta">{e(n["日付"])}<span>{pick(n, "種別", "Type")}</span></span><span>{pick(n, "本文", "Text")}</span>'
                    + (f'<span class="meta">{note}</span>' if note else ""), "news-row", base)

    def pub_row(p):
        links = "".join(f'<a href="{e(safe(p[k]))}">{label}</a>' for k, label in (("リンク", "Journal"), ("arXiv", "arXiv")) if safe(p[k]))
        return (f'<li class="pub"><span class="year">{e(p["年"])}</span><div><p class="title">{e(p["題名"])}</p>'
                f'<p class="meta">{e(p["著者"])}. {e(p["掲載誌"])}</p><p class="links">{links}</p></div></li>')

    def career(rows):
        return '<dl class="career">' + "".join(
            f'<div><dt>{e(r["期間"])}</dt><dd>{pick(r, "日本語", "English")}</dd></div>' for r in rows) + "</dl>"

    def groups(rows):
        seen = {}
        for r in rows:
            seen.setdefault(r["区分"], []).append(r)
        return seen.items()

    nav = [("index.html#research", "Research"), ("publications.html", "Publications"), ("news.html", "News"),
           ("profile.html", "Profile"), ("note.html", "Note"), ("gallery.html", "Gallery")]

    def page(name, title, main, hero=""):
        other = ("en/" if ja else "../") + ("" if name == "index" else name + ".html")
        items = "".join(f'<a href="{h}"{" aria-current=page" if h == name + ".html" else ""}>{t}</a>' for h, t in nav)
        header = (f'<header class="wrap top"><a class="brand" href="{"./" if name != "index" else "#main"}">Masaru Hitomi</a>'
                  f'<nav aria-label="{ui["menu"]}">{items}<a class="dim" href="{other or "./"}" hreflang="{"en" if ja else "ja"}">{ui["other"]}</a></nav></header>')
        ext = "".join(f'<a href="{e(safe(r["URL"]))}">{e(r["名前"])}</a>' for r in data["Links"] if safe(r["URL"]))
        path = ("" if ja else "en/") + ("" if name == "index" else name + ".html")
        site = "https://masaruhitomi.com/"
        jp, en = site + path.removeprefix("en/"), site + "en/" + path.removeprefix("en/")
        doc = f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)}</title>
<meta name="description" content="{s("紹介文")}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{s("紹介文")}">
<meta property="og:image" content="{site}assets/hero.jpg">
<meta name="theme-color" content="#0E1014">
<script async src="https://www.googletagmanager.com/gtag/js?id=G-682M34JX3N"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments)}}gtag('js',new Date());gtag('config','G-682M34JX3N');</script>
<link rel="canonical" href="{site}{path}">
<link rel="alternate" hreflang="ja" href="{jp}">
<link rel="alternate" hreflang="en" href="{en}">
<link rel="icon" href="{base}assets/icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500&family=Shippori+Mincho:wght@500;600&family=Zen+Kaku+Gothic+New:wght@400;500&display=swap">
<link rel="stylesheet" href="{base}assets/style.css?v=20270102c">
{f'<script type="module" src="{base}assets/hero.js"></script>' if hero else ""}
<script defer src="{base}assets/enhance.js?v=20270101b"></script>
</head>
<body>
{hero.replace("@HEADER@", header) if hero else header}
<main id="main">
{main}
</main>
<footer><div class="wrap foot"><div><p class="lead">{s("連絡の呼びかけ")}</p><p class="mail">{s("メール")}</p></div><nav aria-label="{ui["ext"]}">{ext}</nav></div></footer>
</body>
</html>
'''
        d = OUT if ja else OUT / "en"
        d.mkdir(parents=True, exist_ok=True)
        (d / f"{name}.html").write_text(doc, encoding="utf-8")

    cfg = e(json.dumps(dict(caps=ui["caps"], stop=ui["stop"], go=ui["go"]), ensure_ascii=False))
    hero = f'''<div class="hero" data-hero="{cfg}">
<img class="fill" src="{base}assets/hero.jpg" alt="">
<canvas class="fill" aria-hidden="true"></canvas>
<div class="fill scrim" aria-hidden="true"></div>
@HEADER@
<div class="wrap hero-body"><h1>Masaru<br>Hitomi</h1>
<div class="who"><p class="name">{s("氏名")}</p><p>{s("所属")}</p><p>{s("分野")}</p></div>
<div class="control" hidden><span></span><button type="button"></button></div></div>
</div>'''
    marked = [n for n in news if n["注目"]][:1]
    rest = [n for n in news if n not in marked][:4]
    feature = "".join(link(n["リンク"], f'<span>{e(n["日付"])}<span>{pick(n, "種別", "Type")}</span></span><strong>{pick(n, "本文", "Text")}</strong>'
                           f'<span>{pick(n, "補足", "Note")}</span>', "feature", base) for n in marked)
    research = "".join(f'<article><div class="fig"><img src="{base}assets/{img}.svg" alt=""></div><h3>{s(f"研究{i}の題")}</h3><p>{s(f"研究{i}の説明")}</p></article>'
                       for i, img in ((1, "landau"), (2, "transition"), (3, "qubits")))
    page("index", f'{conf.get("氏名", "")} | Masaru Hitomi' if ja else "Masaru Hitomi", f'''<section class="wrap profile"><img src="{base}assets/portrait.jpg" width="680" height="908" alt="{ui["photo"]}">
<div><h2>Profile</h2><p class="intro">{s("紹介文")}</p>{"".join(f'<p class="current">{pick(r, "日本語", "English")}</p>' for r in [r for r in data["Career"] if r["トップ表示"]][:1])}<a class="more" href="profile.html">{ui["more"]}</a></div></section>
<section class="wrap" id="research"><h2>Research</h2><div class="cards">{research}</div></section>
<section class="wrap split"><div><h2>News</h2>{feature}</div><div>{"".join(map(news_row, rest))}<a class="more" href="news.html">{ui["all_news"]}</a></div></section>
<section class="wrap"><h2>Selected publications</h2><ul class="pubs">{"".join(pub_row(p) for p in data["Publications"] if p["トップ表示"])}</ul><a class="more" href="publications.html">{ui["all_pubs"]}</a></section>''', hero)

    talks = "".join(f'<section class="wrap sub"><h2>{e(g)}</h2><ul class="talks">' + "".join(
        f'<li><span class="year">{e(t["時期"])}</span><div><p class="title">{e(t["題名"])}</p><p class="meta">{e(t["発表者"])}. {e(t["会議"])}</p></div></li>' for t in rows)
        + "</ul></section>" for g, rows in groups(data["Talks"]))
    page("publications", "Publications | Masaru Hitomi", f'<div class="wrap page"><h1>Publications</h1></div><section class="wrap sub first"><h2>{ui["papers"]}</h2><ul class="pubs">{"".join(map(pub_row, data["Publications"]))}</ul></section>{talks}')
    page("news", "News | Masaru Hitomi", f'<div class="wrap page"><h1>News</h1></div><section class="wrap sub first narrow">{"".join(map(news_row, news))}</section>')
    page("profile", "Profile | Masaru Hitomi", f'<div class="wrap page"><h1>Profile</h1></div>' + "".join(
        f'<section class="wrap sub{" first" if i == 0 else ""}"><h2>{e(g)}</h2>{career(rows)}</section>' for i, (g, rows) in enumerate(groups(data["Career"]))))
    notes = {}
    for n in data["Notes"]:
        notes.setdefault(n["分類"], []).append(n)
    research = "".join(f'<h3>{e(g)}</h3>' + "".join(
        link(n["リンク"], f'<span>{pick(n, "題名", "Title")}</span><span class="meta">{pick(n, "説明", "Description")}</span>', "news-row", base) for n in rows)
        for g, rows in notes.items()) or f'<p class="empty">{ui["empty"]}</p>'
    if ja:
        body = f'<div class="note-col"><h2>研究ノート</h2><p class="intro">{s("ノートの説明")}</p>{research}</div>'
    else:
        body = f'<div class="note-col"><h2>Research &amp; teaching notes</h2><p class="intro">{s("ノートの説明")}</p>{research}</div>'
    page("note", "Note | Masaru Hitomi", f'<div class="wrap page"><h1>Note</h1></div><section class="wrap sub first narrow">{body}</section>')

    entries = {}
    for d in data.get("Diary", []):
        m = re.match(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", d["日付"])
        if m:
            entries["%s-%02d-%02d" % (m[1], int(m[2]), int(m[3]))] = {
                "t": d["題名"], "b": d["本文"], "p": safe(d.get("写真", ""))}
    frames = ""
    for w in data.get("Works", []):
        thumb = safe(w.get("サムネイル", ""))
        inner = (f'<img src="{e(thumb if thumb.startswith("http") else base + thumb)}" alt="">' if thumb
                 else f'<span class="empty-frame">{"未 制 作" if ja else "in preparation"}</span>')
        plate = f'<div class="plate"><p class="t">{e(w["題名"])}</p><p class="y">{e(w["分類"])}</p></div>'
        mat = f'<div class="mat"><div class="inner"><div class="canvas">{inner}</div></div></div>'
        frames += link(w["リンク"], mat + plate, "frame", base)

    # 本棚（日本語版Galleryのみ）: 登録日の新しい順、5冊ごとに段を増やす。
    # 書影がない本はCSSで描いた表紙にフォールバックする（assets/style.css の .bookshelf）。
    def book_date(b):
        m = re.match(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", b.get("登録日", ""))
        return (int(m[1]), int(m[2]), int(m[3])) if m else (0, 0, 0)

    def book_date_label(b):
        y, mo, d = book_date(b)
        return "%d.%02d.%02d" % (y, mo, d) if y else b.get("登録日", "")

    books = sorted((b for b in data.get("Bookshelf", []) if b.get("タイトル")),
                   key=book_date, reverse=True)
    book_sizes = [(132, 196, -0.6), (124, 182, 0.8), (112, 178, -1.1),
                  (128, 188, 0.5), (118, 176, -0.4), (126, 190, -0.7),
                  (110, 174, 0.9), (120, 180, -0.5), (134, 198, 0.4),
                  (108, 172, 1.2)]
    book_palettes = [
        ("linear-gradient(160deg,#1d2b3a,#0f1822 70%)", "#e9e2d0"),
        ("linear-gradient(155deg,#5a2e35,#3a1d24 72%)", "#f2e4d8"),
        ("linear-gradient(165deg,#e8e4da,#cfc8b8)", "#2c3440"),
        ("linear-gradient(160deg,#274435,#16281e 75%)", "#ecdfc2"),
        ("linear-gradient(155deg,#233a5e,#131f33 74%)", "#dbe7f7"),
        ("linear-gradient(165deg,#efe9dc,#ddd3bd)", "#33302a"),
        ("linear-gradient(160deg,#6e4a1f,#45300f 76%)", "#f4e8cf"),
        ("linear-gradient(165deg,#1c2440,#0e1326 74%)", "#e6e2cf"),
    ]
    book_variants = ["v-vertical", "v-horizontal", "v-vertical", "v-band", "v-horizontal"]

    def book_button(i, b):
        w, h, tilt = book_sizes[i % len(book_sizes)]
        bg, fg = book_palettes[i % len(book_palettes)]
        cover = safe(b.get("書影", ""))
        photo = (f'<img class="cover-photo" src="{e(cover if cover.startswith("http") else base + cover)}" '
                 f'alt="『{e(b["タイトル"])}』書影" loading="lazy">') if cover else ""
        band = '<span class="cover-band"></span>' if book_variants[i % len(book_variants)] == "v-band" else ""
        return (f'<button type="button" class="book {book_variants[i % len(book_variants)]}" '
                f'aria-pressed="{"true" if i == 0 else "false"}" '
                f'aria-label="『{e(b["タイトル"])}』の詳細" '
                f'style="--w:{w}px;--h:{h}px;--tilt:{tilt}deg" '
                f'data-title="{e(b["タイトル"])}" data-author="{e(b.get("著者", ""))}" '
                f'data-date="{e(book_date_label(b))}" data-memo="{e(b.get("一言", ""))}">'
                f'<span class="cover{" has-photo" if cover else ""}" style="--cover-bg:{bg};--cover-fg:{fg}">'
                f'{photo}<span class="cover-art">{band}<span class="cover-main">'
                f'<span class="cover-title">{e(b["タイトル"])}</span>'
                f'<span class="cover-author">{e(b.get("著者", ""))}</span>'
                f'</span></span></span><span class="shadow"></span></button>')

    bookshelf_section = ""
    if books:
        shelves = ""
        for start in range(0, len(books), 5):
            row = "".join(book_button(i, books[i]) for i in range(start, min(start + 5, len(books))))
            shelves += (f'<div class="shelf"><div class="shelf-scroll"><div class="shelf-row">{row}</div></div>'
                        f'<div class="board" aria-hidden="true"></div></div>')
        first = books[0]
        memo = first.get("一言", "")
        bookshelf_section = f'''<section class="wrap sub bookshelf" aria-labelledby="bookshelf-title">
<div class="section-head"><h2 id="bookshelf-title">本棚</h2><span class="en">Bookshelf</span></div>
<p class="section-lead">読んだ本を、面置きで。書影をタップすると、その本の詳細が開きます。</p>
<p class="scroll-hint">棚は横にスクロールできます →</p>
<div class="shelf-unit">{shelves}</div>
<article class="detail" id="book-detail" aria-live="polite">
<div class="d-anim"><p class="d-kicker">Bookshelf</p><h3 id="bs-d-title">{e(first["タイトル"])}</h3><p class="d-author" id="bs-d-author">{e(first.get("著者", ""))}</p></div>
<p class="d-meta d-anim" id="bs-d-meta"{" hidden" if not book_date_label(first) else ""}><span>本棚登録日</span><span class="d-date" id="bs-d-date">{e(book_date_label(first))}</span></p>
<p class="d-memo d-anim" id="bs-d-memo"{" hidden" if not memo else ""}>{e(memo)}</p>
</article>
</section>
'''
    if ja:
        g_main = f'''<div class="wrap page"><h1>Gallery</h1><p class="intro">研究や仕事とは関係のないものを置いておく部屋です。</p></div>
<section class="wrap sub first"><h2>AIを仲間外れにして書く日記</h2>
<p class="intro">AIを一切使わずに、日常の色々やなんとなく感じたことを書いています。</p>
<p class="diary-hint">書き込みのある日をタップすると、ノートのページがめくれます。ページを左右にスワイプ／←→キーでもめくれます。</p>
<div class="cal-head"><button type="button" id="cal-prev" aria-label="前の月">‹</button><span id="cal-label"></span><button type="button" id="cal-next" aria-label="次の月">›</button></div>
<div class="cal" id="cal"></div>
<div class="diary-book" id="diary-book">
<div class="diary-sheet" id="diary-base" aria-live="polite"></div>
<div class="diary-cast" id="diary-cast" aria-hidden="true"></div>
</div>
<div class="diary-pager" id="diary-pager">
<button type="button" id="diary-prev">‹ 前の日</button>
<span class="pos" id="diary-pos"></span>
<button type="button" id="diary-next">次の日 ›</button>
</div>
<p class="empty" id="cal-empty" hidden>まだ書き込みはありません。</p></section>
{bookshelf_section}<section class="wrap sub"><h2>趣味の作品群</h2><div class="frames">{frames}</div></section>
<script type="application/json" id="diary-data">{json.dumps(entries, ensure_ascii=False).replace("<", "\\u003c")}</script>
<script defer src="{base}assets/gallery.js?v=20270102c"></script>'''
    else:
        g_main = f'''<div class="wrap page"><h1>Gallery</h1><p class="intro">A room for things unrelated to research and work.</p></div>
<section class="wrap sub"><h2>趣味の作品群</h2><div class="frames">{frames}</div></section>'''
    page("gallery", "Gallery | Masaru Hitomi", g_main)


if __name__ == "__main__":
    if len(sys.argv) > 1:  # 動作確認用: python build.py 手元のファイル.xlsx
        content = read_book(Path(sys.argv[1]).read_bytes())
        SAVED.write_text(json.dumps(content, ensure_ascii=False, indent=1), encoding="utf-8")
    else:
        content = load()
    shutil.rmtree(OUT, ignore_errors=True)
    OUT.mkdir()
    shutil.copytree(ROOT / "assets", OUT / "assets")
    if (ROOT / "files").is_dir():
        shutil.copytree(ROOT / "files", OUT / "files")
    for lang in ("ja", "en"):
        build(content, lang)
    print("完成:", len(list(OUT.rglob("*.html"))), "ページ")
