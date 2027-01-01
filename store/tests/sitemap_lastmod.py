"""把 sitemap.xml 的 lastmod 換成該頁最後一次改動的日期（看 git 紀錄）。用法：python3 store/tests/sitemap_lastmod.py"""
import pathlib, re, subprocess

ROOT = pathlib.Path(__file__).resolve().parents[2]
f = ROOT / 'sitemap.xml'


def last(path):
    page = path if path.endswith('.html') else path + 'index.html'
    return subprocess.run(['git', 'log', '-1', '--format=%cs', '--', page], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()


s = re.sub(r'<loc>https://sasa-games\.web\.app/([^<]*)</loc><lastmod>([^<]*)</lastmod>',
           lambda m: f'<loc>https://sasa-games.web.app/{m[1]}</loc><lastmod>{last(m[1]) or m[2]}</lastmod>', f.read_text())
f.write_text(s)
