"""Debut year, ring names, height and weight from each wrestler's English Wikipedia infobox.

    python scripts/fetch_infobox.py      # writes data/raw/infobox.json (git-ignored)

Wikidata (data/raw/wikidata.json, scripts/fetch_wikidata.py) knows which article is whose;
this reads those articles' {{Infobox professional wrestler}}. The import uses the debut year
for Wrestling Wordle's era clue (the archive misses most indie, Japanese and Mexican years)
and the ring names to flag one person the archive keeps under two ids.
"""
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
WIKIDATA = ROOT / "data/raw/wikidata.json"
OUT = ROOT / "data/raw/infobox.json"
UA = "ThePushDataBot/1.0 (https://playthepush.com)"


def get(url, data=None):
    for attempt in range(4):
        req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            print(f"  ! {e}; retrying")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def articles(qids):
    """qid -> English Wikipedia title, 50 entities a call."""
    out = {}
    for i in range(0, len(qids), 50):
        batch = qids[i:i + 50]
        url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode(
            {"action": "wbgetentities", "ids": "|".join(batch), "props": "sitelinks", "sitefilter": "enwiki", "format": "json"})
        for q, ent in get(url).get("entities", {}).items():
            title = ent.get("sitelinks", {}).get("enwiki", {}).get("title")
            if title:
                out[q] = title
        if i % 1000 == 0:
            print(f"  sitelinks {i}/{len(qids)}")
        time.sleep(0.2)
    return out


def wikitexts(titles):
    """title -> wikitext (redirects followed), 50 pages a call."""
    out = {}
    for i in range(0, len(titles), 50):
        batch = titles[i:i + 50]
        body = urllib.parse.urlencode({"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                       "redirects": 1, "format": "json", "formatversion": 2, "titles": "|".join(batch)}).encode()
        res = get("https://en.wikipedia.org/w/api.php", body)["query"]
        back = {r["to"]: r["from"] for r in res.get("redirects", [])}
        back.update({n["to"]: n["from"] for n in res.get("normalized", [])})
        for p in res.get("pages", []):
            revs = p.get("revisions")
            if revs:
                t = p["title"]
                while t in back and t not in batch:
                    t = back[t]
                out[t] = revs[0]["slots"]["main"]["content"]
        if i % 1000 == 0:
            print(f"  pages {i}/{len(titles)}")
        time.sleep(0.3)
    return out


def infobox(text):
    """{field: raw value} of the first wrestler infobox, or {}."""
    m = re.search(r"\{\{\s*Infobox[ _]+(professional[ _]+)?wrestler", text, re.I)
    if not m:
        return {}
    i, depth, cur, fields = m.end(), 1, "", []
    while i < len(text) and depth:
        two = text[i:i + 2]
        if two in ("{{", "[["):
            depth, cur, i = depth + 1, cur + two, i + 2
        elif two in ("}}", "]]"):
            depth -= 1
            cur += two if depth else ""
            i += 2
        elif text[i] == "|" and depth == 1:
            fields.append(cur)
            cur, i = "", i + 1
        else:
            cur, i = cur + text[i], i + 1
    fields.append(cur)
    out = {}
    for f in fields:
        if "=" in f:
            k, v = f.split("=", 1)
            out[k.strip().lower()] = v.strip()
    return out


def strip(v):
    v = re.sub(r"<!--.*?-->", "", v, flags=re.S)
    v = re.sub(r"<ref[^>/]*/>|<ref[^>]*>.*?</ref>", "", v, flags=re.S)
    v = re.sub(r"\{\{\s*(?:efn|refn|sfn|cn|citation needed|r)\b[^{}]*\}\}", "", v, flags=re.I)
    return v


def year(v):
    """First plausible year in a debut field: "October 1999", "{{start date|2003}}"."""
    m = re.search(r"\b(19[3-9]\d|20[0-2]\d)\b", strip(v or ""))
    return int(m.group(1)) if m else None


def names(v):
    v = strip(v or "")
    v = re.sub(r"\{\{\s*(?:plainlist|plain list|unbulleted list|ubl|flatlist|hlist)\s*\|?", "", v, flags=re.I)
    v = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", v)  # links -> shown text
    v = re.sub(r"\{\{[^{}]*\}\}", "", v).replace("}}", "")
    out = []
    for n in re.split(r"<br\s*/?>|\n|\*|\|", v):
        n = re.sub(r"'''?|<[^>]+>", "", n).strip(" ,;\"'")
        n = re.sub(r"\s*\((?:ring name|[^)]*\d{4}[^)]*)\)$", "", n)
        if 2 <= len(n) <= 40 and not re.search(r"=|\bsee\b|\d{4}", n, re.I):
            out.append(n)
    return list(dict.fromkeys(out))


def inches(v):
    v = strip(v or "")
    m = re.search(r"\{\{\s*height\s*\|([^{}]*)\}\}", v, re.I)
    if m:
        f = dict(p.split("=", 1) for p in m.group(1).split("|") if "=" in p)
        try:
            if "ft" in f:
                return round(float(f["ft"]) * 12 + float(f.get("in", 0) or 0))
            if "m" in f:
                return round(float(f["m"]) / 0.0254)
            if "cm" in f:
                return round(float(f["cm"]) / 2.54)
        except ValueError:
            return None
    m = re.search(r"(\d)\s*(?:ft|feet|')\s*(\d{1,2})?", v)
    return int(m.group(1)) * 12 + int(m.group(2) or 0) if m else None


def pounds(v):
    v = strip(v or "")
    m = re.search(r"\{\{\s*convert\s*\|\s*(\d{2,3})\s*\|\s*(lb|kg)", v, re.I) or re.search(r"(\d{2,3})\s*(lb|kg)", v, re.I)
    if not m:
        return None
    n = int(m.group(1))
    return n if m.group(2).lower() == "lb" else round(n * 2.2046)


def main():
    people = json.loads(WIKIDATA.read_text(encoding="utf-8"))
    qids = sorted(people)
    print(f"{len(qids)} wrestlers in wikidata.json")
    titles = articles(qids)
    print(f"  {len(titles)} with an English Wikipedia article")
    texts = wikitexts(sorted(set(titles.values())))
    out = {}
    for q, title in titles.items():
        box = infobox(texts.get(title, ""))
        if not box:
            continue
        rec = {"title": title,
               "debut": year(box.get("debut")),
               "names": names(box.get("names") or box.get("ring_names") or box.get("ring_name") or ""),
               "height_in": inches(box.get("height")),
               "weight_lb": pounds(box.get("weight"))}
        out[q] = {k: v for k, v in rec.items() if v}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding="utf-8")
    n = lambda k: sum(1 for r in out.values() if k in r)
    print(f"wrote {OUT}: {len(out)} infoboxes; debut {n('debut')}, names {n('names')}, height {n('height_in')}, weight {n('weight_lb')}")


if __name__ == "__main__":
    main()
